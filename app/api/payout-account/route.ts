import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { Database } from "@/lib/database";
import { PAYOUT_ACCOUNT_NAME_MISMATCH_ERROR, payoutAccountNameMatches } from "@/lib/payout-account";

export async function PUT(request: NextRequest) {
  const session = await getSession();
  const sessionUser = session?.user as { email?: string } | undefined;
  if (!session || !sessionUser?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json();
  const { bank, accountNumber, accountName } = body;
  if (!bank || !accountNumber || !accountName) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  const user = await Database.findUserByEmail(sessionUser.email);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (typeof accountName !== "string" || typeof user.fullName !== "string" ||
      !payoutAccountNameMatches(accountName, user.fullName)) {
    return NextResponse.json({ error: PAYOUT_ACCOUNT_NAME_MISMATCH_ERROR }, { status: 400 });
  }
  const updated = await Database.updateUserByEmail(sessionUser.email, {
    payoutAccount: { bank, accountNumber, accountName }
  });
  if (!updated) {
    return NextResponse.json({ error: "Failed to update payout account" }, { status: 500 });
  }
  return NextResponse.json({ user: updated });
}
