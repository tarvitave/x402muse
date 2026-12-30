// Signed session tokens for admins and wallet players.
//
// A token is base64url(JSON payload) + "." + base64url(HMAC-SHA256), keyed with
// SESSION_SECRET. Uses Web Crypto only, so the same code runs in middleware (edge)
// and in route handlers (Node).

export const ADMIN_COOKIE = 'admin_session';
export const WALLET_COOKIE = 'wallet_session';

export const ADMIN_MAX_AGE = 60 * 60 * 24; // 1 day
export const WALLET_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export type SessionRole = 'admin' | 'wallet';

interface SessionPayload {
  role: SessionRole;
  sub: string;
  exp: number; // unix seconds
}

const encoder = new TextEncoder();

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters');
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(getSecret()) as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function createSessionToken(role: SessionRole, sub: string, maxAgeSeconds: number): Promise<string> {
  const payload: SessionPayload = { role, sub, exp: Math.floor(Date.now() / 1000) + maxAgeSeconds };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), encoder.encode(body) as BufferSource));
  return `${body}.${toBase64Url(sig)}`;
}

export async function verifySessionToken(token: string | undefined, role: SessionRole): Promise<string | null> {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(),
      fromBase64Url(sig) as BufferSource,
      encoder.encode(body) as BufferSource,
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as SessionPayload;
    if (payload.role !== role || typeof payload.sub !== 'string') return null;
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

// Works with NextRequest (has .cookies) and a plain Request (Cookie header only).
interface CookieRequest {
  headers: Headers;
  cookies?: { get(name: string): { value: string } | undefined };
}

function readCookie(req: CookieRequest, name: string): string | undefined {
  if (req.cookies) return req.cookies.get(name)?.value;
  const header = req.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

export async function getAdminSession(req: CookieRequest): Promise<string | null> {
  return verifySessionToken(readCookie(req, ADMIN_COOKIE), 'admin');
}

export async function getWalletSession(req: CookieRequest): Promise<string | null> {
  return verifySessionToken(readCookie(req, WALLET_COOKIE), 'wallet');
}

// Returns a 401 response when the request has no valid admin session, else null.
export async function requireAdmin(req: CookieRequest): Promise<Response | null> {
  if (await getAdminSession(req)) return null;
  return Response.json({ error: 'Unauthorized' }, { status: 401 });
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

// Constant-time string comparison for credentials.
export function safeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < Math.max(ab.length, bb.length); i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}
