import { z } from 'zod';

const isDate = (v: string) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); };
export const todayIst = (now = new Date()) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Decided on the server from the date of birth; the client's flag can only make it stricter. */
export function isMinor(date: string, today = todayIst()): boolean {
  const adultOn = `${Number(date.slice(0, 4)) + 18}${date.slice(4)}`;
  return today < adultOn;
}

export const birthSchema = z.object({
  name: z.string().trim().max(80).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => isDate(v) && v >= '1800-01-01' && v <= todayIst(), 'invalid_date'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  time_accuracy: z.enum(['exact', 'approximate', 'unknown']).default('exact'),
  place: z.object({
    place_id: z.string().max(64).optional(),
    label: z.string().trim().max(120).optional(),
    lat: z.number().min(-66).max(66),
    lon: z.number().min(-180).max(180),
    tz: z.string().max(64),
  }).strict(),
  fold: z.union([z.literal(0), z.literal(1)]).optional(),
  ayanamsha: z.enum(['lahiri', 'raman', 'kp']).default('lahiri'),
  consent: z.object({
    version: z.string().max(32),
    accepted: z.literal(true),
    is_minor: z.boolean(),
    guardian_confirmed: z.boolean().optional(),
  }).strict(),
  save: z.boolean().default(false),
}).strict()
  .refine(b => b.time_accuracy === 'unknown' || !!b.time, { path: ['time'], message: 'time_required' })
  .refine(b => !(b.consent.is_minor || isMinor(b.date)) || b.consent.guardian_confirmed === true,
    { path: ['consent', 'guardian_confirmed'], message: 'guardian_consent_required' })
  .transform(b => ({ ...b, minor: b.consent.is_minor || isMinor(b.date) }))
  .refine(b => !(b.minor && b.save), { path: ['save'], message: 'minor_not_saved' });

export type Birth = z.infer<typeof birthSchema>;

export function toCalcRequest(b: Birth) {
  return {
    date: b.date, time: b.time_accuracy === 'unknown' ? null : b.time, time_accuracy: b.time_accuracy,
    lat: b.place.lat, lon: b.place.lon, tz: b.place.tz, fold: b.fold ?? null, ayanamsha: b.ayanamsha,
  };
}
