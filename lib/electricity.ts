import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

export type MeterType = "PRE" | "POST"

type ProviderResponse = Record<string, unknown>

const discoAliases: Record<string, string> = {
  KEDCO: "KEDC",
  JED: "JEDC",
  PHED: "PHED",
}

const supportedDiscos = new Set([
  "IKEDC",
  "EKEDC",
  "AEDC",
  "KEDC",
  "JEDC",
  "IBEDC",
  "KAEDC",
  "EEDC",
  "PHED",
  "BEDC",
  "ABA",
  "YEDC",
])

export function normalizeMeterType(type: string): MeterType {
  const value = type.trim().toUpperCase()
  if (value === "PRE" || value === "PREPAID") return "PRE"
  if (value === "POST" || value === "POSTPAID") return "POST"
  throw new Error("Invalid meter type")
}

export function normalizeDisco(disco: string): string {
  const value = disco.trim().toUpperCase()
  const normalized = discoAliases[value] || value
  if (!supportedDiscos.has(normalized)) throw new Error("Invalid electricity provider")
  return normalized
}

function getCredentials() {
  const username = process.env.SUBANDGAIN_USER_NAME
  const apiKey = process.env.SUBANDGAIN_API_KEY
  if (!username || !apiKey) throw new Error("Electricity provider is not configured")
  return { username, apiKey }
}

export function assertElectricityProviderConfigured() {
  getCredentials()
}

function providerUrl(path: string, values: Record<string, string>) {
  const url = new URL(`https://subandgain.com/api/${path}`)
  const credentials = getCredentials()
  url.searchParams.set("username", credentials.username)
  url.searchParams.set("apiKey", credentials.apiKey)
  for (const [key, value] of Object.entries(values)) url.searchParams.set(key, value)
  return url
}

export async function callElectricityProvider(
  path: "verify_electricity.php" | "electricity.php" | "query_electricity.php",
  values: Record<string, string>,
): Promise<ProviderResponse> {
  const url = providerUrl(path, values)
  let response: Response
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error("Electricity provider could not be reached")
  }

  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new Error("Electricity provider returned an invalid response")
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Electricity provider returned an invalid response")
  }
  return data as ProviderResponse
}

export function getProviderString(data: ProviderResponse, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = data[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return null
}

export function getProviderRawString(data: ProviderResponse, key: string): string | null {
  const value = data[key]
  return typeof value === "string" && value.length > 0 ? value : null
}

function tokenKey() {
  const value = process.env.ELECTRICITY_TOKEN_ENCRYPTION_KEY
  if (!value || !/^[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error("Electricity token encryption is not configured")
  }
  return Buffer.from(value, "hex")
}

export function assertElectricityTokenEncryptionConfigured() {
  tokenKey()
}

export function encryptElectricityToken(token: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", tokenKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()])
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  }
}

export function decryptElectricityToken(value: {
  ciphertext: string
  iv: string
  tag: string
}) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    tokenKey(),
    Buffer.from(value.iv, "base64"),
  )
  decipher.setAuthTag(Buffer.from(value.tag, "base64"))
  return Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8")
}
