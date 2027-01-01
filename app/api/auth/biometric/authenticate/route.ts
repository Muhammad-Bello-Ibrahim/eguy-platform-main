import { verifyAuthenticationResponse } from "@simplewebauthn/server"
import type {
  AuthenticationResponseJSON,
  WebAuthnCredential,
} from "@simplewebauthn/server"
import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { createSession } from "@/lib/auth"
import { withRateLimit } from "@/lib/rate-limit"
import { getWebAuthnConfig } from "@/lib/webauthn-server"

export async function POST(request: NextRequest) {
  return withRateLimit(
    request,
    { action: "auth:biometric-verify", maxHits: 5, windowMs: 15 * 60 * 1000 },
    async () => {
      try {
        const body = await request.json() as {
          challenge?: unknown
          credential?: unknown
        }
        if (
          typeof body.challenge !== "string" ||
          !body.credential ||
          typeof body.credential !== "object" ||
          !("id" in body.credential) ||
          typeof body.credential.id !== "string"
        ) {
          return NextResponse.json({ error: "Invalid biometric response" }, { status: 400 })
        }

        const credentialResponse = body.credential as AuthenticationResponseJSON
        const result = await Database.findUserByCredentialId(credentialResponse.id)
        if (!result) {
          return NextResponse.json({ error: "Biometric sign-in failed" }, { status: 401 })
        }

        const { user, credential } = result
        if (user.status !== "active" || !user.biometricEnabled) {
          return NextResponse.json({ error: "Biometric sign-in is disabled for this account" }, { status: 403 })
        }

        const challenge = await Database.consumeWebAuthnChallenge(
          body.challenge,
          user.id,
          "authentication",
        )
        if (!challenge) {
          return NextResponse.json({ error: "Sign-in request expired. Please try again." }, { status: 401 })
        }

        const { origin, rpID } = getWebAuthnConfig(request)
        const storedCredential: WebAuthnCredential = {
          id: credential.id,
          publicKey: new Uint8Array(Buffer.from(credential.publicKey, "base64url")),
          counter: credential.counter,
          transports: credential.transports,
        }
        let verification
        try {
          verification = await verifyAuthenticationResponse({
            response: credentialResponse,
            expectedChallenge: body.challenge,
            expectedOrigin: origin,
            expectedRPID: rpID,
            credential: storedCredential,
            requireUserVerification: true,
          })
        } catch (error) {
          console.warn("Biometric assertion rejected:", error)
          return NextResponse.json({ error: "Biometric sign-in failed" }, { status: 401 })
        }

        if (!verification.verified) {
          return NextResponse.json({ error: "Biometric sign-in failed" }, { status: 401 })
        }

        const counterUpdated = await Database.updateBiometricCredentialCounter(
          user.id,
          credential.id,
          credential.counter,
          verification.authenticationInfo.newCounter,
        )
        if (!counterUpdated) {
          return NextResponse.json({ error: "Biometric sign-in failed. Please try again." }, { status: 401 })
        }

        await createSession({
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          walletBalance: user.walletBalance,
          referralCode: user.referralCode,
          referredBy: user.referredBy,
          kycStatus: user.kycStatus,
          status: user.status,
          role: user.role,
        })

        return NextResponse.json({
          success: true,
          user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            walletBalance: user.walletBalance,
            referralCode: user.referralCode,
            role: user.role,
          },
        })
      } catch (error) {
        console.error("Biometric authentication verification error:", error)
        return NextResponse.json({ error: "Biometric sign-in is temporarily unavailable" }, { status: 500 })
      }
    },
  )
}
