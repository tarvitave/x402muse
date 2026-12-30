import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { isArtistMatch, isCloseMatch } from '@/lib/answerMatch';
import { revealOf, todaysDailyIds } from '@/lib/daily';
import { wrongGuessFeedback } from '@/lib/guessFeedback';

export const dynamic = 'force-dynamic';

// Practice play. Nothing here scores: points only come from the daily five (/api/daily).
// Today's daily paintings are refused, so practice can't be used to look up their answers.

type Mode = 'painting' | 'school';

function parseMode(value: unknown): Mode | null {
  return value === 'painting' || value === 'school' ? value : null;
}

export async function POST(req: NextRequest) {
  let body: { paintingId?: unknown; mode?: unknown; guess?: unknown; giveUp?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const paintingId = typeof body.paintingId === 'string' ? body.paintingId : '';
  const mode = parseMode(body.mode);
  const giveUp = body.giveUp === true;
  const guess = typeof body.guess === 'string' ? body.guess.trim().slice(0, 200) : '';
  if (!paintingId || !mode || (!guess && !giveUp)) {
    return NextResponse.json({ error: 'paintingId, mode and guess are required' }, { status: 400 });
  }

  const item = await prisma.painting.findFirst({ where: { id: paintingId, active: true, category: mode } });
  if (!item || (mode === 'painting' && (await todaysDailyIds()).has(item.id))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Painting mode asks for the artist, school mode for the school (stored as title).
  const reveal = mode === 'school'
    ? { ...revealOf(item), answer: item.title }
    : revealOf(item);

  if (giveUp) return NextResponse.json({ correct: false, reveal });

  const correct = mode === 'school' ? isCloseMatch(guess, item.title) : isArtistMatch(guess, item.artist);
  if (correct) return NextResponse.json({ correct: true, reveal });

  const feedback = mode === 'painting'
    ? (await wrongGuessFeedback(guess, item)).message
    : 'Not this one. Try again.';
  return NextResponse.json({ correct: false, feedback });
}
