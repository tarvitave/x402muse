import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getWalletSession } from '@/lib/session';

const MAX_NAME = 50;
const MAX_EMAIL = 254;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Anyone can see a player's name; only the player sees their email.
  const self = (await getWalletSession(req)) === id;
  return NextResponse.json({
    id: user.id,
    name: user.name,
    createdAt: user.createdAt,
    ...(self ? { email: user.email } : {}),
  });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const wallet = await getWalletSession(req);
  if (!wallet) {
    return NextResponse.json({ error: 'Sign in with your wallet first' }, { status: 401 });
  }
  if (wallet !== id) {
    return NextResponse.json({ error: 'You can only edit your own profile' }, { status: 403 });
  }

  let name: unknown, email: unknown;
  try {
    ({ name, email } = await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (typeof name !== 'string' || name.trim().length === 0) {
    return NextResponse.json({ error: 'name is required' }, { status: 400 });
  }
  const cleanName = name.trim().slice(0, MAX_NAME);
  const cleanEmail = typeof email === 'string' && email.trim() ? email.trim().slice(0, MAX_EMAIL) : null;

  const user = await prisma.user.upsert({
    where: { id },
    update: { name: cleanName, email: cleanEmail },
    create: { id, name: cleanName, email: cleanEmail },
  });
  return NextResponse.json({ id: user.id, name: user.name, email: user.email });
}
