import prisma from './prisma';
import { currentDayStart } from './answerMatch';

// The daily game: the same five paintings for everyone on a UTC day.

export const DAILY_SIZE = 5;
/** Image levels 0 (most blurred) to SHARP_LEVEL (sharp). Each step up costs a point. */
export const SHARP_LEVEL = 3;
export const MAX_POINTS = 10;
/** Paintings used in this many recent days are not picked again if the pool allows it. */
const NO_REPEAT_DAYS = 30;
/** Day 1 of the daily game. */
const EPOCH = Date.UTC(2026, 11, 30);
const DAY_MS = 24 * 60 * 60 * 1000;

export function dailyNumber(day: Date): number {
  return Math.floor((day.getTime() - EPOCH) / DAY_MS) + 1;
}

/** Points for a solved round: every clue costs one, and a solve is always worth at least 1. */
export function roundPoints(r: { guesses: number; sharpen: number }, hintsUsed: number): number {
  const wrongGuesses = Math.max(0, r.guesses - 1);
  return Math.max(1, MAX_POINTS - wrongGuesses - r.sharpen - hintsUsed);
}

/** What a solve would be worth right now, shown to the player before they guess. */
export function pointsAvailable(r: { guesses: number; sharpen: number }, hintsUsed: number): number {
  return Math.max(1, MAX_POINTS - r.guesses - r.sharpen - hintsUsed);
}

// Small seeded generator so two servers (or two requests) pick the same set for a day.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface DailySetInfo {
  day: Date;
  number: number;
  paintingIds: string[];
}

/** Today's set, chosen on first use and then fixed, so it never changes during the day. */
export async function getDailySet(now = new Date()): Promise<DailySetInfo | null> {
  const day = currentDayStart(now);
  const existing = await prisma.dailySet.findUnique({ where: { day } });
  if (existing) return { day, number: existing.number, paintingIds: JSON.parse(existing.paintingIds) };

  const pool = await prisma.painting.findMany({
    where: { active: true, category: 'painting' },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  if (pool.length < DAILY_SIZE) return null;

  const recent = await prisma.dailySet.findMany({
    where: { day: { gte: new Date(day.getTime() - NO_REPEAT_DAYS * DAY_MS) } },
    select: { paintingIds: true },
  });
  const used = new Set(recent.flatMap(r => JSON.parse(r.paintingIds) as string[]));
  const fresh = pool.filter(p => !used.has(p.id));
  const candidates = (fresh.length >= DAILY_SIZE ? fresh : pool).map(p => p.id);
  const number = dailyNumber(day);
  const paintingIds = seededShuffle(candidates, number * 7919).slice(0, DAILY_SIZE);

  try {
    await prisma.dailySet.create({ data: { day, number, paintingIds: JSON.stringify(paintingIds) } });
    return { day, number, paintingIds };
  } catch {
    // Another request created it first: use that one.
    const row = await prisma.dailySet.findUnique({ where: { day } });
    return row ? { day, number: row.number, paintingIds: JSON.parse(row.paintingIds) } : null;
  }
}

/** Ids in today's set, kept out of practice mode so practice can't reveal today's answers. */
export async function todaysDailyIds(): Promise<Set<string>> {
  const set = await getDailySet();
  return new Set(set?.paintingIds ?? []);
}

/** Consecutive days played, counting back from today (or yesterday, if today isn't started). */
export async function playStreak(userId: string, today: Date): Promise<number> {
  const rows = await prisma.gameRound.findMany({
    where: { userId, mode: 'daily' },
    select: { periodStart: true },
    distinct: ['periodStart'],
    orderBy: { periodStart: 'desc' },
    take: 400,
  });
  const days = new Set(rows.map(r => r.periodStart.getTime()));
  let cursor = days.has(today.getTime()) ? today.getTime() : today.getTime() - DAY_MS;
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor -= DAY_MS;
  }
  return streak;
}

export interface Reveal {
  title: string;
  artist: string;
  answer: string;
  dateDisplay: string | null;
  medium: string | null;
  style: string | null;
  nationality: string | null;
  lifespan: string | null;
  museumUrl: string | null;
}

export function revealOf(p: {
  title: string; artist: string; dateDisplay: string | null; medium: string | null; style: string | null;
  nationality: string | null; lifespan: string | null; museumUrl: string | null;
}): Reveal {
  return {
    title: p.title, artist: p.artist, answer: p.artist, dateDisplay: p.dateDisplay, medium: p.medium,
    style: p.style, nationality: p.nationality, lifespan: p.lifespan, museumUrl: p.museumUrl,
  };
}
