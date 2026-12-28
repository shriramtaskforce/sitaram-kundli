/**
 * Server-side sessions, CSRF protection and role guards.
 * This module does NOT check passwords or OTPs: the portal's existing login must call
 * issueSession() after it has verified the person.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db';
import { secrets } from '../config';
import { hmac } from './crypto';

export type Role = 'guest' | 'user' | 'admin';
export interface Session { tokenHash: string; userId: string | null; role: Role; subject: string; csrf: string }

const COOKIE = 'seva_sid';
const HOURS: Record<Role, number> = { guest: 24, user: 24 * 7, admin: 8 };
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

const cookieValue = (req: Request) =>
  req.headers.cookie?.split(';').map(c => c.trim()).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

function build(token: string, userId: string | null, role: Role): Session {
  const { subjectKey } = secrets();
  const tokenHash = sha(token);
  return {
    tokenHash, userId, role,
    subject: hmac(userId ? `user:${userId}` : `guest:${tokenHash}`, subjectKey),
    csrf: hmac(`csrf:${token}`, subjectKey),
  };
}

/** Always creates a fresh token (no fixation). Pass null for a guest. */
export async function issueSession(res: Response, who: { id: string; role: 'user' | 'admin' } | null): Promise<Session> {
  const token = randomBytes(32).toString('base64url');
  const role: Role = who?.role ?? 'guest';
  const { cookieSecure, cookiePath } = secrets();
  await db().query('INSERT INTO kundli_session (token_hash, user_id, role, expires_at) VALUES ($1,$2,$3, now() + make_interval(hours => $4))',
    [sha(token), who?.id ?? null, role, HOURS[role]]);
  res.cookie(COOKIE, token, { httpOnly: true, secure: cookieSecure, sameSite: 'lax', path: cookiePath, maxAge: HOURS[role] * 3600_000 });
  return build(token, who?.id ?? null, role);
}

export async function readSession(req: Request): Promise<Session | null> {
  const token = cookieValue(req);
  if (!token || token.length > 64) return null;
  const { rows } = await db().query('SELECT user_id, role FROM kundli_session WHERE token_hash=$1 AND expires_at > now()', [sha(token)]);
  return rows[0] ? build(token, rows[0].user_id, rows[0].role) : null;
}

export async function endSession(req: Request, res: Response): Promise<void> {
  const token = cookieValue(req);
  if (token) await db().query('DELETE FROM kundli_session WHERE token_hash=$1', [sha(token)]);
  res.clearCookie(COOKIE, { path: secrets().cookiePath });
}

const deny = (res: Response, status: number, code: string) => { res.status(status).json({ error: { code } }); };

/** need: 'guest' = any session; 'user' = logged in; 'admin'. CSRF is checked on every non-GET. */
export const guard = (need: Role) => (req: Request, res: Response, next: NextFunction): void => {
  readSession(req).then(s => {
    if (!s) return deny(res, 401, 'session_required');
    if (need === 'user' && s.role === 'guest') return deny(res, 401, 'login_required');
    if (need === 'admin' && s.role !== 'admin') return deny(res, 403, 'forbidden');
    if (!['GET', 'HEAD'].includes(req.method)) {
      const sent = Buffer.from(req.get('x-csrf-token') ?? ''), want = Buffer.from(s.csrf);
      const origin = req.get('origin'), { publicOrigin } = secrets();
      if (sent.length !== want.length || !timingSafeEqual(sent, want) || (publicOrigin && origin && origin !== publicOrigin)) {
        return deny(res, 403, 'csrf_failed');
      }
    }
    res.locals.session = s;
    next();
  }).catch(next);
};

export const session = (res: Response): Session => res.locals.session as Session;
