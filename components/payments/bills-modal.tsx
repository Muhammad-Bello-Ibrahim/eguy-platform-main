"use client"

import type React from "react"

import { useEffect, useRef, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, Receipt, Lightbulb, Droplets, Tv, GraduationCap, KeyRound } from "lucide-react"
import { cn } from "@/lib/utils"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { useTransactionPinSetup } from "@/components/auth/transaction-pin-setup-dialog"
import { useTransactionResultModal } from "@/components/ui/transaction-result-modal"
import { useElectricityVerification } from "@/hooks/use-electricity-verification"
import { ElectricityReceipt, type ElectricityReceiptData } from "@/components/receipt/electricity-receipt"

interface BillsModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  initialServiceType?: string
}

const billTypes = [
  { value: "electricity", label: "Electricity", icon: Lightbulb, color: "text-amber-500", bgColor: "bg-amber-100", ringColor: "ring-amber-500/20" },
  { value: "water", label: "Water", icon: Droplets, color: "text-cyan-500", bgColor: "bg-cyan-100", ringColor: "ring-cyan-500/20" },
  { value: "tv", label: "TV Subscription", icon: Tv, color: "text-rose-500", bgColor: "bg-rose-100", ringColor: "ring-rose-500/20" },
  { value: "education", label: "Education", icon: GraduationCap, color: "text-blue-500", bgColor: "bg-blue-100", ringColor: "ring-blue-500/20" },
]

const providers = {
  electricity: [
    { value: "ekedc", label: "Eko Electricity (EKEDC)" },
    { value: "ikedc", label: "Ikeja Electric (IKEDC)" },
    { value: "aedc", label: "Abuja Electricity (AEDC)" },
    { value: "phed", label: "Port Harcourt Electric (PHED)" },
  ],
  water: [
    { value: "lagos-water", label: "Lagos Water Corporation" },
    { value: "abuja-water", label: "FCT Water Board" },
    { value: "kano-water", label: "Kano State Water Board" },
  ],
  tv: [
    { value: "dstv", label: "DSTV" },
    { value: "gotv", label: "GOtv" },
    { value: "startimes", label: "StarTimes" },
    { value: "showmax", label: "Showmax" },
  ],
  education: [
    { value: "waec", label: "WAEC" },
    { value: "jamb", label: "JAMB" },
    { value: "neco", label: "NECO" },
  ],
}

export function BillsModal({ isOpen, onClose, onSuccess, initialServiceType }: BillsModalProps) {
  const [formData, setFormData] = useState({
    serviceType: "",
    provider: "",
    recipient: "",
    amount: "",
    customerInfo: "",
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")
  const [pendingMessage, setPendingMessage] = useState("")
  const [pendingReference, setPendingReference] = useState<string | null>(null)
  const [electricityReceipt, setElectricityReceipt] = useState<ElectricityReceiptData | null>(null)
  const [pin, setPin] = useState("")
  const [meterType, setMeterType] = useState<"PRE" | "POST">("PRE")
  const [detailsConfirmed, setDetailsConfirmed] = useState(false)
  const idempotencyKeyRef = useRef<string | null>(null)
  const { ensureTransactionPin, transactionPinSetupDialog } = useTransactionPinSetup()
  const { showSuccess, showFailure, transactionResultModal } = useTransactionResultModal()
  const meterVerification = useElectricityVerification(
    formData.serviceType === "electricity" ? formData.provider : "",
    formData.serviceType === "electricity" ? formData.recipient : "",
    meterType,
  )

  useEffect(() => {
    idempotencyKeyRef.current = null
    setDetailsConfirmed(false)
  }, [meterVerification.verification?.id])

  useEffect(() => {
    if (!isOpen) return
    ensureTransactionPin()
      .then((createdPin) => {
        if (createdPin) setPin(createdPin)
      })
      .catch((setupError) => {
        setError(setupError instanceof Error ? setupError.message : "Could not check transaction PIN")
      })
  }, [ensureTransactionPin, isOpen])

  useEffect(() => {
    if (!isOpen || !initialServiceType) return
    setFormData((current) => ({ ...current, serviceType: initialServiceType, provider: "" }))
  }, [initialServiceType, isOpen])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setPendingMessage("")
    setIsLoading(true)

    const amount = Number.parseFloat(formData.amount)
    const minimumAmount = formData.serviceType === "electricity" ? 1000 : 100
    if (!amount || amount < minimumAmount) {
      setError(`Minimum bill payment amount is ₦${minimumAmount.toLocaleString()}`)
      setIsLoading(false)
      return
    }
    if (formData.serviceType === "electricity" && (!meterVerification.isVerified || !detailsConfirmed)) {
      setError("Verify the meter and confirm its details before paying")
      setIsLoading(false)
      return
    }

    try {
      // Use specific API endpoints for different services
      let endpoint = "/api/payments/bills"
      let requestBody: any = {
        serviceType: formData.serviceType,
        provider: formData.provider,
        amount: amount,
        recipient: formData.recipient,
        customerInfo: formData.customerInfo,
        pin,
      }

      // Use specific APIs for better integration
      if (formData.serviceType === "water") {
        endpoint = "/api/payments/water"
        requestBody = {
          provider: formData.provider,
          meterNumber: formData.recipient,
          amount: amount,
          customerInfo: formData.customerInfo,
          pin,
        }
      } else if (formData.serviceType === "electricity") {
        endpoint = "/api/payments/electricity"
        requestBody = {
          disco: formData.provider,
          meterType,
          meterNumber: formData.recipient,
          amount: amount,
          verificationId: meterVerification.verification?.id,
          idempotencyKey: idempotencyKeyRef.current || (idempotencyKeyRef.current = crypto.randomUUID()),
          pin,
        }
      } else if (formData.serviceType === "education") {
        endpoint = "/api/payments/education"
        requestBody = {
          service: formData.provider,
          bills_code: formData.serviceType,
          regNumber: formData.recipient,
          amount: amount,
          pin,
        }
      }
      // TV subscriptions use the general bills API

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Bill payment failed")
      }

      if (formData.serviceType === "electricity" && data.status === "pending") {
        setPendingReference(data.reference || null)
        setPendingMessage([
          data.message || "Your payment is awaiting provider confirmation. Funds remain reserved; do not retry.",
          data.reference ? `Reference: ${data.reference}` : "",
        ].filter(Boolean).join(" "))
        setIsLoading(false)
        onSuccess()
        return
      }

      if (formData.serviceType === "electricity" && ["failed", "cancelled"].includes(data.status)) {
        throw new Error(data.message || "The electricity provider could not complete this payment")
      }

      if (formData.serviceType === "electricity") {
        setElectricityReceipt({
          disco: data.disco || formData.provider,
          providerName: data.providerName || data.disco || formData.provider,
          customerName: data.customerName ?? meterVerification.verification?.customerName,
          meterNumber: data.meterNumber || formData.recipient,
          meterType: data.meterType || meterType,
          amount: Number(data.amount ?? amount),
          meterToken: data.meterToken || null,
          reference: data.reference,
          providerReference: data.providerReference || null,
          createdAt: data.createdAt || new Date().toISOString(),
          status: data.status || "approved",
          message: data.message,
        })
        onSuccess()
        return
      }

      showSuccess({
        title: "Bill Payment Successful",
        description: `₦${amount.toLocaleString()} ${formData.serviceType} payment completed.`,
        transactionId: data.reference,
        amount,
        service: `${formData.provider} ${formData.serviceType}`,
        onClose: () => {
          onSuccess()
          onClose()
          setFormData({ serviceType: "", provider: "", recipient: "", amount: "", customerInfo: "" })
          setPin("")
        },
      })
    } catch (error) {
      const description = error instanceof Error ? error.message : "Something went wrong"
      setError(description)
      showFailure({ title: "Bill Payment Failed", description, errorCode: "BILL_PAYMENT_ERROR" })
    } finally {
      setIsLoading(false)
    }
  }

  const refreshPendingElectricity = async () => {
    if (!pendingReference || isLoading) return
    setIsLoading(true)
    try {
      const response = await fetch(`/api/payments/electricity/status?reference=${encodeURIComponent(pendingReference)}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not check payment status")
      if (data.status === "completed" || data.status === "approved") {
        setElectricityReceipt({
          disco: data.disco || formData.provider,
          providerName: data.providerName || data.disco || formData.provider,
          customerName: data.customerName || null,
          meterNumber: data.meterNumber || formData.recipient,
          meterType: data.meterType || meterType,
          amount: Number(data.amount ?? formData.amount),
          meterToken: data.meterToken || null,
          reference: data.reference || pendingReference,
          providerReference: data.providerReference || null,
          createdAt: data.createdAt || new Date().toISOString(),
          status: data.status,
          message: data.message,
        })
        setPendingMessage("")
        setPendingReference(null)
        onSuccess()
      } else if (data.status === "failed" || data.status === "cancelled") {
        setPendingMessage("")
        setError(data.message || "The payment failed and reserved funds were released.")
        setPendingReference(null)
      } else {
        setPendingMessage(data.message || "Payment is still pending. Funds remain reserved.")
      }
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Could not check payment status")
    } finally {
      setIsLoading(false)
    }
  }

  const selectedBillType = billTypes.find((type) => type.value === formData.serviceType)

  return (
    <>
    {transactionPinSetupDialog}
    {transactionResultModal}
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader className="flex flex-col items-center justify-center text-center pb-2">
          <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center mb-4 ring-8 ring-purple-50/50">
            <Receipt className="w-8 h-8 text-purple-600" />
          </div>
          <DialogTitle className="text-2xl font-bold bg-gradient-to-br from-gray-900 to-gray-600 bg-clip-text text-transparent">
            Pay Bills
          </DialogTitle>
          <DialogDescription className="text-gray-500 text-base max-w-[280px] mx-auto">
            Pay your utility bills quickly and securely
          </DialogDescription>
        </DialogHeader>

        {electricityReceipt ? (
          <div className="space-y-4">
            <ElectricityReceipt transaction={electricityReceipt} variant="light" />
            <Button
              type="button"
              onClick={() => {
                setElectricityReceipt(null)
                setFormData({ serviceType: "", provider: "", recipient: "", amount: "", customerInfo: "" })
                setPin("")
                onClose()
              }}
              className="w-full rounded-xl"
            >
              Done
            </Button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {pendingMessage && (
            <div className="space-y-2">
              <Alert className="rounded-2xl border-amber-200 bg-amber-50/70">
                <AlertDescription className="text-center font-medium text-amber-900">{pendingMessage}</AlertDescription>
              </Alert>
              {pendingReference && (
                <Button type="button" variant="outline" onClick={() => { void refreshPendingElectricity() }} disabled={isLoading} className="w-full">
                  {isLoading ? "Checking status..." : "Check payment status"}
                </Button>
              )}
            </div>
          )}
          {error && (
            <Alert variant="destructive" className={cn("rounded-2xl", "border-red-100 bg-red-50/50")}>
              <AlertDescription className="font-medium text-red-700 text-center">{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            <Label className="text-sm font-semibold text-gray-700 ml-1">Service Type</Label>
            <div className="grid grid-cols-2 gap-3">
              {billTypes.map((type) => (
                <div
                  key={type.value}
                  onClick={() => setFormData(prev => ({ ...prev, serviceType: type.value, provider: "" }))}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all hover:bg-white hover:border-purple-200 hover:shadow-sm",
                    formData.serviceType === type.value
                      ? `bg-white border-purple-500 ring-2 ${type.ringColor}`
                      : "bg-gray-50 border-gray-100"
                  )}
                >
                  <div className={cn("w-10 h-10 rounded-full flex items-center justify-center", type.bgColor)}>
                    <type.icon className={cn("w-5 h-5", type.color)} />
                  </div>
                  <span className="font-semibold text-gray-700 text-sm">{type.label}</span>
                </div>
              ))}
            </div>
          </div>

          {formData.serviceType && (
            <div className="space-y-3">
              <Label htmlFor="provider" className="text-sm font-semibold text-gray-700 ml-1">Provider</Label>
              <Select
                value={formData.provider}
                onValueChange={(value) => setFormData((prev) => ({ ...prev, provider: value }))}
              >
                <SelectTrigger className="w-full h-14 rounded-xl border border-gray-200 bg-gray-50/50 px-4 text-base font-medium text-gray-900 focus:ring-2 focus:ring-purple-100">
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  {providers[formData.serviceType as keyof typeof providers]?.map((provider) => (
                    <SelectItem key={provider.value} value={provider.value}>
                      {provider.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {formData.serviceType === "electricity" && (
            <div className="space-y-3 rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
              <Label className="text-sm font-semibold text-gray-700">Meter type</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["PRE", "POST"] as const).map((type) => (
                  <Button
                    key={type}
                    type="button"
                    variant={meterType === type ? "default" : "outline"}
                    onClick={() => {
                      setMeterType(type)
                      setDetailsConfirmed(false)
                    }}
                    className="rounded-xl"
                  >
                    {type === "PRE" ? "Prepaid" : "Postpaid"}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <Label htmlFor="recipient" className="text-sm font-semibold text-gray-700 ml-1">
              {formData.serviceType === "electricity"
                ? "Meter Number"
                : formData.serviceType === "water"
                  ? "Account Number"
                  : formData.serviceType === "tv"
                    ? "Smart Card Number"
                    : formData.serviceType === "education"
                      ? "Registration Number"
                      : "Account/Reference Number"}
            </Label>
            <Input
              id="recipient"
              type="text"
              placeholder={
                formData.serviceType === "electricity"
                  ? "Enter meter number"
                  : formData.serviceType === "water"
                    ? "Enter account number"
                    : formData.serviceType === "tv"
                      ? "Enter smart card number"
                      : formData.serviceType === "education"
                        ? "Enter registration number"
                        : "Enter account/reference number"
              }
              value={formData.recipient}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, recipient: e.target.value }))
                setDetailsConfirmed(false)
              }}
              className="h-14 rounded-2xl text-lg bg-gray-50/50 border-gray-200 focus:bg-white transition-all"
              required
            />
          </div>

          {formData.serviceType === "electricity" && (
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => { void meterVerification.verify() }}
                disabled={
                  meterVerification.isVerifying ||
                  !formData.provider ||
                  formData.recipient.trim().length < 8
                }
                className="w-full rounded-xl"
              >
                {meterVerification.isVerifying ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Verifying meter...</>
                ) : meterVerification.isVerified ? (
                  "Verify meter again"
                ) : (
                  "Verify meter"
                )}
              </Button>
              {meterVerification.error && (
                <p className="text-sm text-red-600">{meterVerification.error}</p>
              )}
              {meterVerification.isVerified && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Registered customer</p>
                  {meterVerification.verification?.customerName ? (
                    <p className="mt-1 font-bold text-green-800">{meterVerification.verification.customerName}</p>
                  ) : (
                    <p className="mt-1 text-sm font-medium text-amber-800">
                      Meter verified, but the registered customer name could not be retrieved.
                    </p>
                  )}
                  <label className="mt-3 flex items-start gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={detailsConfirmed}
                      onChange={(event) => setDetailsConfirmed(event.target.checked)}
                      className="mt-1 accent-purple-600"
                    />
                    <span>I confirm the provider, meter number, and meter type are correct.</span>
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <Label htmlFor="amount" className="text-sm font-semibold text-gray-700 ml-1">Amount (₦)</Label>
            <Input
              id="amount"
              type="number"
              placeholder="Enter amount"
              value={formData.amount}
              onChange={(e) => setFormData((prev) => ({ ...prev, amount: e.target.value }))}
              min={formData.serviceType === "electricity" ? "1000" : "100"}
              step="1"
              className="h-14 rounded-2xl text-lg bg-gray-50/50 border-gray-200 focus:bg-white transition-all"
              required
            />
          </div>

          {formData.serviceType !== "electricity" && (
          <div className="space-y-3">
            <Label htmlFor="customerInfo" className="text-sm font-semibold text-gray-700 ml-1">Customer Name (Optional)</Label>
            <Input
              id="customerInfo"
              type="text"
              placeholder="Enter customer name"
              value={formData.customerInfo}
              onChange={(e) => setFormData((prev) => ({ ...prev, customerInfo: e.target.value }))}
              className="h-14 rounded-2xl text-lg bg-gray-50/50 border-gray-200 focus:bg-white transition-all"
            />
          </div>
          )}

          {formData.amount && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-purple-600" />
                <Label htmlFor="pin" className="text-sm font-semibold text-gray-700">Transaction PIN</Label>
              </div>
              <div className="flex justify-center py-1">
                <InputOTP
                  maxLength={4}
                  value={pin}
                  onChange={(value) => setPin(value)}
                >
                  <InputOTPGroup className="gap-3">
                    {[0, 1, 2, 3].map((i) => (
                      <InputOTPSlot
                        key={i}
                        index={i}
                        masked
                        className="w-11 h-14 text-xl font-black border-2 border-gray-200 rounded-2xl bg-gray-50 text-gray-900 data-[active=true]:border-purple-500 data-[active=true]:ring-purple-100 transition-all text-center"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>
            </div>
          )}

          <Button
            type="submit"
            disabled={
              isLoading || !formData.serviceType || !formData.provider || !formData.recipient || !formData.amount || pin.length !== 4
              || !!pendingMessage
              || (formData.serviceType === "electricity" && (!meterVerification.isVerified || !detailsConfirmed))
            }
            className="w-full h-12 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-lg shadow-xl shadow-purple-200 transition-all duration-200 disabled:opacity-70 mt-4"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Processing...
              </>
            ) : (
              "Pay Bill"
            )}
          </Button>
        </form>
        )}
      </DialogContent>
    </Dialog>
    </>
  )
}
