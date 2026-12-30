import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getWalletSession } from '@/lib/session';
import { DAILY_SIZE, MAX_POINTS, SHARP_LEVEL, getDailySet, playStreak } from '@/lib/daily';
import { MAX_GUESSES } from '@/lib/answerMatch';
import { loadDailyItems } from '@/lib/dailyState';

export const dynamic = 'force-dynamic';

// Today's five for this player: their rounds, opened hints, points and streak.
export async function GET(req: NextRequest) {
  const set = await getDailySet();
  if (!set) return NextResponse.json({ error: 'No daily set today' }, { status: 503 });

  const wallet = await getWalletSession(req);
  const user = wallet ? await prisma.user.findUnique({ where: { id: wallet }, select: { id: true } }) : null;
  const items = await loadDailyItems(set, wallet);

  return NextResponse.json({
    number: set.number,
    day: set.day.toISOString(),
    nextAt: new Date(set.day.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    rules: { size: DAILY_SIZE, maxGuesses: MAX_GUESSES, maxPoints: MAX_POINTS, sharpLevel: SHARP_LEVEL },
    signedIn: !!wallet,
    wallet,
    hasProfile: !!user,
    streak: wallet ? await playStreak(wallet, set.day) : 0,
    items,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
