"use client"

import { useEffect, useState } from "react"
import { Check, Copy, Zap } from "lucide-react"

export interface ElectricityReceiptData {
  disco: string
  providerName?: string | null
  customerName?: string | null
  meterNumber: string
  meterType: "PRE" | "POST"
  amount: number
  meterToken?: string | null
  reference: string
  providerReference?: string | null
  createdAt: string | Date
  status: string
  message?: string
}

export function ElectricityReceipt({
  transaction,
  variant = "dark",
}: {
  transaction: ElectricityReceiptData
  variant?: "dark" | "light"
}) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState("")
  const prepaid = transaction.meterType === "PRE"
  const successful = ["approved", "completed"].includes(transaction.status.toLowerCase())
  const date = new Date(transaction.createdAt)
  const light = variant === "light"

  useEffect(() => {
    setCopied(false)
    setCopyError("")
  }, [transaction.meterToken])

  const copyToken = async () => {
    if (!transaction.meterToken) return
    setCopied(false)
    setCopyError("")
    try {
      try {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable")
        await navigator.clipboard.writeText(transaction.meterToken)
      } catch {
        const input = document.createElement("textarea")
        input.value = transaction.meterToken
        input.setAttribute("readonly", "")
        input.style.position = "fixed"
        input.style.opacity = "0"
        document.body.appendChild(input)
        input.select()
        const copied = document.execCommand("copy")
        document.body.removeChild(input)
        if (!copied) throw new Error("Clipboard access is unavailable")
      }
      setCopied(true)
    } catch {
      setCopyError("Could not copy the token. Select and copy it manually.")
    }
  }

  return (
    <section className={`rounded-2xl border p-4 text-left ${light ? "border-amber-200 bg-white" : "border-primary/20 bg-primary/5"}`} aria-label="Electricity transaction receipt">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Zap className="h-5 w-5" />
        </div>
        <div>
          <h3 className={`font-bold ${light ? "text-slate-900" : "text-white"}`}>
            {successful ? "Electricity Payment Successful" : `Electricity Payment ${transaction.status}`}
          </h3>
          <p className={`text-xs ${light ? "text-slate-500" : "text-slate-400"}`}>
            {transaction.providerName || transaction.disco}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div>
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Customer</dt>
          <dd className={`break-words font-semibold ${light ? "text-slate-900" : "text-white"}`}>{transaction.customerName || "Name unavailable"}</dd>
        </div>
        <div>
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Meter number</dt>
          <dd className={`break-all font-semibold ${light ? "text-slate-900" : "text-white"}`}>{transaction.meterNumber}</dd>
        </div>
        <div>
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Meter type</dt>
          <dd className={`font-semibold ${light ? "text-slate-900" : "text-white"}`}>{prepaid ? "Prepaid" : "Postpaid"}</dd>
        </div>
        <div>
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Amount paid</dt>
          <dd className={`font-semibold ${light ? "text-slate-900" : "text-white"}`}>
            {new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(transaction.amount)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Transaction reference</dt>
          <dd className={`break-all font-mono text-xs ${light ? "text-slate-900" : "text-white"}`}>{transaction.reference}</dd>
        </div>
        {transaction.providerReference && (
          <div className="col-span-2">
            <dt className={light ? "text-slate-500" : "text-slate-400"}>Provider reference</dt>
            <dd className={`break-all font-mono text-xs ${light ? "text-slate-900" : "text-white"}`}>{transaction.providerReference}</dd>
          </div>
        )}
        <div className="col-span-2">
          <dt className={light ? "text-slate-500" : "text-slate-400"}>Transaction date</dt>
          <dd className={`font-medium ${light ? "text-slate-900" : "text-white"}`}>
            {Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString("en-NG")}
          </dd>
        </div>
      </dl>

      {prepaid && transaction.meterToken ? (
        <div className="mt-5 rounded-xl border border-primary/30 bg-slate-950/60 p-4">
          <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-primary">Electricity token</p>
          <p className="mt-3 break-all text-center font-mono text-xl font-extrabold leading-relaxed tracking-wider text-white sm:text-2xl">
            {transaction.meterToken}
          </p>
          <button
            type="button"
            onClick={() => { void copyToken() }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-background-dark transition hover:bg-primary/90"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Token copied" : "Copy token"}
          </button>
          <p className="mt-2 min-h-4 text-center text-xs text-green-400" aria-live="polite">
            {copied ? "The exact token has been copied to your clipboard." : ""}
          </p>
          {copyError && <p className={`mt-2 text-center text-xs ${light ? "text-red-600" : "text-red-400"}`} role="alert">{copyError}</p>}
        </div>
      ) : prepaid && successful ? (
        <div className={`mt-4 rounded-xl border p-3 text-sm ${light ? "border-amber-200 bg-amber-50 text-amber-900" : "border-amber-400/20 bg-amber-400/5 text-amber-200"}`} aria-live="polite">
          {transaction.message || "Payment approved. The provider has not returned the token yet; retrieval is pending."}
        </div>
      ) : !prepaid && successful ? (
        <p className={`mt-4 rounded-xl border p-3 text-sm ${light ? "border-green-200 bg-green-50 text-green-800" : "border-green-500/20 bg-green-500/5 text-green-200"}`}>
          Postpaid payment confirmed. No prepaid token is issued for this meter type.
        </p>
      ) : transaction.status.toLowerCase() === "pending" || transaction.status.toLowerCase() === "processing" ? (
        <p className={`mt-4 rounded-xl border p-3 text-sm ${light ? "border-amber-200 bg-amber-50 text-amber-900" : "border-amber-400/20 bg-amber-400/5 text-amber-200"}`} aria-live="polite">
          {transaction.message || "Payment is awaiting provider confirmation. Funds remain reserved."}
        </p>
      ) : null}
    </section>
  )
}
