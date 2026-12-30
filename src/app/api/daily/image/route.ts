import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import prisma from '@/lib/prisma';
import { getWalletSession } from '@/lib/session';
import { MAX_GUESSES } from '@/lib/answerMatch';
import { SHARP_LEVEL, getDailySet } from '@/lib/daily';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Daily images are blurred here, not in the browser, and addressed by slot rather than
// painting id: the page never holds the sharp picture or the museum id until the round
// is over. Blur strength per level, as a Gaussian sigma on the 843px-wide original.
const SIGMA = [26, 13, 5.5];
const CACHE_DIR = path.join(os.tmpdir(), 'muse-daily-images');

async function render(file: string, level: number, cacheKey: string): Promise<Buffer> {
  const cached = path.join(CACHE_DIR, `${cacheKey}.jpg`);
  const hit = await fs.readFile(cached).catch(() => null);
  if (hit) return hit;
  let img = sharp(file).resize({ width: 843, withoutEnlargement: true });
  if (level < SHARP_LEVEL) img = img.blur(SIGMA[level]);
  const out = await img.jpeg({ quality: level < SHARP_LEVEL ? 70 : 85 }).toBuffer(); // metadata is dropped
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(cached, out).catch(() => {});
  return out;
}

export async function GET(req: NextRequest) {
  const slot = Number(req.nextUrl.searchParams.get('slot'));
  const level = Number(req.nextUrl.searchParams.get('level'));
  if (!Number.isInteger(slot) || !Number.isInteger(level) || level < 0 || level > SHARP_LEVEL) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const set = await getDailySet();
  const paintingId = set?.paintingIds[slot];
  if (!set || !paintingId) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Anyone may see the most blurred level; sharper ones need a round that reached them.
  let allowed = 0;
  const wallet = await getWalletSession(req);
  if (wallet) {
    const round = await prisma.gameRound.findUnique({
      where: { userId_paintingId_periodStart: { userId: wallet, paintingId, periodStart: set.day } },
    });
    if (round) allowed = round.solved || round.guesses >= MAX_GUESSES ? SHARP_LEVEL : round.sharpen;
  }
  if (level > allowed) return NextResponse.json({ error: 'Sharpen first' }, { status: 403 });

  const painting = await prisma.painting.findUnique({ where: { id: paintingId }, select: { imageUrl: true } });
  const publicDir = path.join(process.cwd(), 'public');
  const file = painting && path.join(publicDir, painting.imageUrl);
  if (!file || !file.startsWith(publicDir + path.sep)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  try {
    const body = await render(file, level, `${set.number}-${slot}-${level}`);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        'Content-Type': 'image/jpeg',
        // Private: a sharp image is only for the player who earned it.
        'Cache-Control': 'private, max-age=86400',
      },
    });
  } catch (e) {
    console.error('daily image failed', e);
    return NextResponse.json({ error: 'Image unavailable' }, { status: 500 });
  }
}
