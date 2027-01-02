"use client"

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { AlertCircle, X, HelpCircle } from "lucide-react"

interface ErrorModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  description: string
  helpText?: string
}

export function ErrorModal({ isOpen, onClose, title, description, helpText }: ErrorModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-0 shadow-2xl dark:border-slate-800 dark:bg-background-dark"
      >
        <DialogHeader className="relative flex flex-col items-center justify-center bg-gradient-to-br from-red-500/10 to-red-500/5 px-6 pb-8 pt-6 text-center">
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-slate-700 transition-colors hover:bg-white dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </DialogClose>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15">
            <AlertCircle className="h-8 w-8 text-red-600 dark:text-red-400" />
          </div>
          <DialogTitle className="text-2xl font-bold text-slate-900 dark:text-white">
            {title}
          </DialogTitle>
          <DialogDescription className="mt-2 max-w-[90%] text-sm text-slate-600 dark:text-slate-400">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 p-6">
          {helpText && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-start gap-3 text-sm text-slate-600 dark:text-slate-400">
                <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                <div>
                  <span className="mb-1 block font-semibold text-slate-900 dark:text-slate-100">Suggestion</span>
                  <p className="leading-relaxed">{helpText}</p>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2">
            <Button
              onClick={onClose}
              className="h-12 w-full rounded-xl bg-red-600 text-base font-bold text-white shadow-lg transition-all duration-200 hover:bg-red-700 hover:shadow-red-500/25"
            >
              Try Again
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
