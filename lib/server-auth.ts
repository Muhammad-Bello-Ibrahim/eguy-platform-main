import bcrypt from "bcryptjs"
import { Database } from "./database"

export async function hashPassword(password: string): Promise<string> {
  return await bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hashedPassword?: string): Promise<boolean> {
  if (!password || !hashedPassword) return false
  return await bcrypt.compare(password, hashedPassword)
}

export async function verifyTransactionPin(userId: string, pin: string | undefined): Promise<{ isValid: boolean; error?: string }> {
  if (typeof pin !== "string" || !pin) {
    return { isValid: false, error: "Transaction PIN is required" }
  }
  if (!/^\d{4}$/.test(pin)) {
    return { isValid: false, error: "Transaction PIN must be exactly 4 digits" }
  }
  const user = await Database.findUserById(userId)
  if (!user) {
    return { isValid: false, error: "User not found" }
  }
  if (!user.transactionPin) {
    return { isValid: false, error: "Create a transaction PIN before making a transaction" }
  }
  const isMatch = await bcrypt.compare(pin, user.transactionPin)
  if (!isMatch) {
    return { isValid: false, error: "Incorrect transaction PIN" }
  }
  return { isValid: true }
}
