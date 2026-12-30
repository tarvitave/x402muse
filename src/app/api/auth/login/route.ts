import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE,
  ADMIN_MAX_AGE,
  createSessionToken,
  safeEqual,
  sessionCookieOptions,
} from '@/lib/session';

export async function POST(request: Request) {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    return NextResponse.json({ error: 'Admin credentials not configured' }, { status: 500 });
  }

  let email = '';
  let password = '';
  try {
    const body = await request.json();
    email = typeof body?.email === 'string' ? body.email : '';
    password = typeof body?.password === 'string' ? body.password : '';
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  // Evaluate both comparisons so timing does not reveal which one failed.
  const emailOk = safeEqual(email, adminEmail);
  const passwordOk = safeEqual(password, adminPassword);
  if (!(emailOk && passwordOk)) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(
    ADMIN_COOKIE,
    await createSessionToken('admin', adminEmail, ADMIN_MAX_AGE),
    sessionCookieOptions(ADMIN_MAX_AGE),
  );
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(ADMIN_COOKIE, '', sessionCookieOptions(0));
  return response;
}
