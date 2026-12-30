import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { MAX_GUESSES, isArtistMatch } from '@/lib/answerMatch';
import { roundPoints } from '@/lib/daily';
import { dailyPlayer, openRound } from '@/lib/dailyPlayer';
import { loadDailyItems } from '@/lib/dailyState';
import { wrongGuessFeedback } from '@/lib/guessFeedback';

export const dynamic = 'force-dynamic';

// A guess on one of today's five. Each painting scores once per player per day.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const guess = typeof body.guess === 'string' ? body.guess.trim().slice(0, 200) : '';
  if (!guess) return NextResponse.json({ error: 'Type a guess first' }, { status: 400 });
  const p = await dailyPlayer(req, body.slot);
  if (!p.ok) return p.res;

  const painting = await prisma.painting.findUnique({ where: { id: p.paintingId } });
  if (!painting) return NextResponse.json({ error: 'Unknown painting' }, { status: 400 });

  const round = await openRound(p.wallet, p.paintingId, p.set.day);
  // Spend a guess only if one is left and the round is still open (race-safe).
  const spent = await prisma.gameRound.updateMany({
    where: { id: round.id, solved: false, guesses: { lt: MAX_GUESSES } },
    data: { guesses: { increment: 1 } },
  });
  if (spent.count === 0) {
    const item = (await loadDailyItems(p.set, p.wallet))[p.slot];
    return NextResponse.json({ correct: false, scored: false, message: 'This painting is finished for today.', item });
  }

  const correct = isArtistMatch(guess, painting.artist);
  let scored = false;
  let feedback: string | undefined;

  if (correct) {
    // Mark solved exactly once; only the request that flips it records the score.
    const solvedNow = await prisma.gameRound.updateMany({ where: { id: round.id, solved: false }, data: { solved: true } });
    if (solvedNow.count === 1) {
      const after = await prisma.gameRound.findUniqueOrThrow({ where: { id: round.id } });
      const hintsUsed = await prisma.hintUnlock.count({ where: { userId: p.wallet, paintingId: p.paintingId, periodStart: p.set.day } });
      // Count guesses made before this one, so duplicate submits racing it can't lower the score.
      const points = roundPoints({ guesses: Math.min(after.guesses, round.guesses + 1), sharpen: after.sharpen }, hintsUsed);
      await prisma.$transaction([
        prisma.gameRound.update({ where: { id: round.id }, data: { points } }),
        prisma.score.create({ data: { userId: p.wallet, paintingId: p.paintingId, mode: 'daily', points, hintsUsed } }),
      ]);
      scored = true;
    }
  } else {
    feedback = (await wrongGuessFeedback(guess, painting)).message;
  }

  const item = (await loadDailyItems(p.set, p.wallet))[p.slot];
  return NextResponse.json({ correct, scored, feedback, item });
}
