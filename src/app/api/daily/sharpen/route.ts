import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { MAX_GUESSES } from '@/lib/answerMatch';
import { SHARP_LEVEL } from '@/lib/daily';
import { dailyPlayer, openRound } from '@/lib/dailyPlayer';
import { loadDailyItems } from '@/lib/dailyState';

export const dynamic = 'force-dynamic';

// One step sharper, for one point. Counted on the server so the score can't skip it.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const p = await dailyPlayer(req, body.slot);
  if (!p.ok) return p.res;

  const round = await openRound(p.wallet, p.paintingId, p.set.day);
  const stepped = await prisma.gameRound.updateMany({
    where: { id: round.id, solved: false, guesses: { lt: MAX_GUESSES }, sharpen: { lt: SHARP_LEVEL } },
    data: { sharpen: { increment: 1 } },
  });
  const item = (await loadDailyItems(p.set, p.wallet))[p.slot];
  return NextResponse.json({ sharpened: stepped.count === 1, item });
}
