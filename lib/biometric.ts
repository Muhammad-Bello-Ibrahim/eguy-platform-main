import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser"

export function isBiometricAvailable(): boolean {
  return typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof globalThis.PublicKeyCredential === "function" &&
    typeof navigator.credentials?.create === "function" &&
    typeof navigator.credentials?.get === "function"
}

export function getBiometricUnavailableMessage(): string {
  if (typeof window === "undefined") return "Biometric sign-in is unavailable."
  if (!window.isSecureContext) {
    return "Biometric sign-in requires a secure HTTPS connection. Open the secure site address and try again."
  }
  if (
    typeof globalThis.PublicKeyCredential !== "function" ||
    typeof navigator.credentials?.create !== "function" ||
    typeof navigator.credentials?.get !== "function"
  ) {
    return "This browser does not support passkeys. Open this page directly in the latest Safari or Chrome, not inside another app."
  }
  return "Set up a screen lock or fingerprint/face unlock on your phone, then try again."
}

export function registerBiometric(
  options: PublicKeyCredentialCreationOptionsJSON,
): Promise<RegistrationResponseJSON> {
  return startRegistration({ optionsJSON: options })
}

export function authenticateWithBiometric(
  options: PublicKeyCredentialRequestOptionsJSON,
): Promise<AuthenticationResponseJSON> {
  return startAuthentication({ optionsJSON: options })
}

export function getBiometricName(): string {
  if (typeof navigator === "undefined") return "Biometric sign-in"
  const ua = navigator.userAgent
  if (ua.includes("iPhone") || ua.includes("iPad")) return "Face ID / Touch ID"
  if (ua.includes("Mac")) return "Touch ID"
  if (ua.includes("Windows")) return "Windows Hello"
  if (ua.includes("Android")) return "Fingerprint"
  return "Biometric sign-in"
}
