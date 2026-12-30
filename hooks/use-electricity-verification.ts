"use client"

import { useCallback, useEffect, useRef, useState } from "react"

type Verification = {
  id: string
  disco: string
  meterNumber: string
  meterType: "PRE" | "POST"
  customerName: string | null
}

export function useElectricityVerification(
  disco: string,
  meterNumber: string,
  meterType: "PRE" | "POST",
) {
  const [verification, setVerification] = useState<Verification | null>(null)
  const [isVerifying, setIsVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const activeKey = JSON.stringify([disco, meterNumber.trim(), meterType])
  const activeKeyRef = useRef(activeKey)
  const requestIdRef = useRef(0)
  const requestActiveRef = useRef(false)
  const controllerRef = useRef<AbortController | null>(null)
  activeKeyRef.current = activeKey

  useEffect(() => {
    requestIdRef.current += 1
    requestActiveRef.current = false
    controllerRef.current?.abort()
    controllerRef.current = null
    setVerification(null)
    setError(null)
    setMessage(null)
    setIsVerifying(false)

    return () => {
      requestIdRef.current += 1
      controllerRef.current?.abort()
    }
  }, [activeKey])

  const verify = useCallback(async () => {
    if (requestActiveRef.current || !disco || !meterNumber.trim() || meterNumber.trim().length < 8) return

    requestActiveRef.current = true
    const requestId = ++requestIdRef.current
    const requestKey = activeKeyRef.current
    const controller = new AbortController()
    controllerRef.current = controller
    setIsVerifying(true)
    setVerification(null)
    setError(null)
    setMessage(null)

    try {
      const response = await fetch("/api/services/electricity/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disco, meterNumber: meterNumber.trim(), meterType }),
        signal: controller.signal,
      })
      const data = await response.json()
      if (!response.ok || !data.verified || !data.verificationId) {
        throw new Error(data.error || "Could not verify this meter")
      }

      if (requestId !== requestIdRef.current || requestKey !== activeKeyRef.current) return
      setVerification({
        id: data.verificationId,
        disco,
        meterNumber: meterNumber.trim(),
        meterType,
        customerName: typeof data.customerName === "string" && data.customerName.trim()
          ? data.customerName.trim()
          : null,
      })
      setMessage(data.message || "Meter verified")
    } catch (verificationError) {
      if (controller.signal.aborted || requestId !== requestIdRef.current || requestKey !== activeKeyRef.current) return
      setError(verificationError instanceof Error ? verificationError.message : "Could not verify this meter")
    } finally {
      if (requestId === requestIdRef.current) {
        requestActiveRef.current = false
        controllerRef.current = null
        setIsVerifying(false)
      }
    }
  }, [disco, meterNumber, meterType])

  const isVerified =
    !!verification &&
    verification.disco === disco &&
    verification.meterNumber === meterNumber.trim() &&
    verification.meterType === meterType

  return {
    verification: isVerified ? verification : null,
    isVerified,
    isVerifying,
    error,
    message,
    verify,
  }
}
