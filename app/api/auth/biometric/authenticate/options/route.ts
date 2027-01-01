import { generateAuthenticationOptions } from "@simplewebauthn/server"
import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { withRateLimit } from "@/lib/rate-limit"
import { getWebAuthnConfig } from "@/lib/webauthn-server"

export async function POST(request: NextRequest) {
  return withRateLimit(
    request,
    { action: "auth:biometric-options", maxHits: 10, windowMs: 15 * 60 * 1000 },
    async () => {
      try {
        const body = await request.json() as { emailOrPhone?: unknown }
        if (typeof body.emailOrPhone !== "string" || !body.emailOrPhone.trim()) {
          return NextResponse.json({ error: "Enter your email or phone number" }, { status: 400 })
        }

        const identifier = body.emailOrPhone.trim()
        let user = await Database.findUserByEmail(identifier.toLowerCase())
        if (!user) user = await Database.findUserByPhone(identifier)
        if (!user && /^0?\d{10}$/.test(identifier)) {
          const nigerianPhone = identifier.startsWith("0")
            ? `+234${identifier.slice(1)}`
            : `+234${identifier}`
          user = await Database.findUserByPhone(nigerianPhone)
        }

        if (
          !user ||
          user.status !== "active" ||
          !user.biometricEnabled ||
          !user.biometricCredentials?.length
        ) {
          return NextResponse.json(
            { error: "Biometric sign-in is unavailable. Use your password or enroll a device in Settings." },
            { status: 400 },
          )
        }

        const { rpID } = getWebAuthnConfig(request)
        const options = await generateAuthenticationOptions({
          rpID,
          allowCredentials: user.biometricCredentials.map((credential) => ({
            id: credential.id,
            transports: credential.transports,
          })),
          userVerification: "required",
        })

        await Database.saveWebAuthnChallenge({
          challenge: options.challenge,
          userId: user.id,
          purpose: "authentication",
        })

        return NextResponse.json({ options })
      } catch (error) {
        console.error("Biometric authentication options error:", error)
        return NextResponse.json({ error: "Unable to start biometric sign-in" }, { status: 500 })
      }
    },
  )
}
