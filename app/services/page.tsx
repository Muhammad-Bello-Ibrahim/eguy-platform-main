"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  ArrowLeftRight,
  Banknote,
  Bus,
  Check,
  ChevronRight,
  CreditCard,
  GraduationCap,
  HeartPulse,
  Lightbulb,
  PiggyBank,
  Smartphone,
  Ticket,
  Tv,
  Users,
  WalletCards,
  Wifi,
} from "lucide-react"
import { BillsModal } from "@/components/payments/bills-modal"
import { cn } from "@/lib/utils"

type ActiveService = {
  title: string
  description: string
  icon: typeof Smartphone
  href?: string
  billType?: string
  tone: string
}

const activeServices: ActiveService[] = [
  {
    title: "Airtime",
    description: "Top up any mobile network",
    icon: Smartphone,
    href: "/services/airtime",
    tone: "text-sky-600 bg-sky-500/10 dark:text-sky-300",
  },
  {
    title: "Data",
    description: "Buy a plan for your phone",
    icon: Wifi,
    href: "/services/airtime?type=data",
    tone: "text-violet-600 bg-violet-500/10 dark:text-violet-300",
  },
  {
    title: "Cable TV",
    description: "Renew your TV subscription",
    icon: Tv,
    href: "/services/cable",
    tone: "text-rose-600 bg-rose-500/10 dark:text-rose-300",
  },
  {
    title: "Electricity",
    description: "Pay prepaid or postpaid bills",
    icon: Lightbulb,
    href: "/services/electricity",
    tone: "text-amber-600 bg-amber-500/10 dark:text-amber-300",
  },
  {
    title: "Water",
    description: "Pay your water utility bill",
    icon: Banknote,
    billType: "water",
    tone: "text-cyan-600 bg-cyan-500/10 dark:text-cyan-300",
  },
  {
    title: "Education",
    description: "Pay examination and school fees",
    icon: GraduationCap,
    billType: "education",
    tone: "text-indigo-600 bg-indigo-500/10 dark:text-indigo-300",
  },
  {
    title: "Referrals",
    description: "Grow your network and rewards",
    icon: Users,
    href: "/elevatex",
    tone: "text-emerald-700 bg-emerald-500/10 dark:text-emerald-300",
  },
]

const comingSoonServices = [
  { title: "Money transfers", description: "Send money to other wallets", icon: ArrowLeftRight },
  { title: "Savings", description: "Build a savings goal", icon: PiggyBank },
  { title: "Gift cards", description: "Shop popular gift cards", icon: CreditCard },
  { title: "Insurance", description: "Explore cover for everyday life", icon: HeartPulse },
  { title: "Transport", description: "Book your next trip", icon: Bus },
  { title: "Event tickets", description: "Discover events near you", icon: Ticket },
]

export default function ServicesPage() {
  const router = useRouter()
  const [billType, setBillType] = useState<string>()

  const openBill = (type: string) => setBillType(type)

  return (
    <main className="min-h-screen bg-background-light pb-28 text-slate-900 dark:bg-background-dark dark:text-slate-100">
      <div className="mx-auto max-w-3xl px-5">
        <header className="sticky top-0 z-30 -mx-5 flex items-center gap-4 border-b border-slate-200/80 bg-background-light/90 px-5 pb-4 pt-12 backdrop-blur-xl dark:border-white/5 dark:bg-background-dark/90">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold tracking-tight">Explore services</h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Everything you need, all in one place</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <WalletCards className="h-5 w-5" />
          </div>
        </header>

        <section className="pb-7 pt-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary/75 p-6 text-primary-foreground shadow-lg shadow-primary/15">
            <div className="absolute -right-7 -top-10 h-40 w-40 rounded-full border-[24px] border-white/10" />
            <div className="relative max-w-md">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider ring-1 ring-white/10">
                <Check className="h-3 w-3" /> Simple & secure
              </span>
              <h2 className="mt-4 text-2xl font-black leading-tight">Your everyday services</h2>
              <p className="mt-2 text-sm leading-6 text-white/80">Choose a service to get started. More ways to pay and manage your money are on the way.</p>
            </div>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-end justify-between px-1">
            <div>
              <h2 className="text-sm font-extrabold">Available now</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Ready whenever you are</p>
            </div>
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">{activeServices.length} services</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {activeServices.map((service) => {
              const Icon = service.icon
              const onClick = service.href
                ? () => router.push(service.href!)
                : () => openBill(service.billType!)
              return (
                <button
                  type="button"
                  key={service.title}
                  onClick={onClick}
                  className="group flex min-h-36 flex-col items-start rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md dark:border-white/5 dark:bg-card-dark/70 dark:hover:bg-card-dark"
                >
                  <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", service.tone)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-4 flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-bold">{service.title}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                  </span>
                  <span className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">{service.description}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section className="mt-8">
          <div className="mb-3 px-1">
            <h2 className="text-sm font-extrabold">Coming soon</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">We’re working on more ways to serve you</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {comingSoonServices.map((service) => {
              const Icon = service.icon
              return (
                <div
                  key={service.title}
                  aria-disabled="true"
                  className="relative flex min-h-36 cursor-not-allowed flex-col items-start overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-100/70 p-4 opacity-65 dark:border-white/5 dark:bg-white/[0.025] dark:opacity-55"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/80 text-slate-500 dark:bg-white/5 dark:text-slate-500">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-4 flex w-full items-center justify-between gap-1">
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-300">{service.title}</span>
                    <span className="material-icons-round text-sm text-slate-400">lock</span>
                  </span>
                  <span className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-500">{service.description}</span>
                  <span className="absolute right-2 top-2 rounded-full bg-slate-200/90 px-2 py-1 text-[8px] font-extrabold uppercase tracking-wider text-slate-500 dark:bg-white/10 dark:text-slate-400">Coming soon</span>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <BillsModal
        isOpen={Boolean(billType)}
        initialServiceType={billType}
        onClose={() => setBillType(undefined)}
        onSuccess={() => setBillType(undefined)}
      />
    </main>
  )
}
