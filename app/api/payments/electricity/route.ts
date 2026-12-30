import { randomUUID } from "node:crypto"
import { type NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { Database } from "@/lib/database"
import { verifyTransactionPin } from "@/lib/server-auth"
import {
  callElectricityProvider,
  assertElectricityProviderConfigured,
  decryptElectricityToken,
  getProviderRawString,
  getProviderString,
  normalizeDisco,
  normalizeMeterType,
} from "@/lib/electricity"
import { withRateLimit } from "@/lib/rate-limit"

const pendingRetryAt = () => new Date(Date.now() + 60 * 1000)

function privateJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers)
  headers.set("Cache-Control", "private, no-store")
  return NextResponse.json(body, { ...init, headers })
}

export async function POST(request: NextRequest) {
  return withRateLimit(request, { action: "electricity-purchase", maxHits: 5, windowMs: 60000 }, async () => {
    const session = await getSession()
    const userId = (session?.user as { id?: string } | undefined)?.id
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    let body: Record<string, unknown>
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const amount = typeof body.amount === "number" ? body.amount : Number(body.amount)
    if (
      typeof body.disco !== "string" ||
      typeof body.meterType !== "string" ||
      typeof body.meterNumber !== "string" ||
      typeof body.verificationId !== "string" ||
      typeof body.idempotencyKey !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.idempotencyKey) ||
      !Number.isSafeInteger(amount) ||
      amount < 1000
    ) {
      return NextResponse.json({ error: "Enter valid electricity payment details. Minimum payment is ₦1,000." }, { status: 400 })
    }

    const meterNumber = body.meterNumber.trim()
    if (!/^\d{8,20}$/.test(meterNumber)) {
      return NextResponse.json({ error: "Enter a valid meter number" }, { status: 400 })
    }

    let disco: string
    let meterType: "PRE" | "POST"
    try {
      disco = normalizeDisco(body.disco)
      meterType = normalizeMeterType(body.meterType)
    } catch (error) {
      return privateJson(
        { error: error instanceof Error ? error.message : "Invalid meter details" },
        { status: 400 },
      )
    }

    const pin = typeof body.pin === "string" ? body.pin : typeof body.transactionPin === "string" ? body.transactionPin : ""
    const pinVerification = await verifyTransactionPin(userId, pin)
    if (!pinVerification.isValid) {
      return NextResponse.json({ error: pinVerification.error }, { status: 400 })
    }

    try {
      const previousAttempt = await Database.findElectricityTransactionByIdempotencyKey(
        userId,
        body.idempotencyKey,
      )
      if (previousAttempt) {
        const electricity = previousAttempt.metadata?.electricity || {}
        return privateJson(
          {
            status: previousAttempt.metadata?.lifecycleStatus?.toLowerCase() || previousAttempt.status,
            reference: previousAttempt.reference,
            providerReference: electricity.providerReference || null,
            amount: previousAttempt.amount,
            createdAt: previousAttempt.createdAt,
            disco: electricity.disco,
            providerName: electricity.providerService || electricity.disco,
            meterType: electricity.meterType,
            meterNumber: electricity.meterNumber,
            customerName: electricity.customerName || null,
            meterToken: electricity.meterToken || null,
            message: previousAttempt.status === "pending" || previousAttempt.status === "processing"
              ? "Your payment is still being confirmed. Do not make another payment."
              : "This payment request has already been processed.",
          },
          { status: previousAttempt.status === "pending" || previousAttempt.status === "processing" ? 202 : 200 },
        )
      }

      assertElectricityProviderConfigured()
      const verification = await Database.getElectricityVerification(body.verificationId, userId)
      if (!verification) {
        return privateJson(
          { error: "Meter verification has expired. Verify the meter again before paying." },
          { status: 400 },
        )
      }
      if (
        verification.disco !== disco ||
        verification.meterNumber !== meterNumber ||
        verification.meterType !== meterType
      ) {
        return NextResponse.json({ error: "Verified meter details do not match this payment" }, { status: 400 })
      }

      const accessToken = decryptElectricityToken(verification.encryptedToken)
      const reference = randomUUID()
      const initiation = await Database.initiateElectricityTransaction({
        userId,
        idempotencyKey: body.idempotencyKey,
        verificationId: body.verificationId,
        reference,
        disco,
        meterNumber,
        meterType,
        amount,
        customerName: verification.customerName || null,
      })

      if (!initiation.created) {
        const existing = initiation.transaction
        const electricity = existing.metadata?.electricity || {}
        return privateJson(
          {
            status: existing.metadata?.lifecycleStatus?.toLowerCase() || existing.status,
            reference: existing.reference,
            providerReference: electricity.providerReference || null,
            amount: existing.amount,
            createdAt: existing.createdAt,
            disco: electricity.disco,
            providerName: electricity.providerService || electricity.disco,
            meterType: electricity.meterType,
            meterNumber: electricity.meterNumber,
            customerName: electricity.customerName || null,
            meterToken: electricity.meterToken || null,
            message: existing.status === "pending"
              ? "Your payment is still being confirmed. Do not make another payment."
              : "This payment request has already been processed.",
          },
          { status: existing.status === "pending" || existing.status === "processing" ? 202 : 200 },
        )
      }

      let providerData: Record<string, unknown>
      try {
        providerData = await callElectricityProvider("electricity.php", {
          service: disco,
          meterNumber,
          meterType,
          accessToken,
          amount: String(amount),
        })
      } catch {
        await Database.finalizeElectricityTransaction({
          userId,
          reference,
          status: "pending",
          lifecycleStatus: "PENDING",
          nextReconcileAt: null,
          manualReconciliationRequired: true,
        })
        return privateJson(
          {
            status: "pending",
            reference,
            amount,
            createdAt: initiation.transaction.createdAt,
            disco,
            providerName: disco,
            meterType,
            meterNumber,
            customerName: verification.customerName || null,
            meterToken: null,
            message: "We are confirming this payment with the electricity provider. Your funds remain reserved; do not retry.",
          },
          { status: 202 },
        )
      }

      const providerStatus = (getProviderString(providerData, "status") || "").toLowerCase()
      const providerReference = getProviderString(providerData, "trans_id")
      const providerService = getProviderString(providerData, "service")
      const meterToken = meterType === "PRE" ? getProviderRawString(providerData, "MeterToken") : null

      if (providerData.error) {
        const description = getProviderString(providerData, "description")
        await Database.finalizeElectricityTransaction({
          userId,
          reference,
          status: "failed",
          lifecycleStatus: "FAILED",
          providerReference,
        })
        return privateJson({
          status: "failed",
          reference,
          providerReference,
          amount,
          createdAt: initiation.transaction.createdAt,
          disco,
          providerName: providerService || disco,
          meterType,
          meterNumber,
          customerName: verification.customerName || null,
          meterToken: null,
          message: description || "The electricity provider could not process this payment.",
        })
      }

      if (providerStatus === "approved") {
        await Database.finalizeElectricityTransaction({
          userId,
          reference,
          status: "completed",
          lifecycleStatus: "APPROVED",
          providerReference,
          providerService,
          meterToken,
          nextReconcileAt: meterType === "PRE" && !meterToken && providerReference
            ? pendingRetryAt()
            : null,
          reconcileAttempts: 0,
          manualReconciliationRequired: meterType === "PRE" && !meterToken && !providerReference,
        })
        return privateJson({
          status: "approved",
          reference,
          providerReference,
          amount,
          createdAt: initiation.transaction.createdAt,
          disco,
          providerName: providerService || disco,
          meterType,
          meterNumber,
          customerName: verification.customerName || null,
          meterToken,
          message: meterType === "PRE" && !meterToken
            ? providerReference
              ? "Payment approved. The provider has not returned the electricity token yet; it will be retrieved if available."
              : "Payment approved, but the provider did not return a reference or token. Contact support to retrieve your token."
            : "Electricity payment approved.",
        })
      }

      if (providerStatus === "cancelled") {
        await Database.finalizeElectricityTransaction({
          userId,
          reference,
          status: "cancelled",
          lifecycleStatus: "CANCELLED",
          providerReference,
          providerService,
        })
        return privateJson({
          status: "cancelled",
          reference,
          providerReference,
          amount,
          createdAt: initiation.transaction.createdAt,
          disco,
          providerName: providerService || disco,
          meterType,
          meterNumber,
          customerName: verification.customerName || null,
          meterToken: null,
          message: "The electricity provider cancelled this payment. Reserved funds have been released.",
        })
      }

      await Database.finalizeElectricityTransaction({
        userId,
        reference,
        status: "pending",
        lifecycleStatus: "PENDING",
        providerReference,
        providerService,
        nextReconcileAt: providerReference ? pendingRetryAt() : null,
        manualReconciliationRequired: !providerReference,
      })
      return privateJson(
        {
          status: "pending",
          reference,
          providerReference,
          amount,
          createdAt: initiation.transaction.createdAt,
          disco,
          providerName: providerService || disco,
          meterType,
          meterNumber,
          customerName: verification.customerName || null,
          meterToken: null,
          message: providerReference
            ? "Your payment is pending provider confirmation. Your funds remain reserved."
            : "Your payment is being confirmed. Your funds remain reserved; do not make another payment.",
        },
        { status: 202 },
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      if (message.includes("Insufficient wallet balance")) {
        return NextResponse.json({ error: "Insufficient wallet balance" }, { status: 400 })
      }
      if (message.includes("already pending")) {
        return NextResponse.json(
          { error: "A payment for this meter is still being confirmed. Check transaction history before trying again." },
          { status: 409 },
        )
      }
      if (message.includes("verification")) {
        return NextResponse.json({ error: "Meter verification has expired or has already been used. Verify again." }, { status: 400 })
      }
      if (message.includes("encryption is not configured")) {
        console.error("Electricity token encryption is not configured")
        return NextResponse.json({ error: "Electricity payments are temporarily unavailable" }, { status: 503 })
      }
      if (message.includes("provider is not configured")) {
        console.error("Electricity provider credentials are not configured")
        return NextResponse.json({ error: "Electricity payments are temporarily unavailable" }, { status: 503 })
      }
      console.error("Electricity payment could not be completed")
      return NextResponse.json({ error: "Electricity payment could not be completed. Contact support before retrying." }, { status: 500 })
    }
    // Deduct from wallet. Note: this happens after the electricity token was
    // already issued by SubAndGain, so a failed deduction here (very rare —
    // only if balance changed between the check above and now) can't be
    // undone by rejecting the request; we log it clearly so it surfaces in
    // reconciliation instead of silently under-charging the user.
    const debit = await Database.updateUserWallet(session.user.id, -amount);
    if (!debit.success) {
      console.error("Electricity payment delivered but wallet debit failed (insufficient balance at debit time):", { userId: session.user.id, amount });
    }
    // Record transaction
    await Database.createTransaction({
      userId: session.user.id,
      type: "payment",
      amount: amount,
      description: `${disco} electricity payment for meter ${meterNumber}`,
      status: subaData.status || "pending",
      reference: subaData.trans_id || null,
      metadata: { disco, meterType, meterNumber, subaRes: subaData },
    });
    return NextResponse.json({
      message: "Electricity payment successful",
      reference: subaData.trans_id,
      amount,
      disco,
      meterType,
      meterNumber,
      subaData,
    });
  } catch (error) {
    console.error("Electricity payment error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
