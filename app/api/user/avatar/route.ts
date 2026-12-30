import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { Database } from "@/lib/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_IMAGE_SIZE + 64 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const PROFILE_IMAGE_FOLDER = "eguy/profile-images";

function hasValidImageSignature(type: string, bytes: Uint8Array) {
  if (type === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (type === "image/png") {
    return bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (type === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
  }
  if (type === "image/gif") {
    const header = String.fromCharCode(...bytes.subarray(0, 6));
    return bytes.length >= 6 && (header === "GIF87a" || header === "GIF89a");
  }
  return false;
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  const sessionUser = session?.user;
  const email = sessionUser &&
    typeof sessionUser === "object" &&
    "email" in sessionUser &&
    typeof sessionUser.email === "string"
    ? sessionUser.email
    : null;
  if (!email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cloudName = process.env.API_CLOUD_NAME;
  const apiKey = process.env.API_KEY;
  const apiSecret = process.env.API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    console.error("Cloudinary profile image upload is not configured");
    return NextResponse.json({ error: "Image uploads are not configured" }, { status: 503 });
  }
  if (!/^[A-Za-z0-9_-]+$/.test(cloudName)) {
    console.error("Cloudinary cloud name is invalid");
    return NextResponse.json({ error: "Image uploads are not configured" }, { status: 503 });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) {
    return NextResponse.json({ error: "Image must be 5 MB or smaller" }, { status: 413 });
  }

  const user = await Database.findUserByEmail(email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error) {
    console.error("Invalid profile image upload form data:", error);
    return NextResponse.json({ error: "Invalid image upload" }, { status: 400 });
  }

  const image = formData.get("image");
  if (!(image instanceof File)) {
    return NextResponse.json({ error: "An image file is required" }, { status: 400 });
  }
  if (image.size === 0 || image.size > MAX_IMAGE_SIZE) {
    return NextResponse.json({ error: "Image must be 5 MB or smaller" }, { status: 400 });
  }
  if (!ALLOWED_IMAGE_TYPES.has(image.type)) {
    return NextResponse.json({ error: "Use a JPEG, PNG, WebP, or GIF image" }, { status: 400 });
  }

  const imageBytes = new Uint8Array(await image.arrayBuffer());
  if (!hasValidImageSignature(image.type, imageBytes)) {
    return NextResponse.json({ error: "The selected file is not a valid image" }, { status: 400 });
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHash("sha1")
    .update(`folder=${PROFILE_IMAGE_FOLDER}&timestamp=${timestamp}${apiSecret}`)
    .digest("hex");
  const cloudinaryForm = new FormData();
  cloudinaryForm.append("file", new Blob([imageBytes], { type: image.type }), image.name);
  cloudinaryForm.append("api_key", apiKey);
  cloudinaryForm.append("timestamp", timestamp);
  cloudinaryForm.append("folder", PROFILE_IMAGE_FOLDER);
  cloudinaryForm.append("signature", signature);

  let cloudinaryResponse: Response;
  try {
    cloudinaryResponse = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: "POST", body: cloudinaryForm }
    );
  } catch (error) {
    console.error("Cloudinary profile image upload request failed:", error);
    return NextResponse.json({ error: "Image upload failed. Please try again." }, { status: 502 });
  }

  const result = await cloudinaryResponse.json().catch((error: unknown) => {
    console.error("Could not read Cloudinary upload response:", error);
    return null;
  });
  if (!cloudinaryResponse.ok || typeof result?.secure_url !== "string") {
    console.error("Cloudinary profile image upload failed:", {
      status: cloudinaryResponse.status,
      error: result?.error?.message
    });
    return NextResponse.json({ error: "Image upload failed. Please try again." }, { status: 502 });
  }

  const updated = await Database.updateUserByEmail(email, { avatar: result.secure_url });
  if (!updated) {
    console.error("Cloudinary image uploaded but profile avatar could not be saved");
    return NextResponse.json({ error: "Image uploaded, but the profile could not be updated" }, { status: 500 });
  }

  return NextResponse.json({ avatar: result.secure_url });
}
