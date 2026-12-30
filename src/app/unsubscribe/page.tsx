'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

function UnsubscribeContent() {
  const params = useSearchParams();
  const success = params.get('success') === '1';
  const error = params.get('error');

  return (
    <div className="min-h-screen bg-cream flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-paper border border-line rounded-[var(--radius-card)] p-8 text-center">
        {success ? (
          <>
            <div className="text-5xl mb-4">✓</div>
            <h1 className="text-xl font-bold text-ink mb-2">You&apos;ve been unsubscribed</h1>
            <p className="text-muted text-sm">
              You will no longer receive emails from this mailing list.
            </p>
          </>
        ) : error === 'invalid_token' ? (
          <>
            <div className="text-5xl mb-4">⚠️</div>
            <h1 className="text-xl font-bold text-ink mb-2">Link not found</h1>
            <p className="text-muted text-sm">
              This unsubscribe link is invalid or has already been used.
            </p>
          </>
        ) : error === 'missing_token' ? (
          <>
            <div className="text-5xl mb-4">⚠️</div>
            <h1 className="text-xl font-bold text-ink mb-2">Invalid link</h1>
            <p className="text-muted text-sm">
              The unsubscribe link is missing required information.
            </p>
          </>
        ) : (
          <>
            <div className="text-5xl mb-4">⚠️</div>
            <h1 className="text-xl font-bold text-ink mb-2">Something went wrong</h1>
            <p className="text-muted text-sm">
              Unable to process your unsubscribe request. Please try again later.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense>
      <UnsubscribeContent />
    </Suspense>
  );
}
