'use client';

import dynamic from 'next/dynamic';
import { GameMode } from '@/lib/types';

// Practice pages (/painters, /school). The daily five lives on the home page.
const Game = dynamic(
  () => import('@/components/Game').then((m) => m.GameContent),
  {
    ssr: false,
    loading: () => <div className="max-w-6xl mx-auto px-4 pt-12 text-muted animate-pulse">Loading…</div>,
  }
);

export default function GamePage({ fixedMode }: { fixedMode: GameMode }) {
  return <Game mode={fixedMode} />;
}
