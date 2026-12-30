import { NextResponse } from 'next/server';
import { listPublicItems } from '@/lib/publicItems';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(await listPublicItems('school'));
  } catch (error) {
    console.error('Error reading schools from DB:', error);
    return NextResponse.json({ error: 'Failed to load data' }, { status: 500 });
  }
}
