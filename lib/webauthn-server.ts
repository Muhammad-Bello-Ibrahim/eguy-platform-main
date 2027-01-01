import type { NextRequest } from "next/server"

export function getWebAuthnConfig(request: NextRequest) {
  const configuredOrigin = process.env.WEBAUTHN_ORIGIN || process.env.APP_URL
  const origin = configuredOrigin ? new URL(configuredOrigin).origin : request.nextUrl.origin
  const rpID = process.env.WEBAUTHN_RP_ID || new URL(origin).hostname

  return { origin, rpID }
}

export function getSessionUserId(session: unknown): string | null {
  if (!session || typeof session !== "object") return null
  const data = session as { user?: { id?: unknown }; userId?: unknown }
  const userId = data.user?.id ?? data.userId
  return typeof userId === "string" ? userId : null
}
