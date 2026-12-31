import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { Database } from "@/lib/database"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await getSession()
    const sessionUser = session?.user as { email?: string } | undefined
    if (!sessionUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const user = await Database.findUserByEmail(sessionUser.email)
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Get query parameters for filtering
    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type") || "all"
    const requestedLimit = Number.parseInt(searchParams.get("limit") || "50", 10)
    const requestedOffset = Number.parseInt(searchParams.get("offset") || "0", 10)
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50
    const offset = Number.isFinite(requestedOffset) ? Math.max(requestedOffset, 0) : 0

    const notifications = await Database.getUserNotifications(user.id, {
      type,
      limit,
      offset,
    })

    const [total, unreadCount] = await Promise.all([
      Database.getNotificationCount(user.id, type),
      Database.getUnreadNotificationCount(user.id),
    ])

    return NextResponse.json({
      notifications,
      total,
      unread: unreadCount,
      hasMore: offset + notifications.length < total,
    })
  } catch (error) {
    console.error("Notifications fetch error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession()
    const sessionUser = session?.user as { role?: string } | undefined
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (sessionUser.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const { type, title, message, actionUrl } = body
    if (!["system", "promotion"].includes(type)) {
      return NextResponse.json({ error: "Type must be system or promotion" }, { status: 400 })
    }
    if (typeof title !== "string" || !title.trim() || title.length > 120) {
      return NextResponse.json({ error: "Title is required and must be 120 characters or fewer" }, { status: 400 })
    }
    if (typeof message !== "string" || !message.trim() || message.length > 2000) {
      return NextResponse.json({ error: "Message is required and must be 2000 characters or fewer" }, { status: 400 })
    }
    if (actionUrl !== undefined && (typeof actionUrl !== "string" || !actionUrl.startsWith("/") || actionUrl.startsWith("//"))) {
      return NextResponse.json({ error: "Action URL must be a relative path" }, { status: 400 })
    }

    const recipients = await Database.createBroadcastNotification({
      type,
      title: title.trim(),
      message: message.trim(),
      actionUrl,
    })
    return NextResponse.json({ message: "Notification broadcast successfully", recipients }, { status: 201 })
  } catch (error) {
    console.error("Notification broadcast error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getSession()
    const sessionUser = session?.user as { email?: string } | undefined
    if (!sessionUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { notificationIds, markAllAsRead } = body
    const user = await Database.findUserByEmail(sessionUser.email)
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    if (markAllAsRead === true) {
      const updatedCount = await Database.markAllNotificationsAsRead(user.id)
      return NextResponse.json({ message: "All notifications marked as read", updatedCount })
    }

    if (!notificationIds || !Array.isArray(notificationIds) || notificationIds.some((id: unknown) => typeof id !== "string")) {
      return NextResponse.json({ error: "Notification IDs required" }, { status: 400 })
    }

    // Mark notifications as read in database
    const updatedCount = await Database.markNotificationsAsRead(user.id, notificationIds)

    return NextResponse.json({
      message: `${notificationIds.length} notifications updated successfully`,
      updatedCount
    })
  } catch (error) {
    console.error("Notifications update error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getSession()
    const sessionUser = session?.user as { email?: string } | undefined
    if (!sessionUser?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const notificationId = searchParams.get("id")

    if (!notificationId) {
      return NextResponse.json({ error: "Notification ID required" }, { status: 400 })
    }

    const user = await Database.findUserByEmail(sessionUser.email)
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Delete notification from database
    await Database.deleteNotification(user.id, notificationId)

    return NextResponse.json({
      message: "Notification deleted successfully"
    })
  } catch (error) {
    console.error("Notification deletion error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
