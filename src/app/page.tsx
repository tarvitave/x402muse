'use client';

import dynamic from 'next/dynamic';

const DailyGame = dynamic(() => import('@/components/DailyGame'), {
  ssr: false,
  loading: () => <div className="max-w-6xl mx-auto px-4 pt-12 text-muted animate-pulse">Hanging today&apos;s paintings…</div>,
});

export default function Home() {
  return <DailyGame />;
}
