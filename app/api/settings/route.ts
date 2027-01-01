export const dynamic = "force-dynamic";
export const revalidate = 0;
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { Database } from "@/lib/database";

// GET - Get user settings/preferences
export async function GET() {
  try {
    const session = await getSession();
    const userSession = session?.user as { email?: string } | undefined;
    if (!userSession?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = await Database.findUserByEmail(userSession.email);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const settings = {
      darkMode: false, // Default value
      notifications: true, // Default value
      biometric: user.biometricEnabled || false,
      language: "en", // Default value
      currency: "NGN", // Default value
    };

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Settings fetch error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PUT - Update user settings/preferences
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession();
    const userSession = session?.user as { email?: string } | undefined;
    if (!userSession?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { darkMode, notifications, language, currency } = body;

    // For now, just return success without saving to database
    // TODO: Update database schema to include these fields
    const user = await Database.findUserByEmail(userSession.email);
    const settings = {
      darkMode: darkMode ?? false,
      notifications: notifications ?? true,
      biometric: user?.biometricEnabled || false,
      language: language ?? "en",
      currency: currency ?? "NGN",
    };

    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Settings update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
