import { NextResponse } from 'next/server';

// Scores are no longer accepted from the browser. They are awarded by the server
// when a signed-in player solves a round: see /api/rounds.
export async function POST() {
  return NextResponse.json(
    { error: 'Scores are recorded by the server when you solve a round (POST /api/rounds).' },
    { status: 410 },
  );
}
