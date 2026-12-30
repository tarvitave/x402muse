import { NextResponse } from 'next/server';
import { listArtistNames } from '@/lib/publicItems';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ artists: await listArtistNames() }, {
    headers: { 'Cache-Control': 'public, max-age=600' },
  });
}
