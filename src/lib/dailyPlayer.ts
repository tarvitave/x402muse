import { NextResponse } from 'next/server';
import prisma from './prisma';
import { getWalletSession } from './session';
import { getDailySet, DailySetInfo } from './daily';

// Shared checks for the daily routes that change a round: a signed-in wallet with a
// profile, today's set, and a valid slot in it.
export async function dailyPlayer(req: Request, slotValue: unknown): Promise<
  { ok: true; wallet: string; set: DailySetInfo; slot: number; paintingId: string } | { ok: false; res: NextResponse }
> {
  const wallet = await getWalletSession(req);
  if (!wallet) {
    return { ok: false, res: NextResponse.json({ error: 'Sign in with your wallet to play the daily five', needsSignIn: true }, { status: 401 }) };
  }
  const user = await prisma.user.findUnique({ where: { id: wallet }, select: { id: true } });
  if (!user) {
    return { ok: false, res: NextResponse.json({ error: 'Pick a player name to play the daily five', needsProfile: true }, { status: 403 }) };
  }
  const set = await getDailySet();
  if (!set) return { ok: false, res: NextResponse.json({ error: 'No daily set today' }, { status: 503 }) };
  const slot = typeof slotValue === 'number' && Number.isInteger(slotValue) ? slotValue : -1;
  const paintingId = set.paintingIds[slot];
  if (!paintingId) return { ok: false, res: NextResponse.json({ error: 'Unknown painting' }, { status: 400 }) };
  return { ok: true, wallet, set, slot, paintingId };
}

export async function openRound(wallet: string, paintingId: string, day: Date) {
  return prisma.gameRound.upsert({
    where: { userId_paintingId_periodStart: { userId: wallet, paintingId, periodStart: day } },
    update: {},
    create: { userId: wallet, paintingId, mode: 'daily', periodStart: day },
  });
}
