import { MongoClient, Db, ObjectId, Document } from "mongodb"
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server"

let cachedClient: MongoClient | null = null
let cachedDb: Db | null = null
let electricityIndexesReady: Promise<void> | null = null
let webAuthnIndexesReady: Promise<void> | null = null

export interface BiometricCredential {
  id: string
  publicKey: string
  counter: number
  transports?: AuthenticatorTransportFuture[]
  deviceName?: string
  deviceType?: string
  backedUp?: boolean
  createdAt: Date
}

export interface LinkedAccount {
  id: string
  bank: string
  bankCode?: string
  accountNumber: string
  accountName: string
  isPrimary: boolean
  createdAt?: Date
}

export interface DatabaseUser {
  id: string
  fullName: string
  email: string
  phone: string
  passwordHash: string
  walletBalance: number
  referralCode?: string
  referredBy?: string
  elevatexActivated?: boolean
  directReferralsCount?: number
  matrixParentId?: string
  autoPlacedAt?: Date
  level5EarningsCompleted?: boolean
  createdAt?: Date
  updatedAt?: Date
  linkedAccounts?: LinkedAccount[]
  transactionPin?: string
  address?: string
  country?: string
  state?: string
  lga?: string
  twoFactorEnabled?: boolean
  biometricEnabled?: boolean
  biometricCredentials?: BiometricCredential[]
  status?: string
  role?: string
  kycStatus?: string
}

type MongoDatabaseUser = Omit<DatabaseUser, "id"> & { _id: ObjectId }
type WebAuthnChallenge = {
  _id: string
  userId: string
  purpose: "registration" | "authentication"
  expiresAt: Date
  createdAt: Date
}

export class Database {
  // =========================
  // SAFE CONNECTION
  // =========================
  private static async getDb(): Promise<Db> {
    if (cachedDb) return cachedDb
    if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI not defined")
    const client = new MongoClient(process.env.MONGODB_URI)
    await client.connect()
    cachedClient = client
    cachedDb = client.db(process.env.MONGODB_DB)
    console.log("✅ MongoDB Connected")
    return cachedDb
  }

  private static async ensureElectricityIndexes(db: Db) {
    if (!electricityIndexesReady) {
      electricityIndexesReady = Promise.all([
        db.collection("transactions").createIndex(
          { userId: 1, idempotencyKey: 1 },
          {
            unique: true,
            partialFilterExpression: { idempotencyKey: { $type: "string" } },
            name: "electricity_user_idempotency_unique",
          },
        ),
        db.collection("wallet_ledger").createIndex(
          { operationId: 1 },
          { unique: true, name: "wallet_ledger_operation_unique" },
        ),
        db.collection("electricity_verifications").createIndex(
          { expiresAt: 1 },
          { expireAfterSeconds: 0, name: "electricity_verification_expiry" },
        ),
        db.collection("notifications").createIndex(
          { userId: 1, createdAt: -1 },
          { name: "electricity_notification_user_date" },
        ),
      ]).then(() => undefined).catch((error) => {
        electricityIndexesReady = null
        throw error
      })
    }
    await electricityIndexesReady
  }

  private static async ensureWebAuthnIndexes(db: Db) {
    if (!webAuthnIndexesReady) {
      webAuthnIndexesReady = Promise.all([
        db.collection("webauthn_challenges").createIndex(
          { expiresAt: 1 },
          { expireAfterSeconds: 0, name: "webauthn_challenge_expiry" },
        ),
        db.collection("users").createIndex(
          { "biometricCredentials.id": 1 },
          { unique: true, sparse: true, name: "biometric_credential_id_unique" },
        ),
      ]).then(() => undefined).catch((error) => {
        webAuthnIndexesReady = null
        throw error
      })
    }
    await webAuthnIndexesReady
  }

  static async createElectricityVerification(data: {
    userId: string
    disco: string
    meterNumber: string
    meterType: "PRE" | "POST"
    customerName: string | null
    encryptedToken: { ciphertext: string; iv: string; tag: string }
    expiresAt: Date
  }) {
    const db = await this.getDb()
    await this.ensureElectricityIndexes(db)
    const now = new Date()
    const result = await db.collection("electricity_verifications").insertOne({
      ...data,
      consumedAt: null,
      createdAt: now,
    })
    return result.insertedId.toString()
  }

  static async getElectricityVerification(id: string, userId: string) {
    if (!ObjectId.isValid(id)) return null
    const db = await this.getDb()
    return db.collection("electricity_verifications").findOne({
      _id: new ObjectId(id),
      userId,
      expiresAt: { $gt: new Date() },
      consumedAt: null,
    })
  }

  static async findElectricityTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<any | null> {
    const db = await this.getDb()
    const transaction = await db.collection("transactions").findOne({
      userId,
      idempotencyKey,
      "metadata.serviceType": "electricity",
    })
    if (!transaction) return null
    return { ...transaction, id: transaction._id.toString() }
  }

  static async initiateElectricityTransaction(data: {
    userId: string
    idempotencyKey: string
    verificationId: string
    reference: string
    disco: string
    meterNumber: string
    meterType: "PRE" | "POST"
    amount: number
    customerName: string | null
  }): Promise<{ transaction: Record<string, any>; created: boolean }> {
    const db = await this.getDb()
    await this.ensureElectricityIndexes(db)
    const client = cachedClient
    if (!client) throw new Error("Database connection is unavailable")
    const session = client.startSession()
    let result: { transaction: Record<string, any>; created: boolean } | null = null

    try {
      await session.withTransaction(async () => {
        const transactions = db.collection("transactions")
        const existing = await transactions.findOne(
          { userId: data.userId, idempotencyKey: data.idempotencyKey },
          { session },
        )
        if (existing) {
          result = {
            transaction: { ...existing, id: existing._id.toString() },
            created: false,
          }
          return
        }

        const unresolved = await transactions.findOne(
          {
            userId: data.userId,
            "metadata.serviceType": "electricity",
            "metadata.electricity.disco": data.disco,
            "metadata.electricity.meterNumber": data.meterNumber,
            "metadata.electricity.meterType": data.meterType,
            status: { $in: ["initiated", "processing", "pending"] },
          },
          { session, projection: { reference: 1 } },
        )
        if (unresolved) {
          throw new Error("An electricity payment for this meter is already pending")
        }

        const verification = await db.collection("electricity_verifications").findOne(
          {
            _id: new ObjectId(data.verificationId),
            userId: data.userId,
            disco: data.disco,
            meterNumber: data.meterNumber,
            meterType: data.meterType,
            expiresAt: { $gt: new Date() },
            consumedAt: null,
          },
          { session },
        )
        if (!verification) throw new Error("Electricity meter verification has expired or does not match")

        const walletUpdate = await db.collection("users").updateOne(
          { _id: new ObjectId(data.userId), walletBalance: { $gte: data.amount } },
          { $inc: { walletBalance: -data.amount }, $set: { updatedAt: new Date() } },
          { session },
        )
        if (!walletUpdate.modifiedCount) throw new Error("Insufficient wallet balance")

        const now = new Date()
        const transaction = {
          userId: data.userId,
          type: "payment",
          amount: data.amount,
          description: `${data.disco} electricity payment for meter ${data.meterNumber}`,
          status: "processing",
          reference: data.reference,
          idempotencyKey: data.idempotencyKey,
          provider: data.disco,
          recipient: data.meterNumber,
          createdAt: now,
          updatedAt: now,
          metadata: {
            serviceType: "electricity",
            provider: data.disco,
            recipient: data.meterNumber,
            customerInfo: data.customerName,
            lifecycleStatus: "PROCESSING",
            lifecycleHistory: [
              { status: "INITIATED", at: now },
              { status: "PROCESSING", at: now },
            ],
            electricity: {
              disco: data.disco,
              meterNumber: data.meterNumber,
              meterType: data.meterType,
              customerName: data.customerName,
              providerReference: null,
              reconcileAttempts: 0,
              nextReconcileAt: null,
            },
          },
        }
        const inserted = await transactions.insertOne(transaction, { session })
        const wallet = await db.collection("users").findOne(
          { _id: new ObjectId(data.userId) },
          { projection: { walletBalance: 1 }, session },
        )
        await db.collection("wallet_ledger").insertOne(
          {
            userId: data.userId,
            operationId: `electricity-reservation:${data.reference}`,
            transactionReference: data.reference,
            type: "electricity_reservation",
            status: "reserved",
            amount: -data.amount,
            balanceAfter: wallet?.walletBalance,
            createdAt: now,
          },
          { session },
        )
        await db.collection("notifications").insertOne(
          {
            userId: data.userId,
            type: "transaction",
            title: "Electricity payment processing",
            message: `Your ${data.disco} electricity payment is being processed.`,
            amount: data.amount,
            status: "info",
            actionUrl: "/transactions",
            metadata: {
              reference: data.reference,
              transactionType: "payment",
              transactionId: inserted.insertedId.toString(),
              serviceType: "electricity",
            },
            read: false,
            createdAt: now,
            updatedAt: now,
          },
          { session },
        )
        const consumed = await db.collection("electricity_verifications").updateOne(
          {
            _id: verification._id,
            userId: data.userId,
            disco: data.disco,
            meterNumber: data.meterNumber,
            meterType: data.meterType,
            expiresAt: { $gt: now },
            consumedAt: null,
          },
          {
            $set: { consumedAt: now, usedByTransaction: data.reference },
            $unset: { encryptedToken: "" },
          },
          { session },
        )
        if (!consumed.modifiedCount) throw new Error("Electricity meter verification has already been used")

        result = {
          transaction: { ...transaction, id: inserted.insertedId.toString() },
          created: true,
        }
      })
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        const existing = await db.collection("transactions").findOne({
          userId: data.userId,
          idempotencyKey: data.idempotencyKey,
        })
        if (existing) {
          return { transaction: { ...existing, id: existing._id.toString() }, created: false }
        }
      }
      throw error
    } finally {
      await session.endSession()
    }

    if (!result) throw new Error("Unable to initiate electricity transaction")
    return result
  }

  static async finalizeElectricityTransaction(data: {
    userId: string
    reference: string
    status: "completed" | "pending" | "failed" | "cancelled"
    lifecycleStatus: "APPROVED" | "PENDING" | "FAILED" | "CANCELLED"
    providerReference?: string | null
    providerService?: string | null
    meterToken?: string | null
    nextReconcileAt?: Date | null
    reconcileAttempts?: number
    manualReconciliationRequired?: boolean
  }) {
    const db = await this.getDb()
    await this.ensureElectricityIndexes(db)
    const client = cachedClient
    if (!client) throw new Error("Database connection is unavailable")
    const session = client.startSession()
    let updated = false

    try {
      await session.withTransaction(async () => {
        const transactions = db.collection("transactions")
        const transaction = await transactions.findOne(
          { userId: data.userId, reference: data.reference, "metadata.serviceType": "electricity" },
          { session },
        )
        if (!transaction) throw new Error("Electricity transaction not found")

        const terminal = ["completed", "failed", "cancelled"].includes(transaction.status)
        const setFields: Record<string, unknown> = {
          updatedAt: new Date(),
          "metadata.lifecycleStatus": data.lifecycleStatus,
        }
        if (data.providerReference) setFields["metadata.electricity.providerReference"] = data.providerReference
        if (data.providerService) setFields["metadata.electricity.providerService"] = data.providerService
        if (data.meterToken) setFields["metadata.electricity.meterToken"] = data.meterToken
        if (data.nextReconcileAt !== undefined) {
          setFields["metadata.electricity.nextReconcileAt"] = data.nextReconcileAt
        }
        if (data.reconcileAttempts !== undefined) {
          setFields["metadata.electricity.reconcileAttempts"] = data.reconcileAttempts
        }
        if (data.manualReconciliationRequired !== undefined) {
          setFields["metadata.electricity.manualReconciliationRequired"] = data.manualReconciliationRequired
        }

        if (terminal) {
          if (
            transaction.status === "completed" &&
            ((data.meterToken && !transaction.metadata?.electricity?.meterToken) ||
              data.nextReconcileAt !== undefined ||
              data.reconcileAttempts !== undefined)
          ) {
            await transactions.updateOne(
              { _id: transaction._id, userId: data.userId },
              { $set: setFields },
              { session },
            )
            updated = true
          }
          return
        }

        const transitionUpdate: Document = {
          $set: {
            ...setFields,
            status: data.status,
          },
        }
        if (transaction.status !== data.status) {
          transitionUpdate.$push = {
            "metadata.lifecycleHistory": {
              status: data.lifecycleStatus,
              at: new Date(),
            },
          }
        }
        const changed = await transactions.updateOne(
          {
            _id: transaction._id,
            status: { $in: ["initiated", "processing", "pending"] },
          },
          transitionUpdate,
          { session },
        )
        if (!changed.modifiedCount) return
        updated = true

        const notificationTitle = data.status === "completed"
          ? "Electricity payment successful"
          : data.status === "pending"
            ? "Electricity payment pending"
            : data.status === "cancelled"
              ? "Electricity payment cancelled"
              : "Electricity payment failed"
        const notificationMessage = data.status === "completed"
          ? `Your ${transaction.metadata?.electricity?.disco || "electricity"} payment was approved.`
          : data.status === "pending"
            ? "Your electricity payment is awaiting provider confirmation. Funds remain reserved."
            : data.status === "cancelled"
              ? "The electricity provider cancelled your payment and reserved funds were released."
              : "Your electricity payment failed and reserved funds were released."
        await db.collection("notifications").updateMany(
          { userId: data.userId, "metadata.reference": data.reference },
          {
            $set: {
              title: notificationTitle,
              message: notificationMessage,
              status: data.status === "completed" ? "success" : data.status === "pending" ? "info" : "error",
              updatedAt: new Date(),
            },
          },
          { session },
        )

        if (data.status === "completed") {
          const reservation = await db.collection("wallet_ledger").updateOne(
            { operationId: `electricity-reservation:${data.reference}`, status: "reserved" },
            { $set: { type: "electricity_debit", status: "posted", finalizedAt: new Date() } },
            { session },
          )
          if (!reservation.matchedCount) throw new Error("Electricity wallet reservation is missing")
        } else if (data.status === "failed" || data.status === "cancelled") {
          const reservation = await db.collection("wallet_ledger").updateOne(
            { operationId: `electricity-reservation:${data.reference}`, status: "reserved" },
            { $set: { status: "released", finalizedAt: new Date() } },
            { session },
          )
          if (!reservation.matchedCount) throw new Error("Electricity wallet reservation is missing")
          await db.collection("users").updateOne(
            { _id: new ObjectId(data.userId) },
            { $inc: { walletBalance: transaction.amount }, $set: { updatedAt: new Date() } },
            { session },
          )
          const wallet = await db.collection("users").findOne(
            { _id: new ObjectId(data.userId) },
            { projection: { walletBalance: 1 }, session },
          )
          await db.collection("wallet_ledger").insertOne(
            {
              userId: data.userId,
              operationId: `electricity-release:${data.reference}`,
              transactionReference: data.reference,
              type: "electricity_release",
              amount: transaction.amount,
              balanceAfter: wallet?.walletBalance,
              createdAt: new Date(),
            },
            { session },
          )
        }
      })
    } finally {
      await session.endSession()
    }
    return updated
  }

  static async findUserElectricityTransaction(userId: string, reference: string): Promise<any | null> {
    const db = await this.getDb()
    const transaction = await db.collection("transactions").findOne({
      userId,
      reference,
      "metadata.serviceType": "electricity",
    })
    if (!transaction) return null
    return { ...transaction, id: transaction._id.toString() }
  }

  static async getElectricityTransactionsDue(limit = 50) {
    const db = await this.getDb()
    const now = new Date()
    const staleProcessingBefore = new Date(now.getTime() - 2 * 60 * 1000)
    return db.collection("transactions").find({
      "metadata.serviceType": "electricity",
      $or: [
        {
          status: "pending",
          "metadata.electricity.providerReference": { $type: "string" },
          "metadata.electricity.nextReconcileAt": { $lte: now },
        },
        {
          status: "completed",
          "metadata.electricity.meterType": "PRE",
          "metadata.electricity.meterToken": { $exists: false },
          "metadata.electricity.providerReference": { $type: "string" },
          "metadata.electricity.nextReconcileAt": { $lte: now },
        },
        { status: "processing", updatedAt: { $lte: staleProcessingBefore } },
      ],
    }).sort({ "metadata.electricity.nextReconcileAt": 1 }).limit(limit).toArray()
  }

  static async scheduleElectricityReconciliation(
    userId: string,
    reference: string,
    attempts: number,
    nextReconcileAt: Date | null,
  ) {
    const db = await this.getDb()
    await db.collection("transactions").updateOne(
      {
        userId,
        reference,
        "metadata.serviceType": "electricity",
        status: { $in: ["pending", "completed"] },
      },
      {
        $set: {
          "metadata.electricity.reconcileAttempts": attempts,
          "metadata.electricity.nextReconcileAt": nextReconcileAt,
          updatedAt: new Date(),
        },
      },
    )
  }

  // =========================
  // USERS
  // =========================
  static async createUser(data: Partial<DatabaseUser>) {
    const db = await this.getDb()
    const result = await db.collection("users").insertOne({
      ...data,
      walletBalance: data.walletBalance ?? 0,
      elevatexActivated: false,
      directReferralsCount: 0,
      level5EarningsCompleted: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    return { id: result.insertedId.toString(), ...data }
  }
  
  static async findUserByEmail(email: string): Promise<DatabaseUser | null> {
    if (typeof email !== "string") return null
    const db = await this.getDb()
    const user = await db.collection("users").findOne({ email })
    if (!user) return null
    return { ...user, id: user._id.toString() } as any
  }

  static async findUserByPhone(phone: string): Promise<DatabaseUser | null> {
    if (typeof phone !== "string") return null
    const db = await this.getDb()
    const user = await db.collection("users").findOne({ phone })
    if (!user) return null
    return { ...user, id: user._id.toString() } as any
  }

  static async findUserByReferralCode(referralCode: string): Promise<DatabaseUser | null> {
    if (typeof referralCode !== "string") return null
    const db = await this.getDb()
    const user = await db.collection("users").findOne({ referralCode })
    if (!user) return null
    return { ...user, id: user._id.toString() } as any
  }

  static async findUserById(id: string): Promise<DatabaseUser | null> {
    if (typeof id !== "string" || id.length !== 24) return null
    const db = await this.getDb()
    const user = await db.collection("users").findOne({ _id: new ObjectId(id) })
    if (!user) return null
    return { ...user, id: user._id.toString() } as any
  }

  static async updateUserById(id: string, updates: any) {
    if (typeof id !== "string" || !ObjectId.isValid(id)) return null

    const db = await this.getDb()
    const result = await db.collection("users").findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: "after" }
    ) as any

    // Support both direct-document and ModifyResult return shapes.
    const user = result?.value !== undefined ? result.value : result

    if (!user) return null
    return { ...user, id: user._id.toString() }
  }

  static async setTransactionPinIfMissing(id: string, transactionPin: string): Promise<boolean> {
    const db = await this.getDb()
    const result = await db.collection("users").updateOne(
      {
        _id: new ObjectId(id),
        $or: [{ transactionPin: { $exists: false } }, { transactionPin: { $in: [null, ""] } }],
      },
      { $set: { transactionPin, updatedAt: new Date() } }
    )
    return result.modifiedCount === 1
  }

  static async updateUserByEmail(email: string, updates: any) {
    if (typeof email !== "string" || email.trim().length === 0) return null

    const db = await this.getDb()
    const result = await db.collection("users").findOneAndUpdate(
      { email },
      { $set: { ...updates, updatedAt: new Date() } },
      { returnDocument: "after" }
    ) as any

    // Support both direct-document and ModifyResult return shapes.
    const user = result?.value !== undefined ? result.value : result

    if (!user) return null
    return { ...user, id: user._id.toString() }
  }

  /**
   * Atomically credits or debits a user's wallet.
   *
   * For debits (amount < 0), the update is conditioned on the current
   * balance being sufficient, so concurrent requests can never push the
   * balance negative (previously a plain $inc with no floor check, which
   * allowed a race between two simultaneous debits to overdraw the wallet).
   *
   * Returns `{ success, matchedCount, modifiedCount }`. Callers performing a
   * debit MUST check `success` — false means the balance was insufficient
   * (or the user no longer exists) and the debit did NOT happen.
   */
  static async updateUserWallet(userId: string, amount: number) {
    const db = await this.getDb()
    const objectId = typeof userId === 'string' && userId.length === 24 ? new ObjectId(userId) : (userId as any)

    const filter: any = { _id: objectId }
    if (amount < 0) {
      // Only allow the debit if the balance can cover it.
      filter.walletBalance = { $gte: -amount }
    }

    const result = await db.collection("users").updateOne(
      filter,
      { $inc: { walletBalance: amount }, $set: { updatedAt: new Date() } }
    )

    const success = result.matchedCount > 0
    console.log("Wallet update result:", { userId, objectId, amount, success, matchedCount: result.matchedCount, modifiedCount: result.modifiedCount })
    return { ...result, success }
  }

  static async saveVerificationToken(userId: string, token: string, expires: Date | number) {
    const db = await this.getDb()
    const expiresAt = expires instanceof Date ? expires : new Date(expires)
    await db.collection("verification_tokens").insertOne({
      userId,
      token,
      expiresAt,
      createdAt: new Date(),
    })
  }

  // =========================
  // ADMIN DASHBOARD STATS
  // =========================
  static async getAllUsers(): Promise<DatabaseUser[]> {
    const db = await this.getDb()
    const users = await db.collection("users").find({}).toArray()
    return users.map(user => ({ ...user, id: user._id.toString() })) as any
  }

  static async getUserCount(): Promise<number> {
    const db = await this.getDb()
    return await db.collection("users").countDocuments()
  }

  static async getTotalDeposits(): Promise<number> {
    const db = await this.getDb()
    const result = await db.collection("transactions").aggregate([
      { $match: { type: "deposit", status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).toArray()
    return result[0]?.total || 0
  }

  static async getTotalWithdrawals(): Promise<number> {
    const db = await this.getDb()
    const result = await db.collection("transactions").aggregate([
      { $match: { type: "withdrawal", status: "completed" } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).toArray()
    return result[0]?.total || 0
  }

  static async getPendingWithdrawals(): Promise<number> {
    const db = await this.getDb()
    const result = await db.collection("transactions").aggregate([
      { $match: { type: "withdrawal", status: "pending" } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).toArray()
    return result[0]?.total || 0
  }

  static async getMonthlyRevenue(): Promise<number> {
    const db = await this.getDb()
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    
    const result = await db.collection("transactions").aggregate([
      { $match: { type: "deposit", status: "completed", createdAt: { $gte: thirtyDaysAgo } } },
      { $group: { _id: null, total: { $sum: "$amount" } } }
    ]).toArray()
    return result[0]?.total || 0
  }

  static async getTransactionCount(): Promise<number> {
    const db = await this.getDb()
    return await db.collection("transactions").countDocuments()
  }

  static async getSuccessfulTransactionCount(): Promise<number> {
    const db = await this.getDb()
    return await db.collection("transactions").countDocuments({ status: "completed" })
  }

  static async getTotalUsersFund(): Promise<number> {
    const db = await this.getDb()
    const result = await db.collection("users").aggregate([
      { $group: { _id: null, total: { $sum: "$walletBalance" } } }
    ]).toArray()
    return result[0]?.total || 0
  }

  static async getReferralStats(): Promise<any> {
    const db = await this.getDb()
    const totalReferrals = await db.collection("referrals").countDocuments()
    const activeReferrals = await db.collection("referrals").countDocuments({ status: "active" })
    const bonusResult = await db.collection("referrals").aggregate([
      { $group: { _id: null, total: { $sum: "$bonusAmount" } } }
    ]).toArray()
    
    return {
      totalReferrals,
      activeReferrals,
      totalBonusPaid: bonusResult[0]?.total || 0,
      averageTreeSize: 1.5,
      topReferrer: "Admin"
    }
  }

  static async getServiceUsageStats(): Promise<any> {
    const db = await this.getDb()
    const airtime = await db.collection("transactions").countDocuments({ type: "payment", "metadata.serviceType": "airtime" })
    const data = await db.collection("transactions").countDocuments({ type: "payment", "metadata.serviceType": "data" })
    
    return {
      airtimeTransactions: airtime,
      dataTransactions: data,
      billPayments: 0,
      subscriptions: 0,
      mostPopularService: airtime > data ? "Airtime" : "Data"
    }
  }

  static async getVerificationToken(token: string) {
    const db = await this.getDb()
    const tokenDoc = await db.collection("verification_tokens").findOne({ token })
    if (!tokenDoc) return null
    return {
      ...tokenDoc,
      expiresAt: tokenDoc.expiresAt ?? tokenDoc.expires,
    }
  }

  static async deleteVerificationToken(token: string) {
    const db = await this.getDb()
    await db.collection("verification_tokens").deleteOne({ token })
  }

  // =========================
  // REFERRALS
  // =========================
  static async createReferral(data: {
    referrerId: string
    referredId: string
    level: number
    bonusAmount: number
    status: string
  }) {
    const db = await this.getDb()
    await db.collection("referrals").insertOne({ ...data, createdAt: new Date() })
  }

  static async getReferral(referrerId: string, referredId: string) {
    const db = await this.getDb()
    return db.collection("referrals").findOne({ referrerId, referredId })
  }

  static async getUserReferrals(userId: string): Promise<any[]> {
    const db = await this.getDb()
    const allReferrals: any[] = []
    const visited = new Set<string>()
    
    // BFS to build multi-level referral tree
    const queue = [{ userId, level: 1 }]
    
    while (queue.length > 0) {
      const { userId: currentId, level } = queue.shift()!
      
      if (visited.has(currentId) || level > 5) {
        continue
      }
      visited.add(currentId)
      
      // Get direct referrals of current user
      const directReferrals = await db.collection("referrals")
        .find({ referrerId: currentId })
        .sort({ createdAt: -1 })
        .toArray()
      
      // Add to results with level assignment
      for (const ref of directReferrals) {
        const referralWithLevel = { ...ref, level }
        allReferrals.push(referralWithLevel)
        
        // Queue the referred user to fetch their referrals at next level
        if (level < 5) {
          queue.push({ userId: ref.referredId, level: level + 1 })
        }
      }
    }
    
    return allReferrals.sort((a: any, b: any) => (b.createdAt?.getTime?.() || 0) - (a.createdAt?.getTime?.() || 0))
  }

  static async getElevateXMatrixChildren(parentId: string): Promise<Array<{
    id: string
    fullName: string
    email?: string
    createdAt?: Date
    autoPlacedAt?: Date
    elevatexActivated: boolean
  }>> {
    const db = await this.getDb()
    const users = await db.collection("users")
      .find(
        { $or: [{ matrixParentId: parentId }, { referredBy: parentId }] },
        { projection: { fullName: 1, email: 1, createdAt: 1, autoPlacedAt: 1, elevatexActivated: 1 } }
      )
      .sort({ autoPlacedAt: 1, createdAt: 1 })
      .toArray()

    return users.map(user => ({
      id: user._id.toString(),
      fullName: typeof user.fullName === "string" ? user.fullName : "Unknown User",
      email: typeof user.email === "string" ? user.email : undefined,
      createdAt: user.createdAt instanceof Date ? user.createdAt : undefined,
      autoPlacedAt: user.autoPlacedAt instanceof Date ? user.autoPlacedAt : undefined,
      elevatexActivated: user.elevatexActivated === true,
    }))
  }

  // =========================
  // TRANSACTIONS
  // =========================
  static async createTransaction(data: {
    userId: string
    type: string
    amount: number
    description: string
    status: string
    reference?: string
    metadata?: any
  }) {
    const db = await this.getDb()
    // Store userId as string for consistency
    const transactionData = {
      ...data,
      userId: data.userId,
      createdAt: new Date(),
      updatedAt: new Date()
    }
    const result = await db.collection("transactions").insertOne(transactionData)
    const notificationType = data.type === "referral_bonus" ? "referral" : "transaction"
    const notificationTitle = data.type === "deposit"
      ? "Deposit initiated"
      : data.type === "withdrawal"
        ? "Withdrawal initiated"
        : data.type === "referral_bonus"
          ? "Referral reward received"
          : "Payment processed"
    try {
      await this.createNotification({
        userId: data.userId,
        type: notificationType,
        title: notificationTitle,
        message: data.description,
        amount: data.amount,
        status: ["completed", "success"].includes(data.status) ? "success" : ["failed", "error"].includes(data.status) ? "error" : "info",
        actionUrl: "/transactions",
        metadata: { reference: data.reference, transactionType: data.type, transactionId: result.insertedId.toString() },
      })
    } catch (error) {
      console.error("Transaction notification creation error:", error)
    }
    return result.insertedId.toString()
  }

  static async getUserTransactions(userId: string) {
    const db = await this.getDb()
    return db.collection("transactions")
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray()
  }

  static async getUserReferralEarnings(userId: string): Promise<number> {
    const db = await this.getDb()
    const [result] = await db.collection("transactions").aggregate<{ totalEarnings: number }>([
      { $match: { userId, type: "referral_bonus", status: "completed" } },
      { $group: { _id: null, totalEarnings: { $sum: "$amount" } } },
    ]).toArray()

    return result?.totalEarnings ?? 0
  }

  static async getUserReferralEarningsByLevel(userId: string): Promise<{
    totalEarnings: number
    directEarnings: number
    networkEarnings: number
  }> {
    const db = await this.getDb()
    const results = await db.collection("transactions").aggregate<{
      _id: number | null
      total: number
    }>([
      { $match: { userId, type: "referral_bonus", status: "completed" } },
      {
        $group: {
          _id: { $ifNull: ["$metadata.level", null] },
          total: { $sum: "$amount" },
        },
      },
    ]).toArray()

    const totalEarnings = results.reduce((sum, result) => sum + result.total, 0)
    const directEarnings = results
      .filter((result) => result._id === 1)
      .reduce((sum, result) => sum + result.total, 0)

    return {
      totalEarnings,
      directEarnings,
      networkEarnings: totalEarnings - directEarnings,
    }
  }

  static async findTransactionByReference(reference: string) {
    const db = await this.getDb()
    const tx = await db.collection("transactions").findOne({ reference })
    if (!tx) return null
    console.log("Found transaction by reference:", { reference, status: tx.status, userId: tx.userId })
    return { 
      ...tx, 
      id: tx._id.toString()
    }
  }

  static async findTransactionById(id: string): Promise<any | null> {
    const db = await this.getDb()
    const objectId = typeof id === 'string' && id.length === 24 ? new ObjectId(id) : id
    const tx = await db.collection("transactions").findOne({ _id: objectId as any })
    if (!tx) return null
    return { 
      ...tx, 
      id: tx._id.toString()
    }
  }

  static async updateTransactionStatusAtomic(reference: string, fromStatus: string, toStatus: string) {
    const db = await this.getDb()
    
    // First verify the transaction is still in fromStatus
    const currentTx = await db.collection("transactions").findOne({ reference })
    console.log("Current transaction state:", { reference, currentStatus: currentTx?.status, fromStatus })
    
    if (!currentTx) {
      console.log("Transaction not found")
      return false
    }
    
    if (currentTx.status !== fromStatus) {
      console.log("Transaction status mismatch", { currentStatus: currentTx.status, expectedStatus: fromStatus })
      return false
    }
    
    // Update the transaction status
    const result = await db.collection("transactions").updateOne(
      { _id: currentTx._id },
      { $set: { status: toStatus, updatedAt: new Date() } }
    )
    
    console.log("Transaction status update result:", { reference, fromStatus, toStatus, matched: result.matchedCount, modified: result.modifiedCount })
    return result.modifiedCount > 0
  }

  static async createNotification(data: {
    userId: string
    type: string
    title: string
    message: string
    amount?: number
    status?: string
    actionUrl?: string
    metadata?: Record<string, unknown>
  }) {
    const db = await this.getDb()
    await db.collection("notifications").insertOne({
      ...data,
      read: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  }

  static async createBroadcastNotification(data: {
    type: "system" | "promotion"
    title: string
    message: string
    actionUrl?: string
    metadata?: Record<string, unknown>
  }) {
    const db = await this.getDb()
    const users = await db.collection("users").find({}, { projection: { _id: 1 } }).toArray()
    if (users.length === 0) return 0

    const createdAt = new Date()
    const result = await db.collection("notifications").insertMany(
      users.map((user) => ({
        userId: user._id.toString(),
        ...data,
        status: "info",
        read: false,
        createdAt,
        updatedAt: createdAt,
      }))
    )
    return result.insertedCount
  }

  static async getUserNotifications(userId: string, options: { type?: string; limit: number; offset: number }) {
    const db = await this.getDb()
    const query: Record<string, unknown> = { userId }
    if (options.type === "unread") query.read = false
    else if (options.type && options.type !== "all") query.type = options.type

    const notifications = await db.collection("notifications")
      .find(query)
      .sort({ createdAt: -1 })
      .skip(options.offset)
      .limit(options.limit)
      .toArray()

    return notifications.map(({ _id, ...notification }) => ({
      ...notification,
      id: _id.toString(),
    }))
  }

  static async getNotificationCount(userId: string, type = "all") {
    const db = await this.getDb()
    const query: Record<string, unknown> = { userId }
    if (type === "unread") query.read = false
    else if (type !== "all") query.type = type
    return db.collection("notifications").countDocuments(query)
  }

  static async getUnreadNotificationCount(userId: string) {
    return this.getNotificationCount(userId, "unread")
  }

  static async markNotificationsAsRead(userId: string, notificationIds: string[]) {
    const db = await this.getDb()
    const ids = notificationIds
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id))
    if (ids.length === 0) return 0
    const result = await db.collection("notifications").updateMany(
      { userId, _id: { $in: ids } },
      { $set: { read: true, updatedAt: new Date() } }
    )
    return result.modifiedCount
  }

  static async markAllNotificationsAsRead(userId: string) {
    const db = await this.getDb()
    const result = await db.collection("notifications").updateMany(
      { userId, read: false },
      { $set: { read: true, updatedAt: new Date() } }
    )
    return result.modifiedCount
  }

  static async deleteNotification(userId: string, notificationId: string) {
    const db = await this.getDb()
    if (!ObjectId.isValid(notificationId)) return false
    const result = await db.collection("notifications").deleteOne({
      userId,
      _id: new ObjectId(notificationId),
    })
    return result.deletedCount === 1
  }

  // =========================
  // ELEVATEX SPILLOVER HELPERS
  // =========================

  /**
   * Atomically deducts the ₦1,000 activation fee and marks the user as
   * ElevateX-activated in a single conditional update. The condition
   * (balance >= fee AND not already activated) closes two races that
   * existed when this was a separate balance-check + updateUserById call:
   *   1. Two concurrent activations both passing the balance check and
   *      both deducting, overdrawing the wallet.
   *   2. Two concurrent activations both passing the "not activated" check
   *      and both proceeding, double-charging and double-placing the user.
   * Returns the updated user document, or null if the condition failed
   * (insufficient balance or already activated).
   */
  static async activateElevateXAtomic(
    userId: string,
    fee: number,
    fields: { referralCode: string; matrixParentId?: string }
  ): Promise<DatabaseUser | null> {
    const db = await this.getDb()
    const result = await db.collection("users").findOneAndUpdate(
      {
        _id: new ObjectId(userId),
        walletBalance: { $gte: fee },
        elevatexActivated: { $ne: true },
      },
      {
        $inc: { walletBalance: -fee },
        $set: {
          elevatexActivated: true,
          referralCode: fields.referralCode,
          matrixParentId: fields.matrixParentId,
          autoPlacedAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    ) as any
    const doc = result?.value !== undefined ? result.value : result
    if (!doc) return null
    return { ...doc, id: doc._id.toString() }
  }

  static async findEligibleMatrixParent(): Promise<DatabaseUser | null> {
    const db = await this.getDb()
    const eligible = await db.collection("users")
      .find({ elevatexActivated: true, directReferralsCount: { $lt: 5 }, level5EarningsCompleted: { $ne: true } })
      .sort({ autoPlacedAt: 1, createdAt: 1 }) // FIFO placement
      .limit(1)
      .toArray()
    if (eligible.length === 0) return null
    return { ...eligible[0], id: eligible[0]._id.toString() } as any
  }

  static async incrementDirectCount(userId: string) {
    const db = await this.getDb()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $inc: { directReferralsCount: 1 }, $set: { updatedAt: new Date() } }
    )
  }

  static async markLevel5Completed(userId: string) {
    const db = await this.getDb()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $set: { level5EarningsCompleted: true, updatedAt: new Date() } }
    )
  }

  // =========================
  // LINKED ACCOUNTS (BANKING)
  // =========================
  static async addLinkedAccount(userId: string, accountDetails: Omit<LinkedAccount, 'id'>) {
    const db = await this.getDb()
    const accountId = new ObjectId().toString()
    const newAccount: LinkedAccount = {
      id: accountId,
      ...accountDetails,
      createdAt: new Date()
    }
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $push: { linkedAccounts: newAccount } as any }
    )
    return newAccount
  }

  static async removeLinkedAccount(userId: string, accountId: string) {
    const db = await this.getDb()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $pull: { linkedAccounts: { id: accountId } } as any }
    )
  }

  static async setPrimaryLinkedAccount(userId: string, accountId: string) {
    const db = await this.getDb()
    const user = await db.collection("users").findOne({ _id: new ObjectId(userId) })
    if (!user) return
    
    const linkedAccounts = (user.linkedAccounts || []).map((acc: any) => ({
      ...acc,
      isPrimary: acc.id === accountId
    }))
    
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $set: { linkedAccounts } }
    )
  }

  // =========================
  // PASSWORD RESET TOKENS
  // =========================
  static async savePasswordResetToken(userId: string, token: string, expires: number | Date) {
    const db = await this.getDb()
    const expiresAt = expires instanceof Date ? expires : new Date(expires)
    // Delete any existing reset tokens for this user first
    await db.collection("password_reset_tokens").deleteMany({ userId })
    await db.collection("password_reset_tokens").insertOne({
      userId,
      token,
      expiresAt,
      used: false,
      createdAt: new Date(),
    })
  }

  static async getPasswordResetToken(token: string) {
    const db = await this.getDb()
    const tokenDoc = await db.collection("password_reset_tokens").findOne({
      token,
      used: false,
    })
    if (!tokenDoc) return null
    return {
      ...tokenDoc,
      userId: tokenDoc.userId,
      expires: tokenDoc.expiresAt,
    }
  }

  static async markPasswordResetTokenAsUsed(token: string) {
    const db = await this.getDb()
    await db.collection("password_reset_tokens").updateOne(
      { token },
      { $set: { used: true, usedAt: new Date() } }
    )
  }

  // =========================
  // SETTINGS & BIOMETRICS
  // =========================
  static async toggleBiometric(userId: string, enabled: boolean) {
    const db = await this.getDb()
    if (enabled) {
      const user = await db.collection("users").findOne(
        { _id: new ObjectId(userId) },
        { projection: { biometricCredentials: 1 } },
      )
      if (!user?.biometricCredentials?.length) {
        throw new Error("Enroll a biometric credential before enabling biometric sign-in")
      }
    }

    return db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $set: { biometricEnabled: enabled, updatedAt: new Date() } }
    )
  }

  static async saveBiometricCredential(userId: string, credential: BiometricCredential) {
    if (!ObjectId.isValid(userId)) throw new Error("Invalid user ID")
    const db = await this.getDb()
    await this.ensureWebAuthnIndexes(db)
    const now = new Date()
    const users = db.collection<MongoDatabaseUser>("users")
    const result = await users.updateOne(
      { _id: new ObjectId(userId), "biometricCredentials.id": { $ne: credential.id } },
      {
        $push: { biometricCredentials: { ...credential, createdAt: credential.createdAt || now } },
        $set: { biometricEnabled: true, updatedAt: now },
      },
    )

    if (result.modifiedCount === 1) return

    const user = await users.findOne(
      { _id: new ObjectId(userId), "biometricCredentials.id": credential.id },
      { projection: { _id: 1 } },
    )
    if (!user) throw new Error("Unable to save biometric credential")
  }

  static async findUserByCredentialId(credentialId: string): Promise<{
    user: DatabaseUser
    credential: BiometricCredential
  } | null> {
    if (!credentialId) return null
    const db = await this.getDb()
    const user = await db.collection<MongoDatabaseUser>("users").findOne({
      "biometricCredentials.id": credentialId,
    })
    if (!user) return null

    const credential = (user.biometricCredentials || []).find(
      (item: BiometricCredential) => item.id === credentialId,
    )
    if (!credential) return null
    return {
      user: { ...user, id: user._id.toString() },
      credential,
    }
  }

  static async saveWebAuthnChallenge(data: {
    challenge: string
    userId: string
    purpose: "registration" | "authentication"
  }) {
    const db = await this.getDb()
    await this.ensureWebAuthnIndexes(db)
    await db.collection<WebAuthnChallenge>("webauthn_challenges").insertOne({
      _id: data.challenge,
      userId: data.userId,
      purpose: data.purpose,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      createdAt: new Date(),
    })
  }

  static async consumeWebAuthnChallenge(
    challenge: string,
    userId: string,
    purpose: "registration" | "authentication",
  ): Promise<boolean> {
    const db = await this.getDb()
    await this.ensureWebAuthnIndexes(db)
    const record = await db.collection<WebAuthnChallenge>("webauthn_challenges").findOneAndDelete({
      _id: challenge,
      userId,
      purpose,
      expiresAt: { $gt: new Date() },
    })
    return record !== null
  }

  static async updateBiometricCredentialCounter(
    userId: string,
    credentialId: string,
    expectedCounter: number,
    counter: number,
  ): Promise<boolean> {
    const db = await this.getDb()
    const result = await db.collection<MongoDatabaseUser>("users").updateOne(
      {
        _id: new ObjectId(userId),
        biometricCredentials: { $elemMatch: { id: credentialId, counter: expectedCounter } },
      },
      {
        $set: {
          "biometricCredentials.$[credential].counter": counter,
          updatedAt: new Date(),
        },
      },
      { arrayFilters: [{ "credential.id": credentialId, "credential.counter": expectedCounter }] },
    )
    return result.matchedCount === 1
  }

  static async toggleTwoFactor(userId: string, enabled: boolean) {
    const db = await this.getDb()
    await db.collection("users").updateOne(
      { _id: new ObjectId(userId) },
      { $set: { twoFactorEnabled: enabled, updatedAt: new Date() } }
    )
  }

  // =========================
  // RATE LIMITING
  // =========================
  static async checkRateLimit(ip: string, action: string, maxHits: number, windowMs: number): Promise<{ allowed: boolean; remaining: number }> {
    const db = await this.getDb();
    const collection = db.collection("rate_limits");
    
    // Ensure TTL index exists (this runs once and is safe to call repeatedly but ideally should be done on DB init)
    // MongoDB will automatically expire documents based on 'expiresAt'
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});

    const now = new Date();
    const expiresAt = new Date(now.getTime() + windowMs);

    const result = await collection.findOneAndUpdate(
      { ip, action },
      {
        $setOnInsert: { ip, action, createdAt: now, expiresAt },
        $inc: { hits: 1 }
      },
      { upsert: true, returnDocument: "after" }
    ) as any;

    // Support both direct-document and ModifyResult return shapes.
    const doc = result?.value !== undefined ? result.value : result;
    if (!doc) return { allowed: true, remaining: maxHits - 1 };

    const hits = doc.hits as number;
    const allowed = hits <= maxHits;
    const remaining = Math.max(0, maxHits - hits);

    return { allowed, remaining };
  }
}
