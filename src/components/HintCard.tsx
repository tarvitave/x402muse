'use client';

import { useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { SystemProgram, Transaction, PublicKey, ComputeBudgetProgram } from '@solana/web3.js';
import { Hint } from '@/lib/types';
import { useWalletSession } from '@/lib/useWalletSession';

interface HintCardProps {
  hint: Hint;
  index: number;
  onUnlock: (id: string, content: string) => void;
  /** Shown on the button, e.g. "−1 point" in the daily game. */
  pointCost?: string;
  disabled?: boolean;
}

export default function HintCard({ hint, index, onUnlock, pointCost, disabled }: HintCardProps) {
  const [unlockedContent, setUnlockedContent] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { ensureSession } = useWalletSession();

  const handleUnlock = async () => {
    setError(null);
    if (!publicKey) {
      setError('Connect a wallet to open hints.');
      return;
    }
    setIsLoading(true);

    try {
      // Hints are tied to a signed-in wallet so payments and hints used are counted.
      await ensureSession();
      const response = await fetch(`/api/hints/${hint.id}`);

      if (response.status === 402) {
        const { paymentRequest } = await response.json();
        
        const transaction = new Transaction().add(
          ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5000 }),
          SystemProgram.transfer({
            fromPubkey: publicKey,
            toPubkey: new PublicKey(paymentRequest.recipient),
            lamports: Math.round(paymentRequest.amount * 1_000_000_000),
          })
        );

        const { context: { slot: minContextSlot } } = await connection.getLatestBlockhashAndContext('confirmed');

        const signature = await sendTransaction(transaction, connection, { minContextSlot });

        // Don't confirmTransaction client-side — the WebSocket proxy doesn't support it
        // and it causes TransactionExpiredBlockheightExceededError.
        // The server retry loop handles waiting for confirmation.

        const retryResponse = await fetch(`/api/hints/${hint.id}`, {
          headers: {
            'X-Payment-Signature': signature,
          },
        });

        if (retryResponse.ok) {
          const { content } = await retryResponse.json();
          setUnlockedContent(content);
          onUnlock(hint.id, content);
        } else {
          throw new Error('Payment verification failed.');
        }
      } else if (response.ok) {
        const { content } = await response.json();
        setUnlockedContent(content);
        onUnlock(hint.id, content);
      } else {
        throw new Error('Failed to fetch hint.');
      }
    } catch (error) {
      console.error('Unlock failed:', error);
      setError('That hint could not be opened. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const isUnlocked = unlockedContent !== null || !hint.isLocked;
  const price = `${hint.costSol} SOL`;

  return (
    <div className={`rounded-[var(--radius-card)] border p-4 transition-colors ${isUnlocked ? 'border-yellow bg-yellow-soft/60' : 'border-line bg-paper'}`}>
      <div className="flex items-center justify-between gap-3">
        <span className="label">Hint {index + 1}</span>
        <span className={`label ${isUnlocked ? '!text-gold' : ''}`}>{isUnlocked ? 'Open' : 'Locked'}</span>
      </div>
      <p className="mt-1 font-semibold">{hint.label}</p>
      {isUnlocked ? (
        <p className="mt-1 text-[15px]">{unlockedContent || hint.content}</p>
      ) : (
        <button
          onClick={handleUnlock}
          disabled={isLoading || disabled}
          className="btn btn-ghost w-full mt-3 !py-2 text-sm"
        >
          {isLoading ? 'Opening…' : (
            <>
              Open hint
              <span className="font-mono text-xs text-muted">{price}{pointCost ? ` · ${pointCost}` : ''}</span>
            </>
          )}
        </button>
      )}
      {error && <p className="mt-2 text-sm text-red">{error}</p>}
    </div>
  );
}
