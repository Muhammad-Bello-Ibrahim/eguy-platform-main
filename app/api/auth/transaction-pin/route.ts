import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { Database } from "@/lib/database"
import { hashPassword } from "@/lib/server-auth"
import { withRateLimit } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const session = await getSession()
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const user = await Database.findUserById((session.user as any).id)
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    return NextResponse.json({ configured: Boolean(user.transactionPin) })
  } catch (error) {
    console.error("Transaction PIN status error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return withRateLimit(request, { action: "auth:create-transaction-pin", maxHits: 5, windowMs: 15 * 60 * 1000 }, async () => {
    try {
      const session = await getSession()
      if (!session?.user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }

      const body = await request.json()
      if (typeof body.pin !== "string" || !/^\d{4}$/.test(body.pin)) {
        return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 })
      }

      const user = await Database.findUserById((session.user as any).id)
      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 })
      }
      if (user.transactionPin) {
        return NextResponse.json({ error: "A transaction PIN is already configured" }, { status: 409 })
      }

      const pinHash = await hashPassword(body.pin)
      const created = await Database.setTransactionPinIfMissing(user.id, pinHash)
      if (!created) {
        return NextResponse.json({ error: "A transaction PIN is already configured" }, { status: 409 })
      }

      return NextResponse.json({ message: "Transaction PIN created successfully" })
    } catch (error) {
      console.error("Transaction PIN creation error:", error)
      return NextResponse.json({ error: "Internal server error" }, { status: 500 })
    }
  })
}
