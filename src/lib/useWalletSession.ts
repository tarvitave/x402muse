'use client';

import { useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { buildWalletAuthMessage } from './walletAuthMessage';

// The wallet this browser holds a server session for, shared across components.
let sessionWallet: string | null = null;
let pending: Promise<string> | null = null;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

// ensureSession() makes sure the server knows this browser controls the connected
// wallet, asking the wallet to sign a free message once if it does not.
export function useWalletSession() {
  const { publicKey, signMessage } = useWallet();

  const ensureSession = useCallback(async (): Promise<string> => {
    if (!publicKey) throw new Error('Connect your wallet first.');
    const wallet = publicKey.toBase58();
    if (sessionWallet === wallet) return wallet;
    if (pending) return pending;

    pending = (async () => {
      const current = await fetch('/api/auth/wallet', { cache: 'no-store' })
        .then(r => (r.ok ? r.json() : { wallet: null }))
        .catch(() => ({ wallet: null }));
      if (current.wallet === wallet) {
        sessionWallet = wallet;
        return wallet;
      }

      if (!signMessage) throw new Error('This wallet cannot sign messages, so it cannot sign in.');
      const issuedAt = new Date().toISOString();
      const signature = await signMessage(new TextEncoder().encode(buildWalletAuthMessage(wallet, issuedAt)));
      const res = await fetch('/api/auth/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wallet, issuedAt, signature: toBase64(signature) }),
      });
      if (!res.ok) throw new Error('Wallet sign-in failed.');
      sessionWallet = wallet;
      return wallet;
    })();

    try {
      return await pending;
    } finally {
      pending = null;
    }
  }, [publicKey, signMessage]);

  return { ensureSession };
}
