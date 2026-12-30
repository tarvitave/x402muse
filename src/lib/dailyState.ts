import prisma from './prisma';
import { MAX_GUESSES } from './answerMatch';
import { DailySetInfo, SHARP_LEVEL, pointsAvailable, revealOf, Reveal } from './daily';

// What one player sees of today's set. Answers and locked hint text only appear once a
// round is over; the image level is the most the player has unlocked.

export interface DailyItemState {
  slot: number;
  imageUrl: string;
  level: number;
  guessesLeft: number;
  sharpen: number;
  solved: boolean;
  done: boolean;
  points: number | null;
  available: number;
  hintsUsed: number;
  hints: { id: string; label: string; costSol: number; isLocked: boolean; content: string }[];
  reveal?: Reveal;
}

export async function loadDailyItems(set: DailySetInfo, wallet: string | null): Promise<DailyItemState[]> {
  const paintings = await prisma.painting.findMany({
    where: { id: { in: set.paintingIds } },
    include: { hints: { orderBy: { position: 'asc' } } },
  });
  const byId = new Map(paintings.map(p => [p.id, p]));

  const [rounds, unlocks] = wallet
    ? await Promise.all([
        prisma.gameRound.findMany({ where: { userId: wallet, periodStart: set.day, paintingId: { in: set.paintingIds } } }),
        prisma.hintUnlock.findMany({ where: { userId: wallet, periodStart: set.day, paintingId: { in: set.paintingIds } } }),
      ])
    : [[], []];
  const roundById = new Map(rounds.map(r => [r.paintingId, r]));
  const opened = new Set(unlocks.map(u => u.hintId));

  return set.paintingIds.flatMap((id, slot) => {
    const p = byId.get(id);
    if (!p) return [];
    const r = roundById.get(id);
    const guesses = r?.guesses ?? 0;
    const sharpen = r?.sharpen ?? 0;
    const solved = r?.solved ?? false;
    const done = solved || guesses >= MAX_GUESSES;
    const hintsUsed = p.hints.filter(h => opened.has(h.id)).length;
    const level = done ? SHARP_LEVEL : sharpen;
    return [{
      slot,
      imageUrl: `/api/daily/image?d=${set.number}&slot=${slot}&level=${level}`,
      level,
      guessesLeft: Math.max(0, MAX_GUESSES - guesses),
      sharpen,
      solved,
      done,
      points: r?.points ?? (done && !solved ? 0 : null),
      available: pointsAvailable({ guesses, sharpen }, hintsUsed),
      hintsUsed,
      hints: p.hints.map(h => {
        const open = opened.has(h.id) || done;
        return { id: h.id, label: h.label, costSol: h.costSol, isLocked: !open, content: open ? h.content : '' };
      }),
      ...(done ? { reveal: revealOf(p) } : {}),
    }];
  });
}
