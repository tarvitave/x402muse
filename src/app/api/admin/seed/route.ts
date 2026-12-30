import { NextResponse } from 'next/server';
import { seedPaintings } from '@/lib/seeder';
import { requireAdmin } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes for seeding

export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  try {
    console.log('Starting seed process...');
    const result = await seedPaintings();
    console.log('Seed complete:', result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Seeding failed:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: `Seeding failed: ${message}` }, { status: 500 });
  }
}