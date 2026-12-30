import { NextResponse } from 'next/server';
import { listPublicItems } from '@/lib/publicItems';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await listPublicItems('painting'));
  } catch (error) {
    console.error('Error reading paintings from DB:', error);
    return NextResponse.json({ error: 'Failed to load data' }, { status: 500 });
  }
}
