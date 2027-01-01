import { generateRegistrationOptions } from "@simplewebauthn/server"
import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { getSession } from "@/lib/auth"
import { getSessionUserId, getWebAuthnConfig } from "@/lib/webauthn-server"

export async function POST(request: NextRequest) {
  try {
    const userId = getSessionUserId(await getSession(request))
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const user = await Database.findUserById(userId)
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 })
    if (user.status !== "active") {
      return NextResponse.json({ error: "Account is suspended or inactive" }, { status: 403 })
    }

    const { rpID } = getWebAuthnConfig(request)
    const options = await generateRegistrationOptions({
      rpName: "eGuy Platform",
      rpID,
      userID: new TextEncoder().encode(user.id),
      userName: user.email,
      userDisplayName: user.fullName,
      attestationType: "none",
      excludeCredentials: (user.biometricCredentials || []).map((credential) => ({
        id: credential.id,
        transports: credential.transports,
      })),
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "preferred",
        userVerification: "required",
      },
    })

    await Database.saveWebAuthnChallenge({
      challenge: options.challenge,
      userId: user.id,
      purpose: "registration",
    })

    return NextResponse.json({ options })
  } catch (error) {
    console.error("Biometric registration options error:", error)
    return NextResponse.json({ error: "Unable to start biometric enrollment" }, { status: 500 })
  }
}
