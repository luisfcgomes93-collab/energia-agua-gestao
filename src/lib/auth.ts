import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'ea_session';

export type UserRole = 'GESTOR' | 'INQUILINO';

export interface SessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  tenantId: string | null;
  exp: number;
}

function getSecret(): string {
  return process.env.AUTH_SECRET || 'energia-agua-gestao-secret-2026-pt';
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return timingSafeEqual(keyBuf, derivedBuf);
}

function b64uEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function b64uDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signSession(payload: Omit<SessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 14): string {
  const full: SessionPayload = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = b64uEncode(JSON.stringify(full));
  const sig = createHmac('sha256', getSecret()).update(body).digest();
  return `${body}.${b64uEncode(sig)}`;
}

export function verifySession(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', getSecret()).update(body).digest();
  const actual = Buffer.from(
    sig.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (sig.length % 4)) % 4),
    'base64'
  );
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const parsed = JSON.parse(b64uDecode(body)) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(request: Request): SessionPayload | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (!match) return null;
  return verifySession(decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1)));
}

export function requireAuth(
  request: Request,
  allowedRoles?: UserRole[]
): { ok: true; session: SessionPayload } | { ok: false; response: NextResponse } {
  const session = getSessionFromRequest(request);
  if (!session) {
    return { ok: false, response: NextResponse.json({ error: 'Sessão não autenticada.' }, { status: 401 }) };
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return { ok: false, response: NextResponse.json({ error: 'Sem permissão para esta operação.' }, { status: 403 }) };
  }
  return { ok: true, session };
}
