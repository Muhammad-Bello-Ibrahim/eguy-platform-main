import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { Database } from "@/lib/database";
import { profileUpdateSchema } from "@/lib/validation";
import { PAYOUT_ACCOUNT_NAME_MISMATCH_ERROR, payoutAccountNameMatches } from "@/lib/payout-account";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function PUT(request: NextRequest) {
  const session = await getSession();
  const userSession = session?.user as { email?: string } | undefined;
  if (!session || !userSession?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  
  const validation = profileUpdateSchema.safeParse(body);
  if (!validation.success) {
    const errorMsg = validation.error.errors[0]?.message || "Invalid input data";
    return NextResponse.json({ error: errorMsg }, { status: 400 });
  }

  const { fullName, phone, avatar, payoutAccount, bio, twitter, linkedin, location } = validation.data;

  const user = await Database.findUserByEmail(userSession.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (payoutAccount && !payoutAccountNameMatches(payoutAccount.accountName, fullName ?? user.fullName)) {
    return NextResponse.json({ error: PAYOUT_ACCOUNT_NAME_MISMATCH_ERROR }, { status: 400 });
  }

  const updated = await Database.updateUserByEmail(userSession.email, {
    fullName,
    phone,
    avatar,
    payoutAccount,
    bio,
    twitter,
    linkedin,
    location
  });

  if (!updated) {
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
  return NextResponse.json({ user: updated });
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  const userSession = session?.user as { email?: string } | undefined;
  if (!session || !userSession?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const user = await Database.findUserByEmail(userSession.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json({ user });
}
