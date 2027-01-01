import { verifyRegistrationResponse } from "@simplewebauthn/server"
import type { RegistrationResponseJSON } from "@simplewebauthn/server"
import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { getSession } from "@/lib/auth"
import { getSessionUserId, getWebAuthnConfig } from "@/lib/webauthn-server"

export async function POST(request: NextRequest) {
  try {
    const userId = getSessionUserId(await getSession(request))
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const body = await request.json() as {
      challenge?: unknown
      credential?: unknown
    }
    if (
      typeof body.challenge !== "string" ||
      !body.credential ||
      typeof body.credential !== "object"
    ) {
      return NextResponse.json({ error: "Invalid registration response" }, { status: 400 })
    }

    const user = await Database.findUserById(userId)
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 })
    if (user.status !== "active") {
      return NextResponse.json({ error: "Account is suspended or inactive" }, { status: 403 })
    }

    const challenge = await Database.consumeWebAuthnChallenge(
      body.challenge,
      user.id,
      "registration",
    )
    if (!challenge) {
      return NextResponse.json({ error: "Registration request expired. Please try again." }, { status: 400 })
    }

    const { origin, rpID } = getWebAuthnConfig(request)
    let verification
    try {
      verification = await verifyRegistrationResponse({
        response: body.credential as RegistrationResponseJSON,
        expectedChallenge: body.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      })
    } catch (error) {
      console.warn("Biometric enrollment response rejected:", error)
      return NextResponse.json({ error: "Biometric enrollment could not be verified" }, { status: 400 })
    }

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json({ error: "Biometric enrollment could not be verified" }, { status: 400 })
    }

    const credential = verification.registrationInfo.credential
    await Database.saveBiometricCredential(user.id, {
      id: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: credential.transports,
      deviceType: verification.registrationInfo.credentialDeviceType,
      backedUp: verification.registrationInfo.credentialBackedUp,
      deviceName: "This device",
      createdAt: new Date(),
    })

    const updatedUser = await Database.findUserById(user.id)
    return NextResponse.json({
      success: true,
      biometricEnabled: true,
      credentialCount: updatedUser?.biometricCredentials?.length || 0,
    })
  } catch (error) {
    console.error("Biometric registration verification error:", error)
    return NextResponse.json({ error: "Unable to save biometric enrollment" }, { status: 500 })
  }
}
