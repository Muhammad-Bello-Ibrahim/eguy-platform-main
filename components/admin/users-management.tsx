"use client"

import React, { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Search, MoreHorizontal, UserCheck, UserX, Eye, Edit, CheckCircle, XCircle,
  Filter, Download, RefreshCw, History, Users, TrendingUp, Shield, Key,
  UserCog, Ban, AlertTriangle, ChevronDown, Calendar, Wallet, Mail, ArrowUpRight,
  Smartphone, Lock, Activity
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useDebounce } from "@/hooks/use-debounce"

interface User {
  id: string
  fullName: string
  email: string
  phone: string
  walletBalance: number
  status: "active" | "suspended" | "inactive"
  kycStatus: "pending" | "verified" | "rejected"
  referralCode: string
  totalReferrals: number
  totalEarnings: number
  createdAt: string
  lastActive: string
  referralLevel?: number
  elevateXLevel?: number
  totalDeposits?: number
  totalWithdrawals?: number
  utilityPurchases?: number
}

interface Transaction {
  id: string
  type: string
  amount: number
  status: string
  description: string
  createdAt: string
}

interface Referral {
  id: string
  referredUserName: string
  referredUserEmail: string
  status: string
  bonusAmount: number
  level: number
  createdAt: string
}

export function UsersManagement({ searchTerm }: { searchTerm?: string }) {
  const [users, setUsers] = useState<User[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isClient, setIsClient] = useState(false)
  const [selectedUser, setSelectedUser] = useState<User | null>(null)
  const [userTransactions, setUserTransactions] = useState<Transaction[]>([])
  const [userReferrals, setUserReferrals] = useState<Referral[]>([])

  // Dialog states
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [isKycDialogOpen, setIsKycDialogOpen] = useState(false)
  const [isSuspendDialogOpen, setIsSuspendDialogOpen] = useState(false)
  const [isActivateDialogOpen, setIsActivateDialogOpen] = useState(false)
  const [isPasswordResetDialogOpen, setIsPasswordResetDialogOpen] = useState(false)
  const [isImpersonateDialogOpen, setIsImpersonateDialogOpen] = useState(false)
  const [isReferrerDialogOpen, setIsReferrerDialogOpen] = useState(false)

  // Action-specific states
  const [selectedKycStatus, setSelectedKycStatus] = useState<string>("")
  const [newReferrerCode, setNewReferrerCode] = useState("")
  const [suspendReason, setSuspendReason] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [actionLoading, setActionLoading] = useState(false)

  // Filters
  const [filterStatus, setFilterStatus] = useState<string>("all")
  const [filterKyc, setFilterKyc] = useState<string>("all")
  const [localSearchTerm, setLocalSearchTerm] = useState("")
  const debouncedSearch = useDebounce(localSearchTerm, 500)
  const [activeTab, setActiveTab] = useState("overview")
  const { toast } = useToast()
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
  })

  React.useEffect(() => {
    setIsClient(true)
  }, [])

  const adminUser = typeof window !== "undefined" ? JSON.parse(window.sessionStorage.getItem("user") || "null") : null

  useEffect(() => {
    if (isClient) {
      fetchUsers()
    }
  }, [isClient])

  const fetchUsers = async () => {
    setIsLoading(true)
    try {
      const response = await fetch("/api/admin/users")
      if (response.ok) {
        const data = await response.json()
        setUsers(data.users)
      } else {
        console.error("Failed to fetch users:", response.statusText)
        setUsers([])
      }
    } catch (error) {
      console.error("Failed to fetch users:", error)
      setUsers([])
    } finally {
      setIsLoading(false)
    }
  }

  const fetchUserDetails = async (userId: string) => {
    try {
      const response = await fetch(`/api/admin/users/${userId}/details`)
      if (response.ok) {
        const data = await response.json()
        setUserTransactions(data.transactions || [])
        setUserReferrals(data.referrals || [])
      }
    } catch (error) {
      console.error("Failed to fetch user details:", error)
    }
  }

  // ─── Action openers ───────────────────────────────────────────────────────
  const handleViewProfile = (user: User) => {
    setSelectedUser(user)
    fetchUserDetails(user.id)
    setIsViewDialogOpen(true)
    setActiveTab("overview")
  }

  const handleEditUser = (user: User) => {
    setSelectedUser(user)
    setFormData({ fullName: user.fullName || "", email: user.email || "", phone: user.phone || "" })
    setIsEditDialogOpen(true)
  }

  const handleVerifyKyc = (user: User) => {
    setSelectedUser(user)
    setSelectedKycStatus(user.kycStatus)
    setIsKycDialogOpen(true)
  }

  const handleSuspendUser = (user: User) => {
    setSelectedUser(user)
    setSuspendReason("")
    setIsSuspendDialogOpen(true)
  }

  const handleActivateUser = (user: User) => {
    setSelectedUser(user)
    setIsActivateDialogOpen(true)
  }

  const handleResetPassword = (user: User) => {
    setSelectedUser(user)
    setNewPassword("")
    setConfirmPassword("")
    setIsPasswordResetDialogOpen(true)
  }

  const handleImpersonateUser = (user: User) => {
    setSelectedUser(user)
    setIsImpersonateDialogOpen(true)
  }

  const handleChangeReferrer = (user: User) => {
    setSelectedUser(user)
    setNewReferrerCode("")
    setIsReferrerDialogOpen(true)
  }

  // ─── API helpers ──────────────────────────────────────────────────────────
  const closeAllDialogs = () => {
    setIsEditDialogOpen(false)
    setIsKycDialogOpen(false)
    setIsSuspendDialogOpen(false)
    setIsActivateDialogOpen(false)
    setIsPasswordResetDialogOpen(false)
    setIsReferrerDialogOpen(false)
    setIsImpersonateDialogOpen(false)
  }

  // Edit user details
  const saveUserUpdates = async () => {
    if (!selectedUser) return
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to update user")
      }
      toast({ title: "Success", description: "User details updated successfully." })
      fetchUsers()
      setIsEditDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to update user", variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Update KYC via dedicated route
  const saveKycUpdate = async () => {
    if (!selectedUser || !selectedKycStatus) return
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}/kyc`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kycStatus: selectedKycStatus }),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to update KYC")
      }
      toast({ title: "KYC Updated", description: `KYC status set to ${selectedKycStatus}.` })
      fetchUsers()
      setIsKycDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Suspend via dedicated status route
  const confirmSuspend = async () => {
    if (!selectedUser) return
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "suspended", reason: suspendReason }),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to suspend user")
      }
      toast({ title: "User Suspended", description: `${selectedUser.fullName} has been suspended.` })
      fetchUsers()
      setIsSuspendDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Activate via dedicated status route
  const confirmActivate = async () => {
    if (!selectedUser) return
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}/status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "active" }),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to activate user")
      }
      toast({ title: "User Activated", description: `${selectedUser.fullName} is now active.` })
      fetchUsers()
      setIsActivateDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Reset password via dedicated route
  const confirmResetPassword = async () => {
    if (!selectedUser) return
    if (!newPassword || newPassword.length < 6) {
      toast({ title: "Validation Error", description: "Password must be at least 6 characters.", variant: "destructive" })
      return
    }
    if (newPassword !== confirmPassword) {
      toast({ title: "Validation Error", description: "Passwords do not match.", variant: "destructive" })
      return
    }
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}/reset-password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to reset password")
      }
      toast({ title: "Password Reset", description: `Password for ${selectedUser.fullName} has been updated.` })
      setIsPasswordResetDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Impersonate user via dedicated route
  const confirmImpersonate = async () => {
    if (!selectedUser) return
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}/impersonate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to impersonate user")
      }
      toast({ title: "Impersonation Active", description: `You are now viewing as ${selectedUser.fullName}. Redirecting to dashboard...` })
      setIsImpersonateDialogOpen(false)
      // Update sessionStorage and redirect
      const userData = {
        id: selectedUser.id,
        fullName: selectedUser.fullName,
        email: selectedUser.email,
        role: "user",
      }
      sessionStorage.setItem("user", JSON.stringify(userData))
      setTimeout(() => { window.location.href = "/dashboard" }, 1500)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // Change referrer via generic PUT route
  const confirmChangeReferrer = async () => {
    if (!selectedUser) return
    if (!newReferrerCode.trim()) {
      toast({ title: "Validation Error", description: "Please enter a referrer code.", variant: "destructive" })
      return
    }
    setActionLoading(true)
    try {
      const response = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referredBy: newReferrerCode.trim() }),
      })
      if (!response.ok) {
        const err = await response.json()
        throw new Error(err.error || "Failed to update referrer")
      }
      toast({ title: "Referrer Updated", description: `Referrer code set to ${newReferrerCode}.` })
      fetchUsers()
      setIsReferrerDialogOpen(false)
    } catch (error: any) {
      toast({ title: "Error", description: error.message, variant: "destructive" })
    } finally {
      setActionLoading(false)
    }
  }

  // ─── Filtering ────────────────────────────────────────────────────────────
  const filteredUsers = users.filter((user) => {
    const searchTarget = debouncedSearch || searchTerm || ""
    const matchesSearch =
      (user.fullName || "").toLowerCase().includes(searchTarget.toLowerCase()) ||
      (user.email || "").toLowerCase().includes(searchTarget.toLowerCase()) ||
      (user.phone || "").includes(searchTarget) ||
      (user.referralCode || "").toLowerCase().includes(searchTarget.toLowerCase())
    const matchesStatus = filterStatus === "all" || user.status === filterStatus
    const matchesKyc = filterKyc === "all" || user.kycStatus === filterKyc
    return matchesSearch && matchesStatus && matchesKyc
  })

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(amount)

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-NG", { year: "numeric", month: "short", day: "numeric" })

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <Badge variant="outline" className="text-emerald-400 bg-emerald-500/10 border-emerald-500/20 flex items-center gap-1 font-semibold"><CheckCircle className="w-3 h-3" />Active</Badge>
      case "suspended":
        return <Badge variant="outline" className="text-red-400 bg-red-500/10 border-red-500/20 flex items-center gap-1 font-semibold"><XCircle className="w-3 h-3" />Suspended</Badge>
      case "inactive":
        return <Badge variant="outline" className="text-slate-400 bg-slate-500/10 border-slate-500/20 font-semibold">Inactive</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getKycBadge = (status: string) => {
    switch (status) {
      case "verified":
        return <Badge variant="outline" className="text-emerald-400 bg-emerald-500/10 border-emerald-500/20 flex items-center gap-1 font-semibold"><Shield className="w-3 h-3" />Verified</Badge>
      case "pending":
        return <Badge variant="outline" className="text-amber-400 bg-amber-500/10 border-amber-500/20 flex items-center gap-1 font-semibold"><AlertTriangle className="w-3 h-3" />Pending</Badge>
      case "rejected":
        return <Badge variant="outline" className="text-red-400 bg-red-500/10 border-red-500/20 flex items-center gap-1 font-semibold"><XCircle className="w-3 h-3" />Rejected</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getInitials = (name: string) =>
    (name || "User").split(" ").map((n) => n[0]).join("").toUpperCase().substring(0, 2)

  // ─── Loading / auth guards ────────────────────────────────────────────────
  if (!isClient) return null

  if (!adminUser || adminUser.role !== "admin") {
    return <div className="p-4 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 rounded-lg border border-red-100 dark:border-red-500/20">Access denied: Admins only.</div>
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Users</h1>
            <p className="text-slate-500 dark:text-slate-400">Manage your user base</p>
          </div>
        </div>
        <Card className="border border-slate-200 dark:border-slate-800/30 bg-white dark:bg-card-dark shadow-sm dark:shadow-none">
          <CardContent className="p-6">
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4 animate-pulse">
                  <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-3/4" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Main render ──────────────────────────────────────────────────────────
  return (
    <div className="space-y-6 animate-fade-in-up text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">User Management</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">View, edit, and manage all platform users.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="border border-slate-200 dark:border-slate-800/50 bg-white dark:bg-card-dark hover:bg-slate-50 dark:hover:bg-neutral-dark text-slate-800 dark:text-slate-200 rounded-xl">
            <Download className="w-4 h-4 mr-2" />Export CSV
          </Button>
          <Button variant="ghost" size="icon" onClick={fetchUsers} className="text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-primary hover:bg-slate-100 dark:hover:bg-white/5">
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Filter toolbar */}
      <Card className="border border-slate-200 dark:border-slate-800/30 bg-white dark:bg-card-dark shadow-sm dark:shadow-none">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 dark:text-slate-500 h-4 w-4" />
              <Input
                placeholder="Search users by name, email, phone or code..."
                value={localSearchTerm}
                onChange={(e) => setLocalSearchTerm(e.target.value)}
                className="pl-10 bg-slate-50 dark:bg-background-dark border-slate-200 dark:border-white/10 focus:bg-white dark:focus:bg-slate-800 focus:border-primary transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <div className="flex flex-wrap gap-2 w-full md:w-auto">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[140px] bg-slate-50 dark:bg-background-dark border-slate-200 dark:border-slate-800/50">
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <SelectValue placeholder="Status" />
                  </div>
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50">
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterKyc} onValueChange={setFilterKyc}>
                <SelectTrigger className="w-[140px] bg-slate-50 dark:bg-background-dark border-slate-200 dark:border-slate-800/50">
                  <div className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    <SelectValue placeholder="KYC" />
                  </div>
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50">
                  <SelectItem value="all">All KYC</SelectItem>
                  <SelectItem value="verified">Verified</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Users table */}
      <Card className="border border-slate-200 dark:border-slate-800/30 bg-white dark:bg-card-dark shadow-sm dark:shadow-none">
        <CardHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/50 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-800 dark:text-white">All Users</CardTitle>
            <CardDescription className="text-slate-500 dark:text-slate-400">Total {filteredUsers.length} users found</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {/* Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/50 dark:bg-neutral-dark/30 border-b border-slate-200 dark:border-slate-800/50">
                <TableRow className="border-b border-slate-200 dark:border-slate-800/50 hover:bg-transparent">
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300 pl-6">User</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Contact</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Balance</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Status</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">KYC</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Referrals / Earnings</TableHead>
                  <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Joined</TableHead>
                  <TableHead className="text-right pr-6 font-semibold text-slate-600 dark:text-slate-300">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-64 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center">
                        <div className="p-4 bg-slate-50 dark:bg-neutral-dark/40 rounded-full mb-3">
                          <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                        </div>
                        <p className="text-slate-500 dark:text-slate-400">No users found matching your filters.</p>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredUsers.map((user) => (
                  <TableRow key={user.id} className="border-b border-slate-200 dark:border-slate-800/30 hover:bg-slate-50 dark:hover:bg-neutral-dark/40 transition-colors group text-slate-700 dark:text-slate-300">
                    <TableCell className="pl-6 py-4">
                      <div className="flex items-center space-x-3">
                        <Avatar className="h-9 w-9 border border-slate-200 dark:border-slate-800/50 shadow-sm">
                          <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">{getInitials(user.fullName)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">{user.fullName}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-sm inline-block mt-0.5">{user.referralCode}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <div className="text-sm text-slate-700 dark:text-slate-300">{user.email}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{user.phone}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900 dark:text-white">{formatCurrency(user.walletBalance)}</div>
                    </TableCell>
                    <TableCell>{getStatusBadge(user.status)}</TableCell>
                    <TableCell>{getKycBadge(user.kycStatus)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">{user.totalReferrals} Refs</div>
                        <div className="text-xs text-emerald-400 font-medium">+ {formatCurrency(user.totalEarnings)}</div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm text-slate-600 dark:text-slate-400">{formatDate(user.createdAt)}</div>
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-primary transition-colors hover:bg-slate-100 dark:hover:bg-white/5">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/50 shadow-2xl">
                          <DropdownMenuLabel className="text-slate-900 dark:text-white font-bold">Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator className="bg-slate-100 dark:bg-slate-800/50" />
                          <DropdownMenuItem onClick={() => handleViewProfile(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <Eye className="h-4 w-4 mr-2 text-slate-500" /> View Profile
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleEditUser(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <Edit className="h-4 w-4 mr-2 text-slate-500" /> Edit Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleVerifyKyc(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <Shield className="h-4 w-4 mr-2 text-primary" /> Update KYC
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleChangeReferrer(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <UserCog className="h-4 w-4 mr-2 text-slate-500" /> Change Referrer
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleResetPassword(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <Key className="h-4 w-4 mr-2 text-amber-500" /> Reset Password
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleImpersonateUser(user)} className="cursor-pointer hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300">
                            <UserCheck className="h-4 w-4 mr-2 text-purple-500" /> Impersonate
                          </DropdownMenuItem>
                          <DropdownMenuSeparator className="bg-slate-100 dark:bg-slate-800/50" />
                          {user.status === "suspended" ? (
                            <DropdownMenuItem onClick={() => handleActivateUser(user)} className="cursor-pointer text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 focus:text-emerald-600">
                              <CheckCircle className="h-4 w-4 mr-2" /> Activate Account
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onClick={() => handleSuspendUser(user)} className="cursor-pointer text-red-500 dark:text-red-400 hover:bg-red-500/10 focus:text-red-500">
                              <Ban className="h-4 w-4 mr-2" /> Suspend Account
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile stacked cards */}
          <div className="block md:hidden bg-slate-50/50 dark:bg-neutral-dark/10 p-4 space-y-4">
            {filteredUsers.map((user) => (
              <div key={user.id} className="bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/30 rounded-xl p-4 shadow-sm dark:shadow-none">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center space-x-3">
                    <Avatar className="h-10 w-10 border border-slate-200 dark:border-slate-800/50">
                      <AvatarFallback className="bg-primary/10 text-primary">{getInitials(user.fullName)}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{user.fullName}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
                    </div>
                  </div>
                  {getStatusBadge(user.status)}
                </div>
                <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-200 dark:border-slate-800/30 mb-4">
                  <div>
                    <span className="text-xs text-slate-400 dark:text-slate-500 block mb-1">Balance</span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{formatCurrency(user.walletBalance)}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 dark:text-slate-500 block mb-1">KYC Status</span>
                    {getKycBadge(user.kycStatus)}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400 dark:text-slate-500">Joined {formatDate(user.createdAt)}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 text-slate-500 dark:text-slate-400 hover:text-primary">
                        Actions <ChevronDown className="ml-1 h-3 w-3" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/50 shadow-2xl">
                      <DropdownMenuItem onClick={() => handleViewProfile(user)}>View Profile</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleEditUser(user)}>Edit Details</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleVerifyKyc(user)}>Update KYC</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleResetPassword(user)}>Reset Password</DropdownMenuItem>
                      {user.status === "suspended" ? (
                        <DropdownMenuItem onClick={() => handleActivateUser(user)} className="text-emerald-500">Activate</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => handleSuspendUser(user)} className="text-red-500">Suspend</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ══════════════════════════════════════════════════════
          DIALOGS
      ═════════════════════════════════════════════════════════ */}

      {/* VIEW PROFILE */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] p-0 gap-0 overflow-hidden flex flex-col bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          {/* Profile header */}
          <div className="p-6 pb-4 border-b border-slate-200 dark:border-slate-800/50 bg-slate-50/50 dark:bg-neutral-dark/30">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 border-2 border-white dark:border-slate-800 shadow-sm">
                <AvatarFallback className="text-xl bg-primary/10 text-primary">
                  {selectedUser && getInitials(selectedUser.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{selectedUser?.fullName}</h2>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-slate-500 dark:text-slate-400 text-sm">{selectedUser?.email}</span>
                  <span className="h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-700" />
                  <span className="text-xs font-mono bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 rounded">{selectedUser?.referralCode}</span>
                </div>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                {selectedUser && getStatusBadge(selectedUser.status)}
                {selectedUser && getKycBadge(selectedUser.kycStatus)}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {selectedUser && (
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <div className="px-6 pt-4 border-b border-slate-200 dark:border-slate-800/50 sticky top-0 bg-white dark:bg-card-dark z-10">
                  <TabsList className="grid w-full grid-cols-4 bg-slate-100 dark:bg-background-dark p-1 rounded-xl">
                    <TabsTrigger value="overview" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary">Overview</TabsTrigger>
                    <TabsTrigger value="transactions" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary">Transactions</TabsTrigger>
                    <TabsTrigger value="referrals" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary">Referrals</TabsTrigger>
                    <TabsTrigger value="system" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary">System</TabsTrigger>
                  </TabsList>
                </div>

                <div className="p-6">
                  {/* Overview Tab */}
                  <TabsContent value="overview" className="space-y-5 mt-0">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <Card className="bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20">
                        <CardContent className="p-4">
                          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mb-1 flex items-center gap-1"><Wallet className="w-3 h-3" /> Balance</div>
                          <div className="text-xl font-bold text-slate-800 dark:text-white">{formatCurrency(selectedUser.walletBalance)}</div>
                        </CardContent>
                      </Card>
                      <Card className="bg-primary/5 dark:bg-primary/10 border border-primary/20">
                        <CardContent className="p-4">
                          <div className="text-xs font-medium text-primary mb-1 flex items-center gap-1"><Users className="w-3 h-3" /> Referrals</div>
                          <div className="text-xl font-bold text-slate-800 dark:text-white">{selectedUser.totalReferrals}</div>
                        </CardContent>
                      </Card>
                      <Card className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20">
                        <CardContent className="p-4">
                          <div className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-1 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> Earnings</div>
                          <div className="text-xl font-bold text-slate-800 dark:text-white">{formatCurrency(selectedUser.totalEarnings)}</div>
                        </CardContent>
                      </Card>
                      <Card className="bg-slate-50 dark:bg-background-dark border border-slate-200 dark:border-slate-800/30">
                        <CardContent className="p-4">
                          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Joined</div>
                          <div className="text-sm font-bold text-slate-800 dark:text-white">{formatDate(selectedUser.createdAt)}</div>
                        </CardContent>
                      </Card>
                    </div>

                    <Card className="bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-bold text-slate-900 dark:text-white">Personal Details</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                        {[
                          { label: "Full Name", value: selectedUser.fullName },
                          { label: "Email Address", value: selectedUser.email },
                          { label: "Phone Number", value: selectedUser.phone },
                          { label: "Referral Code", value: selectedUser.referralCode },
                          { label: "Last Active", value: selectedUser.lastActive ? new Date(selectedUser.lastActive).toLocaleString() : "Never" },
                          { label: "Account Status", value: selectedUser.status },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex flex-col gap-1 pb-3 border-b border-slate-100 dark:border-slate-800/30">
                            <span className="text-xs text-slate-400 dark:text-slate-500">{label}</span>
                            <span className="text-sm font-medium text-slate-800 dark:text-slate-200 capitalize">{value}</span>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  </TabsContent>

                  {/* Transactions Tab */}
                  <TabsContent value="transactions" className="mt-0">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800/50 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-slate-50 dark:bg-neutral-dark/30 border-b border-slate-200 dark:border-slate-800/50">
                          <TableRow>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Type</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Amount</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Status</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Description</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Date</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {userTransactions.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center py-10 text-slate-500 dark:text-slate-400">
                                <Activity className="h-8 w-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                                No transactions found
                              </TableCell>
                            </TableRow>
                          ) : userTransactions.map(tx => (
                            <TableRow key={tx.id} className="border-b border-slate-100 dark:border-slate-800/30 hover:bg-slate-50 dark:hover:bg-neutral-dark/30">
                              <TableCell className="capitalize text-slate-700 dark:text-slate-300">{tx.type}</TableCell>
                              <TableCell className={tx.type === "deposit" ? "text-emerald-500 font-semibold" : "text-slate-900 dark:text-white font-semibold"}>
                                {tx.type === "deposit" ? "+" : "-"}{formatCurrency(tx.amount)}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={
                                  tx.status === "success" || tx.status === "completed"
                                    ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                                    : tx.status === "failed"
                                    ? "text-red-400 bg-red-500/10 border-red-500/20"
                                    : "text-amber-400 bg-amber-500/10 border-amber-500/20"
                                }>{tx.status}</Badge>
                              </TableCell>
                              <TableCell className="text-xs text-slate-500 dark:text-slate-400 max-w-[200px] truncate">{tx.description || "—"}</TableCell>
                              <TableCell className="text-xs text-slate-500 dark:text-slate-400">{new Date(tx.createdAt).toLocaleDateString()}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* Referrals Tab */}
                  <TabsContent value="referrals" className="mt-0">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800/50 overflow-hidden">
                      <Table>
                        <TableHeader className="bg-slate-50 dark:bg-neutral-dark/30 border-b border-slate-200 dark:border-slate-800/50">
                          <TableRow>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Referred User</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Level</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Bonus Earned</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Status</TableHead>
                            <TableHead className="font-semibold text-slate-600 dark:text-slate-300">Date</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {userReferrals.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="text-center py-10 text-slate-500 dark:text-slate-400">
                                <Users className="h-8 w-8 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                                No referrals found
                              </TableCell>
                            </TableRow>
                          ) : userReferrals.map(ref => (
                            <TableRow key={ref.id} className="border-b border-slate-100 dark:border-slate-800/30 hover:bg-slate-50 dark:hover:bg-neutral-dark/30">
                              <TableCell>
                                <div className="font-medium text-slate-900 dark:text-white text-sm">{ref.referredUserName}</div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">{ref.referredUserEmail}</div>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className="text-primary bg-primary/10 border-primary/20">L{ref.level}</Badge>
                              </TableCell>
                              <TableCell className="text-emerald-500 font-semibold">{formatCurrency(ref.bonusAmount)}</TableCell>
                              <TableCell>
                                <Badge variant="outline" className={
                                  ref.status === "active" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"
                                  : "text-slate-400 bg-slate-500/10 border-slate-500/20"
                                }>{ref.status}</Badge>
                              </TableCell>
                              <TableCell className="text-xs text-slate-500 dark:text-slate-400">{formatDate(ref.createdAt)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* System Tab */}
                  <TabsContent value="system" className="mt-0 space-y-4">
                    <Card className="bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-bold text-slate-900 dark:text-white">Account Statistics</CardTitle>
                      </CardHeader>
                      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                        {[
                          { label: "Total Deposits", value: formatCurrency(selectedUser.totalDeposits || 0) },
                          { label: "Total Withdrawals", value: formatCurrency(selectedUser.totalWithdrawals || 0) },
                          { label: "Utility Purchases", value: `${selectedUser.utilityPurchases || 0} txns` },
                          { label: "Referral Level", value: `Level ${selectedUser.referralLevel || 1}` },
                          { label: "ElevateX Level", value: `Level ${selectedUser.elevateXLevel || 1}` },
                          { label: "User ID", value: selectedUser.id },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex flex-col gap-1 pb-3 border-b border-slate-100 dark:border-slate-800/30">
                            <span className="text-xs text-slate-400 dark:text-slate-500">{label}</span>
                            <span className="text-sm font-medium text-slate-800 dark:text-slate-200 break-all">{value}</span>
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    {/* Quick actions inside the view dialog */}
                    <div className="grid grid-cols-2 gap-3">
                      <Button
                        onClick={() => { setIsViewDialogOpen(false); handleResetPassword(selectedUser) }}
                        variant="outline"
                        className="border-amber-500/30 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                      >
                        <Key className="h-4 w-4 mr-2" /> Reset Password
                      </Button>
                      {selectedUser.status === "suspended" ? (
                        <Button
                          onClick={() => { setIsViewDialogOpen(false); handleActivateUser(selectedUser) }}
                          variant="outline"
                          className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <CheckCircle className="h-4 w-4 mr-2" /> Activate Account
                        </Button>
                      ) : (
                        <Button
                          onClick={() => { setIsViewDialogOpen(false); handleSuspendUser(selectedUser) }}
                          variant="outline"
                          className="border-red-500/30 text-red-500 dark:text-red-400 hover:bg-red-500/10"
                        >
                          <Ban className="h-4 w-4 mr-2" /> Suspend Account
                        </Button>
                      )}
                    </div>
                  </TabsContent>
                </div>
              </Tabs>
            )}
          </div>

          <DialogFooter className="p-4 border-t border-slate-200 dark:border-slate-800/50 bg-slate-50/50 dark:bg-neutral-dark/30 flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsViewDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 text-slate-800 dark:text-slate-200">Close</Button>
            <Button onClick={() => { setIsViewDialogOpen(false); handleEditUser(selectedUser!) }} className="bg-primary hover:bg-primary/90 text-background-dark font-extrabold shadow-lg shadow-primary/20 rounded-xl">
              Edit User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* EDIT USER */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <Edit className="h-5 w-5 text-primary" /> Edit User Details
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">Update {selectedUser?.fullName}'s account information.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {[
              { label: "Full Name", key: "fullName", placeholder: "John Doe" },
              { label: "Email Address", key: "email", placeholder: "john@example.com" },
              { label: "Phone Number", key: "phone", placeholder: "+234..." },
            ].map(({ label, key, placeholder }) => (
              <div key={key} className="space-y-2">
                <Label className="text-slate-700 dark:text-slate-300 font-semibold">{label}</Label>
                <Input
                  value={(formData as any)[key]}
                  onChange={(e) => setFormData({ ...formData, [key]: e.target.value })}
                  placeholder={placeholder}
                  className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={saveUserUpdates} disabled={actionLoading} className="bg-primary hover:bg-primary/90 text-background-dark font-extrabold shadow-lg shadow-primary/20 rounded-xl">
              {actionLoading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* KYC VERIFICATION */}
      <Dialog open={isKycDialogOpen} onOpenChange={setIsKycDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" /> Update KYC Status
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              Set the KYC verification status for <strong>{selectedUser?.fullName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <Label className="text-slate-700 dark:text-slate-300 font-semibold">KYC Status</Label>
            <Select value={selectedKycStatus} onValueChange={setSelectedKycStatus}>
              <SelectTrigger className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white">
                <SelectValue placeholder="Select Status" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-card-dark border border-slate-200 dark:border-slate-800/50">
                <SelectItem value="verified">✅ Verified</SelectItem>
                <SelectItem value="pending">⏳ Pending</SelectItem>
                <SelectItem value="rejected">❌ Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsKycDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={saveKycUpdate} disabled={actionLoading} className="bg-primary hover:bg-primary/90 text-background-dark font-extrabold shadow-lg shadow-primary/20 rounded-xl">
              {actionLoading ? "Updating..." : "Update KYC"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* SUSPEND USER */}
      <Dialog open={isSuspendDialogOpen} onOpenChange={setIsSuspendDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <Ban className="h-5 w-5 text-red-500" /> Suspend Account
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              <strong>{selectedUser?.fullName}</strong> will be unable to log in or perform any actions.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label className="text-slate-700 dark:text-slate-300 font-semibold mb-2 block">Reason for Suspension (optional)</Label>
            <Textarea
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder="Violation of terms of service..."
              className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white focus-visible:ring-red-500"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSuspendDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={confirmSuspend} disabled={actionLoading} className="bg-red-500 hover:bg-red-600 text-white font-extrabold shadow-lg shadow-red-500/20 rounded-xl">
              {actionLoading ? "Suspending..." : "Suspend Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ACTIVATE USER */}
      <Dialog open={isActivateDialogOpen} onOpenChange={setIsActivateDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-emerald-500" /> Activate Account
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              Restore full access for <strong>{selectedUser?.fullName}</strong>. They will be able to log in and use the platform again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-4">
            <Button variant="outline" onClick={() => setIsActivateDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={confirmActivate} disabled={actionLoading} className="bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold shadow-lg shadow-emerald-500/20 rounded-xl">
              {actionLoading ? "Activating..." : "Activate Account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* RESET PASSWORD */}
      <Dialog open={isPasswordResetDialogOpen} onOpenChange={setIsPasswordResetDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <Key className="h-5 w-5 text-amber-500" /> Reset Password
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              Set a new password for <strong>{selectedUser?.fullName}</strong>. They should be advised to change it after logging in.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label className="text-slate-700 dark:text-slate-300 font-semibold">New Password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-slate-700 dark:text-slate-300 font-semibold">Confirm Password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password"
                className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white"
              />
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-xs text-red-400 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Passwords do not match</p>
              )}
              {confirmPassword && newPassword === confirmPassword && confirmPassword.length >= 6 && (
                <p className="text-xs text-emerald-400 flex items-center gap-1"><CheckCircle className="h-3 w-3" /> Passwords match</p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPasswordResetDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={confirmResetPassword} disabled={actionLoading || newPassword !== confirmPassword || newPassword.length < 6} className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold shadow-lg shadow-amber-500/20 rounded-xl">
              {actionLoading ? "Resetting..." : "Reset Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* IMPERSONATE */}
      <Dialog open={isImpersonateDialogOpen} onOpenChange={setIsImpersonateDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-purple-500" /> Impersonate User
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              You will be logged in as <strong>{selectedUser?.fullName}</strong> ({selectedUser?.email}) and redirected to their dashboard. Your admin session will be replaced.
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 px-4 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-400 text-sm flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <span>To return to the admin panel, you'll need to log out and sign back in with your admin credentials.</span>
          </div>
          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={() => setIsImpersonateDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={confirmImpersonate} disabled={actionLoading} className="bg-purple-600 hover:bg-purple-700 text-white font-extrabold shadow-lg shadow-purple-500/20 rounded-xl">
              {actionLoading ? "Switching..." : "Confirm Impersonate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CHANGE REFERRER */}
      <Dialog open={isReferrerDialogOpen} onOpenChange={setIsReferrerDialogOpen}>
        <DialogContent className="bg-white dark:bg-card-dark border-slate-200 dark:border-slate-800/50 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white font-bold flex items-center gap-2">
              <UserCog className="h-5 w-5 text-slate-500" /> Change Referrer
            </DialogTitle>
            <DialogDescription className="text-slate-500 dark:text-slate-400">
              Update the referrer code for <strong>{selectedUser?.fullName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <Label className="text-slate-700 dark:text-slate-300 font-semibold">New Referrer Code</Label>
            <Input
              value={newReferrerCode}
              onChange={(e) => setNewReferrerCode(e.target.value)}
              placeholder="e.g. REF12345"
              className="border-slate-200 dark:border-slate-800/50 bg-slate-50 dark:bg-background-dark text-slate-900 dark:text-white font-mono"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">Enter the referral code of the user who should be credited for this referral.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsReferrerDialogOpen(false)} className="border-slate-200 dark:border-slate-800/50 rounded-xl">Cancel</Button>
            <Button onClick={confirmChangeReferrer} disabled={actionLoading} className="bg-primary hover:bg-primary/90 text-background-dark font-extrabold shadow-lg shadow-primary/20 rounded-xl">
              {actionLoading ? "Updating..." : "Update Referrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
