"use client"

import { useCallback, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { KeyRound, Loader2 } from "lucide-react"

export function useTransactionPinSetup() {
  const [isOpen, setIsOpen] = useState(false)
  const [pin, setPin] = useState("")
  const [confirmPin, setConfirmPin] = useState("")
  const [error, setError] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const resolvePending = useRef<((pin: string | undefined) => void) | null>(null)
  const requestInProgress = useRef<Promise<string | undefined> | null>(null)

  const ensureTransactionPin = useCallback(async () => {
    if (requestInProgress.current) {
      return requestInProgress.current
    }

    requestInProgress.current = (async () => {
      const response = await fetch("/api/auth/transaction-pin", { cache: "no-store" })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "Could not check transaction PIN")
      }

      if (data.configured) {
        return undefined
      }

      return new Promise<string | undefined>((resolve) => {
        resolvePending.current = resolve
        setPin("")
        setConfirmPin("")
        setError("")
        setIsOpen(true)
      })
    })()

    try {
      return await requestInProgress.current
    } finally {
      requestInProgress.current = null
    }
  }, [])

  const closeDialog = (open: boolean) => {
    if (open || isSaving) return
    setIsOpen(false)
    resolvePending.current?.(undefined)
    resolvePending.current = null
    requestInProgress.current = null
  }

  const savePin = async () => {
    if (!/^\d{4}$/.test(pin)) {
      setError("PIN must be exactly 4 digits")
      return
    }
    if (pin !== confirmPin) {
      setError("PINs do not match")
      return
    }

    setError("")
    setIsSaving(true)
    try {
      const response = await fetch("/api/auth/transaction-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || "Could not create transaction PIN")
      }

      resolvePending.current?.(pin)
      resolvePending.current = null
      setIsOpen(false)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create transaction PIN")
    } finally {
      setIsSaving(false)
    }
  }

  const dialog = (
    <Dialog open={isOpen} onOpenChange={closeDialog}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="h-6 w-6" />
          </div>
          <DialogTitle>Create a transaction PIN</DialogTitle>
          <DialogDescription>
            Set a 4-digit PIN to continue. It will be saved securely to your account and used to authorize transactions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <p className="text-center text-sm font-medium">New PIN</p>
            <div className="flex justify-center">
              <InputOTP maxLength={4} value={pin} onChange={setPin} disabled={isSaving}>
                <InputOTPGroup className="gap-3">
                  {[0, 1, 2, 3].map((index) => (
                    <InputOTPSlot key={index} index={index} masked className="h-12 w-12 rounded-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-center text-sm font-medium">Confirm PIN</p>
            <div className="flex justify-center">
              <InputOTP maxLength={4} value={confirmPin} onChange={setConfirmPin} disabled={isSaving}>
                <InputOTPGroup className="gap-3">
                  {[0, 1, 2, 3].map((index) => (
                    <InputOTPSlot key={index} index={index} masked className="h-12 w-12 rounded-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
          </div>

          <Button
            type="button"
            className="w-full"
            onClick={savePin}
            disabled={isSaving || pin.length !== 4 || confirmPin.length !== 4}
          >
            {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {isSaving ? "Saving PIN..." : "Create PIN"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )

  return { ensureTransactionPin, transactionPinSetupDialog: dialog }
}
