"use client"

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { CheckCircle, Check, X } from "lucide-react"

interface SuccessModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  description: string
  transactionId?: string
  amount?: number
  service?: string
}

export function SuccessModal({ isOpen, onClose, title, description, transactionId, amount, service }: SuccessModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 shadow-2xl dark:border-slate-800 dark:bg-background-dark"
      >
        <DialogHeader className="relative flex flex-col items-center justify-center bg-gradient-to-br from-green-500/10 to-green-500/5 px-6 pb-8 pt-6 text-center">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-slate-700 transition-colors hover:bg-white dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogClose>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15">
            <CheckCircle className="h-8 w-8 text-green-600 dark:text-green-400" />
          </div>
          <DialogTitle className="text-2xl font-bold text-slate-900 dark:text-white">
            {title}
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-[90%] text-sm text-slate-600 dark:text-slate-400">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 p-6">
          {(transactionId || amount || service) && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/50">
              {transactionId && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Transaction ID</span>
                  <span className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">{transactionId}</span>
                </div>
              )}
              {service && (
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-500 dark:text-slate-400">Service</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{service}</span>
                </div>
              )}
              {amount && (
                <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2 text-sm dark:border-slate-700">
                  <span className="font-bold text-slate-900 dark:text-slate-100">Amount Paid</span>
                  <span className="text-lg font-bold text-green-600 dark:text-green-400">₦{amount.toLocaleString()}</span>
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <Button
              onClick={onClose}
              className="h-12 w-full rounded-xl bg-green-600 text-base font-bold text-white shadow-lg transition-all duration-200 hover:bg-green-700 hover:shadow-green-500/25"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
