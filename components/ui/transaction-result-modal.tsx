"use client"

import { useCallback, useState } from "react"
import { ErrorModal } from "@/components/ui/error-modal"
import { SuccessModal } from "@/components/ui/success-modal"

type TransactionResult = {
  type: "success" | "error"
  title: string
  description: string
  transactionId?: string
  amount?: number
  service?: string
  errorCode?: string
  onClose?: () => void
}

export function useTransactionResultModal() {
  const [result, setResult] = useState<TransactionResult | null>(null)

  const showSuccess = useCallback((options: Omit<TransactionResult, "type" | "errorCode">) => {
    setResult({ ...options, type: "success" })
  }, [])
  const showFailure = useCallback((options: Omit<TransactionResult, "type" | "transactionId" | "amount" | "service">) => {
    setResult({ ...options, type: "error" })
  }, [])

  const close = () => {
    const onClose = result?.onClose
    setResult(null)
    onClose?.()
  }

  const transactionResultModal = result?.type === "success" ? (
    <SuccessModal
      isOpen
      onClose={close}
      title={result.title}
      description={result.description}
      transactionId={result.transactionId}
      amount={result.amount}
      service={result.service}
    />
  ) : result ? (
    <ErrorModal
      isOpen
      onClose={close}
      title={result.title}
      description={result.description}
      errorCode={result.errorCode}
    />
  ) : null

  return { showSuccess, showFailure, transactionResultModal }
}
