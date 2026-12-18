"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  Clock3,
  Gift,
  Loader2,
  Megaphone,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface Notification {
  id: string
  type: "transaction" | "referral" | "security" | "system" | "promotion" | string
  title: string
  message: string
  amount?: number
  status: "success" | "error" | "warning" | "info"
  read: boolean
  createdAt: string
  actionUrl?: string
  metadata?: { transactionType?: string }
}

type Filter = "all" | "transactions" | "updates" | "security" | "unread"

const PAGE_SIZE = 50

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "transactions", label: "Transactions" },
  { id: "updates", label: "Updates" },
  { id: "security", label: "Security" },
  { id: "unread", label: "Unread" },
]

function notificationIcon(type: string) {
  if (type === "transaction") return Wallet
  if (type === "referral") return Users
  if (type === "security") return ShieldCheck
  if (type === "promotion") return Gift
  if (type === "system") return Megaphone
  return Bell
}

function notificationColor(type: string, status: Notification["status"]) {
  if (status === "error") return "bg-rose-500/10 text-rose-500 ring-rose-500/15"
  if (status === "warning") return "bg-amber-500/10 text-amber-500 ring-amber-500/15"
  if (type === "transaction") return "bg-emerald-500/10 text-emerald-500 ring-emerald-500/15"
  if (type === "promotion") return "bg-violet-500/10 text-violet-500 ring-violet-500/15"
  if (type === "security") return "bg-sky-500/10 text-sky-500 ring-sky-500/15"
  return "bg-primary/10 text-primary ring-primary/15"
}

function formatTime(dateString: string) {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return "Just now"
  const elapsed = Math.max(0, Date.now() - date.getTime())
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  if (hours < 48) return "Yesterday"
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

function dayLabel(dateString: string) {
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return "Earlier"
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return "Today"
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday"
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
}

export default function NotificationsPage() {
  const router = useRouter()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [activeFilter, setActiveFilter] = useState<Filter>("all")
  const [search, setSearch] = useState("")
  const [loadError, setLoadError] = useState("")
  const requestLock = useRef(false)

  const fetchLatest = useCallback(async (initial = false) => {
    if (requestLock.current) return
    requestLock.current = true
    if (initial) setLoading(true)
    else setRefreshing(true)

    try {
      const response = await fetch(`/api/notifications?limit=${PAGE_SIZE}&offset=0`, { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not load notifications")

      const latest = (data.notifications || []) as Notification[]
      setNotifications((current) => {
        const byId = new Map<string, Notification>()
        for (const notification of [...current, ...latest]) byId.set(notification.id, notification)
        return [...byId.values()]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, Math.max(PAGE_SIZE, current.length))
      })
      setUnreadCount(data.unread || 0)
      setHasMore(Boolean(data.hasMore))
      setLoadError("")
    } catch (error) {
      console.error("Notifications fetch error:", error)
      setLoadError(error instanceof Error ? error.message : "Could not load notifications")
    } finally {
      requestLock.current = false
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchLatest(true)
    const intervalId = window.setInterval(() => fetchLatest(), 10000)
    return () => window.clearInterval(intervalId)
  }, [fetchLatest])

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const response = await fetch(`/api/notifications?limit=${PAGE_SIZE}&offset=${notifications.length}`, { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not load more notifications")
      const older = (data.notifications || []) as Notification[]
      setNotifications((current) => {
        const byId = new Map(current.map((notification) => [notification.id, notification]))
        for (const notification of older) byId.set(notification.id, notification)
        return [...byId.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      })
      setHasMore(Boolean(data.hasMore))
      setLoadError("")
    } catch (error) {
      console.error("Load more notifications error:", error)
      setLoadError(error instanceof Error ? error.message : "Could not load more notifications")
    } finally {
      setLoadingMore(false)
    }
  }

  const markAsRead = async (ids: string[]) => {
    if (ids.length === 0) return
    try {
      const response = await fetch("/api/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: ids }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not update notifications")
      setNotifications((current) => current.map((item) => ids.includes(item.id) ? { ...item, read: true } : item))
      setUnreadCount((count) => Math.max(0, count - (data.updatedCount ?? ids.length)))
    } catch (error) {
      console.error("Mark notifications as read error:", error)
      setLoadError(error instanceof Error ? error.message : "Could not update notifications")
    }
  }

  const markAllAsRead = async () => {
    try {
      const response = await fetch("/api/notifications", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllAsRead: true }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not update notifications")
      setNotifications((current) => current.map((item) => ({ ...item, read: true })))
      setUnreadCount(0)
    } catch (error) {
      console.error("Mark all notifications as read error:", error)
      setLoadError(error instanceof Error ? error.message : "Could not update notifications")
    }
  }

  const deleteNotification = async (id: string) => {
    const deleted = notifications.find((item) => item.id === id)
    setNotifications((current) => current.filter((item) => item.id !== id))
    if (deleted && !deleted.read) setUnreadCount((count) => Math.max(0, count - 1))
    try {
      const response = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Could not delete notification")
    } catch (error) {
      console.error("Delete notification error:", error)
      if (deleted) {
        setNotifications((current) => [...current, deleted].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
        if (!deleted.read) setUnreadCount((count) => count + 1)
      }
      setLoadError(error instanceof Error ? error.message : "Could not delete notification")
    }
  }

  const visibleNotifications = useMemo(() => notifications.filter((notification) => {
    const matchesFilter =
      activeFilter === "all" ||
      (activeFilter === "transactions" && notification.type === "transaction") ||
      (activeFilter === "updates" && ["system", "promotion"].includes(notification.type)) ||
      (activeFilter === "security" && notification.type === "security") ||
      (activeFilter === "unread" && !notification.read)
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || `${notification.title} ${notification.message}`.toLowerCase().includes(query)
    return matchesFilter && matchesSearch
  }), [activeFilter, notifications, search])

  const groupedNotifications = useMemo(() => {
    const groups = new Map<string, Notification[]>()
    for (const notification of visibleNotifications) {
      const label = dayLabel(notification.createdAt)
      groups.set(label, [...(groups.get(label) || []), notification])
    }
    return [...groups.entries()]
  }, [visibleNotifications])

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50 px-5 pt-16 dark:bg-[#0b1715]">
        <div className="mx-auto max-w-2xl animate-pulse space-y-5">
          <div className="h-10 w-56 rounded-xl bg-slate-200 dark:bg-white/10" />
          <div className="h-12 rounded-2xl bg-slate-200 dark:bg-white/10" />
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 rounded-2xl bg-slate-200 dark:bg-white/10" />)}
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-28 text-slate-900 dark:bg-[#0b1715] dark:text-slate-100">
      <div className="mx-auto max-w-2xl px-5">
        <header className="sticky top-0 z-30 -mx-5 flex items-center justify-between border-b border-slate-200/80 bg-slate-50/90 px-5 pb-4 pt-12 backdrop-blur-xl dark:border-white/5 dark:bg-[#0b1715]/90">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <h1 className="text-xl font-extrabold tracking-tight">Notifications</h1>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live updates
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchLatest()}
            disabled={refreshing}
            aria-label="Refresh notifications"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white transition hover:bg-slate-100 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
          >
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          </button>
        </header>

        <section className="py-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-700 p-6 text-white shadow-xl shadow-emerald-900/10">
            <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full border-[24px] border-white/10" />
            <div className="relative flex items-center justify-between gap-5">
              <div>
                <p className="text-sm font-semibold text-white/75">Your activity, all in one place</p>
                <p className="mt-2 text-4xl font-black">{unreadCount}</p>
                <p className="mt-1 text-sm font-medium text-white/80">unread {unreadCount === 1 ? "notification" : "notifications"}</p>
              </div>
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
                <Bell className="h-8 w-8" />
              </div>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="relative mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-50"
              >
                <CheckCheck className="h-4 w-4" /> Mark all as read
              </button>
            )}
          </div>
        </section>

        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search notifications"
            aria-label="Search notifications"
            className="h-12 w-full rounded-2xl border border-slate-200 bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:focus:border-emerald-400"
          />
        </div>

        <nav className="mb-7 flex gap-2 overflow-x-auto pb-1" aria-label="Filter notifications">
          {filters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveFilter(filter.id)}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition",
                activeFilter === filter.id
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-700/15"
                  : "border-slate-200 bg-white text-slate-600 hover:border-emerald-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
              )}
            >
              {filter.label}
              {filter.id === "unread" && unreadCount > 0 && (
                <span className="ml-1.5 rounded-full bg-white/20 px-1.5 py-0.5">{unreadCount}</span>
              )}
            </button>
          ))}
        </nav>

        {loadError && (
          <div role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
            <div className="flex items-start gap-2"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{loadError}</div>
            <button type="button" onClick={() => setLoadError("")} aria-label="Dismiss error"><span className="text-lg leading-none">×</span></button>
          </div>
        )}

        {groupedNotifications.length === 0 ? (
          <section className="rounded-3xl border border-dashed border-slate-300 bg-white/70 px-6 py-14 text-center dark:border-white/10 dark:bg-white/[0.02]">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Bell className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-lg font-bold">{search || activeFilter !== "all" ? "Nothing here yet" : "You're all caught up"}</h2>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-400">
              {search || activeFilter !== "all"
                ? "Try another filter or search term."
                : "Deposits, withdrawals, account updates, announcements and offers will show up here."}
            </p>
          </section>
        ) : (
          <div className="space-y-7">
            {groupedNotifications.map(([label, group]) => (
              <section key={label}>
                <div className="mb-3 flex items-center gap-2 px-1">
                  <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{label}</h2>
                </div>
                <div className="space-y-3">
                  {group.map((notification) => {
                    const Icon = notificationIcon(notification.type)
                    return (
                      <article
                        key={notification.id}
                        className={cn(
                          "group relative flex gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-900/5 dark:hover:shadow-black/10",
                          notification.read
                            ? "border-slate-200 bg-white dark:border-white/5 dark:bg-white/[0.035]"
                            : "border-emerald-500/25 bg-white shadow-sm dark:border-emerald-400/20 dark:bg-[#10221e]"
                        )}
                      >
                        {!notification.read && <span className="absolute bottom-4 left-0 top-4 w-1 rounded-r-full bg-emerald-500" />}
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 gap-3 text-left"
                          onClick={() => {
                            if (!notification.read) markAsRead([notification.id])
                            if (notification.actionUrl) router.push(notification.actionUrl)
                          }}
                        >
                          <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1", notificationColor(notification.type, notification.status))}>
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className={cn("text-sm font-bold", !notification.read && "text-slate-950 dark:text-white")}>{notification.title}</span>
                              {!notification.read && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                              {notification.type === "promotion" && <span className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-violet-600 dark:text-violet-300">Offer</span>}
                              {notification.type === "system" && <span className="rounded-full bg-sky-500/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-sky-600 dark:text-sky-300">Announcement</span>}
                            </span>
                            <span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-400">{notification.message}</span>
                            {typeof notification.amount === "number" && (
                              <span className="mt-2 block text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
                                ₦{notification.amount.toLocaleString()}
                              </span>
                            )}
                            <span className="mt-2 flex items-center gap-1 text-[11px] font-medium text-slate-400">
                              {formatTime(notification.createdAt)}
                              {notification.actionUrl && <><span>·</span><span className="inline-flex items-center text-emerald-600 dark:text-emerald-400">View details <ChevronRight className="h-3 w-3" /></span></>}
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 flex-col items-center gap-1">
                          {!notification.read && (
                            <button
                              type="button"
                              onClick={() => markAsRead([notification.id])}
                              aria-label="Mark as read"
                              title="Mark as read"
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-emerald-500/10 hover:text-emerald-600"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => deleteNotification(notification.id)}
                            aria-label="Delete notification"
                            title="Delete notification"
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {hasMore && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700 transition hover:border-emerald-500 hover:text-emerald-700 disabled:opacity-60 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
          >
            {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
            {loadingMore ? "Loading..." : "Load older notifications"}
          </button>
        )}
        <p className="pt-8 text-center text-[11px] text-slate-400">Updates refresh automatically every few seconds</p>
      </div>
    </main>
  )
}
