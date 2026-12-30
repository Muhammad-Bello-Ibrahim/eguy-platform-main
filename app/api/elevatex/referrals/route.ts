export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { Database } from "@/lib/database";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || !(session.user as any)?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = (session.user as any).id;
    const visited = new Set([userId]);

    async function getReferralTree(parentId: string, level = 1): Promise<any[]> {
      if (level > 5) return [];

      const members = await Database.getElevateXMatrixChildren(parentId);
      const tree = [];
      for (const member of members) {
        if (visited.has(member.id)) continue;
        visited.add(member.id);

        const children = await getReferralTree(member.id, level + 1);
        tree.push({
          id: member.id,
          referrerId: parentId,
          referredId: member.id,
          level,
          status: member.elevatexActivated ? "active" : "inactive",
          createdAt: member.autoPlacedAt || member.createdAt,
          user: { fullName: member.fullName, email: member.email },
          children,
        });
      }
      return tree;
    }
    const [directReferrals, referralTree] = await Promise.all([
      Database.getUserReferrals(userId),
      getReferralTree(userId),
    ]);
    return NextResponse.json({ directReferrals, referralTree });
  } catch (error) {
    console.error("ElevateX referrals error:", error);
    return NextResponse.json({ error: "Unable to load referral network" }, { status: 500 });
  }
}
