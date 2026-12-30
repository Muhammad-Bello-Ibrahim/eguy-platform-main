import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import {
  callElectricityProvider,
  assertElectricityProviderConfigured,
  assertElectricityTokenEncryptionConfigured,
  encryptElectricityToken,
  getProviderString,
  normalizeDisco,
  normalizeMeterType,
} from "@/lib/electricity"
import { getSession } from "@/lib/auth"
import { withRateLimit } from "@/lib/rate-limit"

export async function POST(request: NextRequest) {
  return withRateLimit(request, { action: "electricity-meter-verify", maxHits: 10, windowMs: 60000 }, async () => {
    const session = await getSession()
    const userId = (session?.user as { id?: string } | undefined)?.id
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    let body: Record<string, unknown>
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    if (
      typeof body.disco !== "string" ||
      typeof body.meterNumber !== "string" ||
      typeof body.meterType !== "string"
    ) {
      return NextResponse.json({ error: "Provider, meter number, and meter type are required" }, { status: 400 })
    }

    const meterNumber = body.meterNumber.trim()
    if (!/^\d{8,20}$/.test(meterNumber)) {
      return NextResponse.json({ error: "Enter a valid meter number" }, { status: 400 })
    }

    let disco: string
    let meterType: "PRE" | "POST"
    try {
      disco = normalizeDisco(body.disco)
      meterType = normalizeMeterType(body.meterType)
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Invalid meter details" },
        { status: 400 },
      )
    }

    try {
      assertElectricityTokenEncryptionConfigured()
      assertElectricityProviderConfigured()
      const providerData = await callElectricityProvider("verify_electricity.php", {
        service: disco,
        meterNumber,
        meterType,
      })

      if (providerData.error || String(providerData.status || "").toLowerCase() !== "success") {
        const description = getProviderString(providerData, "description")
        return NextResponse.json(
          { error: description || "The meter could not be verified. Check the details and try again." },
          { status: 422 },
        )
      }

      const accessToken = getProviderString(providerData, "accessToken")
      if (!accessToken) {
        console.error("Electricity verification succeeded without a provider access token")
        return NextResponse.json({ error: "Meter verification could not be completed. Please try again." }, { status: 502 })
      }

      const customerName = getProviderString(providerData, "customerName")
      const verificationId = await Database.createElectricityVerification({
        userId,
        disco,
        meterNumber,
        meterType,
        customerName,
        encryptedToken: encryptElectricityToken(accessToken),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      })

      return NextResponse.json(
        {
          verified: true,
          verificationId,
          disco,
          meterNumber,
          meterType,
          customerName,
          message: customerName
            ? "Meter verified"
            : "Meter verified, but the registered customer name could not be retrieved.",
        },
        { headers: { "Cache-Control": "no-store" } },
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : ""
      if (message.includes("not configured")) {
        console.error("Electricity verification configuration is incomplete")
        return NextResponse.json({ error: "Electricity verification is temporarily unavailable" }, { status: 503 })
      }
      if (message.includes("could not be reached")) {
        return NextResponse.json({ error: "Electricity provider is unavailable. Please try again." }, { status: 503 })
      }
      if (message.includes("invalid response")) {
        return NextResponse.json({ error: "Electricity provider returned an invalid response. Please try again." }, { status: 502 })
      }
      console.error("Electricity meter verification failed")
      return NextResponse.json({ error: "Could not verify this meter. Please try again." }, { status: 500 })
    }
  })
}
