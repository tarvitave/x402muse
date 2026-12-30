// The message a wallet signs to start a session. Shared by the client (which asks
// the wallet to sign it) and the server (which rebuilds and verifies it).

export const WALLET_AUTH_MAX_AGE_MS = 5 * 60 * 1000;

export function buildWalletAuthMessage(wallet: string, issuedAt: string): string {
  return `Sign in to x402muse.com\n\nThis only proves you own this wallet. It does not send a transaction or cost anything.\n\nWallet: ${wallet}\nIssued: ${issuedAt}`;
}
