export const PAYOUT_ACCOUNT_NAME_MISMATCH_ERROR =
  "Payout account name must match your profile name. For your security, withdrawals cannot be sent to someone else's account.";

function normalizeName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function payoutAccountNameMatches(accountName: string, userName: string): boolean {
  return normalizeName(accountName) === normalizeName(userName);
}
