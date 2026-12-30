import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getWalletSession } from '@/lib/session';
import { MAX_GUESSES, currentWeekStart, isCloseMatch } from '@/lib/answerMatch';

export const dynamic = 'force-dynamic';

type Mode = 'painting' | 'school';

function parseMode(value: unknown): Mode | null {
  return value === 'painting' || value === 'school' ? value : null;
}

async function loadItem(paintingId: string, mode: Mode) {
  const item = await prisma.painting.findFirst({
    where: { id: paintingId, active: true, category: mode },
  });
  if (!item) return null;
  // Painting mode asks for the artist, school mode for the school (stored as title).
  const answer = mode === 'school' ? item.title : item.artist;
  return { item, answer, reveal: { title: item.title, artist: item.artist, answer } };
}

async function hintsUsed(userId: string, paintingId: string, weekStart: Date) {
  return prisma.hintUnlock.count({ where: { userId, paintingId, weekStart } });
}

// Round state for the signed-in player, so a reload or revisit shows the truth.
export async function GET(req: NextRequest) {
  const paintingId = req.nextUrl.searchParams.get('paintingId') ?? '';
  const mode = parseMode(req.nextUrl.searchParams.get('mode'));
  if (!paintingId || !mode) return NextResponse.json({ error: 'paintingId and mode are required' }, { status: 400 });

  const wallet = await getWalletSession(req);
  if (!wallet) return NextResponse.json({ signedIn: false, guessesLeft: MAX_GUESSES, solved: false, unlockedHints: {} });

  const loaded = await loadItem(paintingId, mode);
  if (!loaded) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const weekStart = currentWeekStart();
  const [round, unlocks] = await Promise.all([
    prisma.gameRound.findUnique({ where: { userId_paintingId_weekStart: { userId: wallet, paintingId, weekStart } } }),
    prisma.hintUnlock.findMany({ where: { userId: wallet, paintingId, weekStart }, select: { hintId: true } }),
  ]);
  const hints = unlocks.length
    ? await prisma.hint.findMany({ where: { id: { in: unlocks.map(u => u.hintId) } }, select: { id: true, content: true } })
    : [];

  const guessesLeft = Math.max(0, MAX_GUESSES - (round?.guesses ?? 0));
  const solved = round?.solved ?? false;
  return NextResponse.json({
    signedIn: true,
    guessesLeft,
    solved,
    unlockedHints: Object.fromEntries(hints.map(h => [h.id, h.content])),
    ...(solved || guessesLeft === 0 ? { reveal: loaded.reveal } : {}),
  });
}

// Submit a guess. Signed-in players with a profile get a server-tracked round that
// can score once per painting per week; everyone else only learns right or wrong.
export async function POST(req: NextRequest) {
  let body: { paintingId?: unknown; mode?: unknown; guess?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const paintingId = typeof body.paintingId === 'string' ? body.paintingId : '';
  const mode = parseMode(body.mode);
  const guess = typeof body.guess === 'string' ? body.guess.trim().slice(0, 200) : '';
  if (!paintingId || !mode || !guess) {
    return NextResponse.json({ error: 'paintingId, mode and guess are required' }, { status: 400 });
  }

  const loaded = await loadItem(paintingId, mode);
  if (!loaded) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const correct = isCloseMatch(guess, loaded.answer);

  const wallet = await getWalletSession(req);
  if (!wallet) {
    // Practice play: no score, and the answer is only shown once guessed.
    return NextResponse.json({ correct, scored: false, signedIn: false, ...(correct ? { reveal: loaded.reveal } : {}) });
  }

  const user = await prisma.user.findUnique({ where: { id: wallet } });
  if (!user) {
    return NextResponse.json({ error: 'Create your player profile to score points', needsProfile: true }, { status: 403 });
  }

  const weekStart = currentWeekStart();
  const key = { userId_paintingId_weekStart: { userId: wallet, paintingId, weekStart } };
  const round = await prisma.gameRound.upsert({
    where: key,
    update: {},
    create: { userId: wallet, paintingId, mode, weekStart },
  });

  // Spend a guess only if one is left and the round is still open (race-safe).
  const spent = await prisma.gameRound.updateMany({
    where: { id: round.id, solved: false, guesses: { lt: MAX_GUESSES } },
    data: { guesses: { increment: 1 } },
  });
  if (spent.count === 0) {
    const fresh = await prisma.gameRound.findUnique({ where: { id: round.id } });
    return NextResponse.json({
      correct: false,
      scored: false,
      signedIn: true,
      done: true,
      solved: fresh?.solved ?? false,
      guessesLeft: Math.max(0, MAX_GUESSES - (fresh?.guesses ?? MAX_GUESSES)),
      message: fresh?.solved ? 'You already solved this one this week.' : 'No guesses left for this one this week.',
      reveal: loaded.reveal,
    });
  }

  const after = await prisma.gameRound.findUnique({ where: { id: round.id } });
  const guessesLeft = Math.max(0, MAX_GUESSES - (after?.guesses ?? MAX_GUESSES));

  if (!correct) {
    return NextResponse.json({
      correct: false,
      scored: false,
      signedIn: true,
      guessesLeft,
      done: guessesLeft === 0,
      ...(guessesLeft === 0 ? { reveal: loaded.reveal } : {}),
    });
  }

  // Mark solved exactly once; only the request that flips it records the score.
  const solvedNow = await prisma.gameRound.updateMany({
    where: { id: round.id, solved: false },
    data: { solved: true },
  });
  let points: number | undefined;
  if (solvedNow.count === 1) {
    const used = await hintsUsed(wallet, paintingId, weekStart);
    points = Math.max(1, 10 - used);
    await prisma.score.create({
      data: { userId: wallet, paintingId, mode, points, hintsUsed: used },
    });
  }

  return NextResponse.json({
    correct: true,
    scored: points !== undefined,
    points,
    signedIn: true,
    solved: true,
    guessesLeft,
    reveal: loaded.reveal,
  });
}
