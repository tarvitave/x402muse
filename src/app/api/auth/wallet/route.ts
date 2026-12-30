import { NextRequest, NextResponse } from 'next/server';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import {
  WALLET_COOKIE,
  WALLET_MAX_AGE,
  createSessionToken,
  getWalletSession,
  sessionCookieOptions,
} from '@/lib/session';
import { WALLET_AUTH_MAX_AGE_MS, buildWalletAuthMessage } from '@/lib/walletAuthMessage';

// Who is signed in (the wallet this browser has proven it controls).
export async function GET(req: NextRequest) {
  const wallet = await getWalletSession(req);
  if (!wallet) return NextResponse.json({ wallet: null }, { status: 401 });
  return NextResponse.json({ wallet });
}

// Sign in: the wallet signs buildWalletAuthMessage(wallet, issuedAt).
export async function POST(req: NextRequest) {
  let wallet: unknown, issuedAt: unknown, signature: unknown;
  try {
    ({ wallet, issuedAt, signature } = await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (typeof wallet !== 'string' || typeof issuedAt !== 'string' || typeof signature !== 'string') {
    return NextResponse.json({ error: 'wallet, issuedAt and signature are required' }, { status: 400 });
  }

  const issuedMs = Date.parse(issuedAt);
  if (Number.isNaN(issuedMs) || Math.abs(Date.now() - issuedMs) > WALLET_AUTH_MAX_AGE_MS) {
    return NextResponse.json({ error: 'Sign-in message expired, please try again' }, { status: 401 });
  }

  let verified = false;
  try {
    const publicKey = bs58.decode(wallet);
    const sig = Uint8Array.from(Buffer.from(signature, 'base64'));
    const message = new TextEncoder().encode(buildWalletAuthMessage(wallet, issuedAt));
    verified = publicKey.length === 32 && sig.length === 64 && nacl.sign.detached.verify(message, sig, publicKey);
  } catch {
    verified = false;
  }
  if (!verified) {
    return NextResponse.json({ error: 'Invalid wallet signature' }, { status: 401 });
  }

  const response = NextResponse.json({ wallet });
  response.cookies.set(
    WALLET_COOKIE,
    await createSessionToken('wallet', wallet, WALLET_MAX_AGE),
    sessionCookieOptions(WALLET_MAX_AGE),
  );
  return response;
}

// Sign out.
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(WALLET_COOKIE, '', sessionCookieOptions(0));
  return response;
}
