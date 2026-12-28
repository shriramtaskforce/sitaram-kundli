/** Fixed-window limiter, per process. Use a shared store if the portal runs more than one instance. */
import type { NextFunction, Request, Response } from 'express';

const windows = new Map<string, { count: number; reset: number }>();

export function take(key: string, max: number, windowSec: number, now = Date.now()): number {
  if (windows.size > 50_000) for (const [k, w] of windows) if (w.reset <= now) windows.delete(k);
  let w = windows.get(key);
  if (!w || w.reset <= now) windows.set(key, w = { count: 0, reset: now + windowSec * 1000 });
  w.count += 1;
  return w.count <= max ? 0 : Math.ceil((w.reset - now) / 1000);
}

export const resetLimits = () => windows.clear();

/** Limits by client IP and, when there is a session, by session too. */
export const limit = (name: string, max: number, windowSec = 60) => (req: Request, res: Response, next: NextFunction): void => {
  const keys = [`${name}:ip:${req.ip}`];
  if (res.locals.session) keys.push(`${name}:s:${res.locals.session.tokenHash}`);
  const wait = Math.max(...keys.map(k => take(k, max, windowSec)));
  if (wait) { res.set('retry-after', String(wait)).status(429).json({ error: { code: 'rate_limited' } }); return; }
  next();
};
