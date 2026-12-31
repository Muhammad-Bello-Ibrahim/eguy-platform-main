export const dynamic = "force-dynamic";
export const revalidate = 0;

import { type NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { Database } from "@/lib/database"
import { callElectricityProvider, getProviderRawString, getProviderString } from "@/lib/electricity"
import { withRateLimit } from "@/lib/rate-limit"

const nextRetry = (attempt: number) =>
  new Date(Date.now() + Math.min(60_000 * 2 ** Math.min(attempt, 6), 60 * 60 * 1000))

function privateJson(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers)
  headers.set("Cache-Control", "private, no-store")
  return NextResponse.json(body, { ...init, headers })
}

export async function GET(request: NextRequest) {
  return withRateLimit(request, { action: "electricity-status", maxHits: 20, windowMs: 60000 }, async () => {
    const session = await getSession()
    const userId = (session?.user as { id?: string } | undefined)?.id
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const reference = new URL(request.url).searchParams.get("reference")
    if (!reference || reference.length > 100) {
      return NextResponse.json({ error: "Transaction reference is required" }, { status: 400 })
    }

    try {
      let transaction = await Database.findUserElectricityTransaction(userId, reference)
      if (!transaction) return NextResponse.json({ error: "Transaction not found" }, { status: 404 })

      const electricity = transaction.metadata?.electricity || {}
      const needsToken = transaction.status === "completed" &&
        electricity.meterType === "PRE" &&
        !electricity.meterToken &&
        Number(electricity.reconcileAttempts || 0) < 5
      const canQueryProvider = transaction.status === "pending" || needsToken
      const providerReference = electricity.providerReference

      if (canQueryProvider && providerReference && (
        !electricity.nextReconcileAt || new Date(electricity.nextReconcileAt).getTime() <= Date.now()
      )) {
        const attempt = Number(electricity.reconcileAttempts || 0) + 1
        try {
          const providerData = await callElectricityProvider("query_electricity.php", {
            trans_id: providerReference,
          })
          const providerStatus = (getProviderString(providerData, "status") || "").toLowerCase()
          const token = electricity.meterType === "PRE"
            ? getProviderRawString(providerData, "MeterToken")
            : null
          const providerService = getProviderString(providerData, "service")

          if (providerStatus === "approved") {
            const retryAt = needsToken && !token && attempt < 5 ? nextRetry(attempt) : null
            await Database.finalizeElectricityTransaction({
              userId,
              reference,
              status: "completed",
              lifecycleStatus: "APPROVED",
              providerReference,
              providerService,
              meterToken: token,
              nextReconcileAt: retryAt,
              reconcileAttempts: attempt,
            })
          } else if (providerStatus === "cancelled") {
            await Database.finalizeElectricityTransaction({
              userId,
              reference,
              status: "cancelled",
              lifecycleStatus: "CANCELLED",
              providerReference,
              providerService,
            })
          } else if (needsToken) {
            await Database.scheduleElectricityReconciliation(
              userId,
              reference,
              attempt,
              attempt < 5 ? nextRetry(attempt) : null,
            )
          } else {
            await Database.finalizeElectricityTransaction({
              userId,
              reference,
              status: "pending",
              lifecycleStatus: "PENDING",
              providerReference,
              providerService,
              nextReconcileAt: nextRetry(attempt),
              reconcileAttempts: attempt,
            })
          }
        } catch {
          await Database.scheduleElectricityReconciliation(
            userId,
            reference,
            attempt,
            nextRetry(attempt),
          )
        }
        transaction = await Database.findUserElectricityTransaction(userId, reference) || transaction
      }

      const currentElectricity = transaction.metadata?.electricity || {}
      const pending = transaction.status === "pending" || transaction.status === "processing"
      const tokenMissing = transaction.status === "completed" &&
        currentElectricity.meterType === "PRE" &&
        !currentElectricity.meterToken
      return privateJson({
        status: transaction.status,
        lifecycleStatus: transaction.metadata?.lifecycleStatus || null,
        reference: transaction.reference,
        providerReference: currentElectricity.providerReference || null,
        amount: transaction.amount,
        createdAt: transaction.createdAt,
        disco: currentElectricity.disco,
        providerName: currentElectricity.providerService || currentElectricity.disco,
        meterType: currentElectricity.meterType,
        meterNumber: currentElectricity.meterNumber,
        customerName: currentElectricity.customerName || null,
        meterToken: currentElectricity.meterToken || null,
        message: pending
          ? currentElectricity.manualReconciliationRequired
            ? "This payment is still being confirmed. Funds remain reserved; contact support before retrying."
            : "This payment is still being confirmed. Funds remain reserved; do not retry."
          : tokenMissing
            ? currentElectricity.manualReconciliationRequired
              ? "Payment approved, but the provider did not return a reference or token. Contact support to retrieve your token."
              : "Payment approved. The provider has not returned the electricity token yet; retrieval is still pending."
            : transaction.status === "cancelled"
              ? "The provider cancelled this payment and the reserved funds were released."
              : transaction.status === "failed"
                ? "The payment failed and the reserved funds were released."
                : "Electricity payment approved.",
      })
    } catch (error) {
      console.error("Electricity status check failed")
      return NextResponse.json({ error: "Could not retrieve electricity payment status" }, { status: 500 })
    }
  })
}
