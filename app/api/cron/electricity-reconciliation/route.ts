import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { callElectricityProvider, getProviderRawString, getProviderString } from "@/lib/electricity"

const nextRetry = (attempt: number) =>
  new Date(Date.now() + Math.min(60_000 * 2 ** Math.min(attempt, 6), 60 * 60 * 1000))

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: "Reconciliation is not configured" }, { status: 503 })
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const transactions = await Database.getElectricityTransactionsDue()
    let checked = 0

    for (let index = 0; index < transactions.length; index += 5) {
      const batch = transactions.slice(index, index + 5)
      await Promise.all(batch.map(async (transaction) => {
        const electricity = transaction.metadata?.electricity || {}
        const reference = transaction.reference
        const providerReference = electricity.providerReference
        if (!reference) return
        if (transaction.status === "processing" && !providerReference) {
          await Database.finalizeElectricityTransaction({
            userId: transaction.userId,
            reference,
            status: "pending",
            lifecycleStatus: "PENDING",
            nextReconcileAt: null,
            manualReconciliationRequired: true,
          })
          checked++
          return
        }
        if (!providerReference) return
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
            const retrievingToken = transaction.status === "completed" && !electricity.meterToken
            await Database.finalizeElectricityTransaction({
              userId: transaction.userId,
              reference,
              status: "completed",
              lifecycleStatus: "APPROVED",
              providerReference,
              providerService,
              meterToken: token,
              nextReconcileAt: retrievingToken && !token && attempt < 5 ? nextRetry(attempt) : null,
              reconcileAttempts: attempt,
            })
          } else if (providerStatus === "cancelled" && transaction.status !== "completed") {
            await Database.finalizeElectricityTransaction({
              userId: transaction.userId,
              reference,
              status: "cancelled",
              lifecycleStatus: "CANCELLED",
              providerReference,
              providerService,
            })
          } else if (transaction.status === "pending") {
            await Database.finalizeElectricityTransaction({
              userId: transaction.userId,
              reference,
              status: "pending",
              lifecycleStatus: "PENDING",
              providerReference,
              providerService,
              nextReconcileAt: nextRetry(attempt),
              reconcileAttempts: attempt,
            })
          } else {
            await Database.scheduleElectricityReconciliation(
              transaction.userId,
              reference,
              attempt,
              attempt < 5 ? nextRetry(attempt) : null,
            )
          }
        } catch {
          await Database.scheduleElectricityReconciliation(
            transaction.userId,
            reference,
            attempt,
            nextRetry(attempt),
          )
        }
        checked++
      }))
    }

    return NextResponse.json({ checked })
  } catch (error) {
    console.error("Electricity reconciliation job failed")
    return NextResponse.json({ error: "Could not reconcile electricity payments" }, { status: 500 })
  }
}
