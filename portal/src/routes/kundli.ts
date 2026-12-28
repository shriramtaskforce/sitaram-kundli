/** Public API, mounted at /seva/api/v1 by the reverse proxy. */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { birthSchema, todayIst, toCalcRequest, type Birth } from '../validation';
import { calc, UpstreamError } from '../services/ephemerisClient';
import { PLACES_CREDIT, searchPlaces } from '../services/places';
import { endSession, guard, issueSession, readSession, session, type Session } from '../services/session';
import { limit } from '../services/rateLimit';
import { chartFor } from '../services/charts';
import { AppError, deleteMyData, deleteSaved, getSaved, listSaved, recordConsent, saveKundli, updateSaved } from '../services/records';
import { buildPdf, enqueue, getReport, readPdf } from '../services/reports';
import { signDownload, verifyDownload } from '../services/crypto';
import { secrets } from '../config';
import { advance, detectIntent, start, type Action, type State } from '../ramdut/kundliIntent';
import { db } from '../db';
import { admin } from './admin';

export const kundli = Router();

export const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

function parse(body: unknown): Birth {
  const r = birthSchema.safeParse(body);
  if (!r.success) throw Object.assign(new AppError(422, 'validation_error'), { fields: r.error.issues.map(i => i.path.join('.')) });
  return r.data;
}
const uuid = (v: string) => {
  if (!z.string().uuid().safeParse(v).success) throw new AppError(404, 'not_found');
  return v;
};
const noStore = (res: Response) => res.set('cache-control', 'no-store');
const sendPdf = (res: Response, pdf: Buffer) =>
  noStore(res).set({ 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="janma-kundli.pdf"', 'x-content-type-options': 'nosniff' }).send(pdf);

// --- session: a guest gets one here; the portal's own login calls issueSession() for users ---
kundli.get('/session', limit('session', 30), wrap(async (req, res) => {
  const s = await readSession(req) ?? await issueSession(res, null);
  noStore(res).json({ role: s.role, csrf_token: s.csrf });
}));
kundli.delete('/session', guard('guest'), wrap(async (req, res) => { await endSession(req, res); res.status(204).end(); }));

// --- calculate (guest or user) ---
async function calculate(s: Session, birth: Birth) {
  if (birth.save && !s.userId) throw new AppError(401, 'login_required');
  await recordConsent(s, birth);
  const chart = await chartFor(birth);
  const saved_id = birth.save ? await saveKundli(s, birth) : null;
  return { ...chart, saved_id, minor: birth.minor };
}

kundli.post('/kundli/chart', guard('guest'), limit('chart', 20), wrap(async (req, res) => {
  noStore(res).json(await calculate(session(res), parse(req.body)));
}));

kundli.post('/kundli/dasha', guard('guest'), limit('dasha', 20), wrap(async (req, res) => {
  const { depth = 2, ...rest } = req.body ?? {};
  if (![1, 2, 3].includes(depth)) throw new AppError(422, 'validation_error');
  const birth = parse(rest);
  await recordConsent(session(res), birth);
  noStore(res).json(await calc('/dasha', { body: { ...toCalcRequest(birth), depth } }));
}));

// --- saved charts (login required; every query is scoped to the owner) ---
kundli.get('/kundli/saved', guard('user'), wrap(async (_req, res) => {
  noStore(res).json({ items: await listSaved(session(res).userId!) });
}));
kundli.post('/kundli/saved', guard('user'), limit('save', 20), wrap(async (req, res) => {
  res.status(201).json({ id: await saveKundli(session(res), parse(req.body)) });
}));
kundli.get('/kundli/saved/:id', guard('user'), wrap(async (req, res) => {
  const { minor, save, ...birth } = await getSaved(session(res).userId!, uuid(req.params.id));
  noStore(res).json({ id: req.params.id, birth });
}));
kundli.put('/kundli/saved/:id', guard('user'), limit('save', 20), wrap(async (req, res) => {
  await updateSaved(session(res), uuid(req.params.id), parse(req.body));
  res.status(204).end();
}));
kundli.delete('/kundli/saved/:id', guard('user'), wrap(async (req, res) => {
  await deleteSaved(session(res), uuid(req.params.id));
  res.status(204).end();
}));
kundli.delete('/kundli/my-data', guard('guest'), limit('delete', 5), wrap(async (_req, res) => {
  noStore(res).json({ deleted: await deleteMyData(session(res)) });
}));

// --- PDF (free). Adults: queued and encrypted. Minors: streamed once, nothing stored. ---
let inline = 0; // caps concurrent Chromium instances for streamed reports
async function streamMinorPdf(res: Response, birth: Birth) {
  if (inline >= 2) throw new AppError(503, 'busy_try_again');
  inline += 1;
  try { sendPdf(res, await buildPdf(birth)); } finally { inline -= 1; }
}

kundli.post('/kundli/report', guard('guest'), limit('report', 5, 600), wrap(async (req, res) => {
  const birth = parse(req.body);
  await recordConsent(session(res), birth);
  if (birth.minor) return streamMinorPdf(res, birth);
  res.status(202).json(await enqueue(session(res), birth, req.get('idempotency-key')));
}));

kundli.get('/kundli/report/:id', guard('guest'), wrap(async (req, res) => {
  const s = session(res), id = uuid(req.params.id);
  const r = await getReport(s.subject, id);
  const body: Record<string, unknown> = { id, status: r.status, expires_at: r.expires_at };
  if (r.status === 'ready') {
    const expires = Math.min(Math.floor(Date.now() / 1000) + 600, Math.floor(r.expires_at.getTime() / 1000));
    body.download_url = `api/v1/kundli/report/${id}/download?token=${signDownload(id, expires, secrets().downloadKey)}`;
  }
  noStore(res).json(body);
}));

// Needs both the owner's session cookie and an unexpired signed token.
kundli.get('/kundli/report/:id/download', guard('guest'), limit('download', 20), wrap(async (req, res) => {
  const id = uuid(req.params.id);
  if (!verifyDownload(id, String(req.query.token ?? ''), secrets().downloadKey)) throw new AppError(403, 'link_expired');
  sendPdf(res, await readPdf(session(res).subject, id));
}));

// --- public data ---
async function panchangFor(q: Record<string, string>) {
  const { date = todayIst(), lat = '26.7922', lon = '82.1998', tz = 'Asia/Kolkata' } = q;
  return calc(`/panchang?${new URLSearchParams({ date, lat, lon, tz })}`, { method: 'GET' });
}
kundli.get('/panchang', limit('panchang', 60), wrap(async (req, res) => {
  const data = await panchangFor(req.query as Record<string, string>);
  const etag = `"${createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)}"`;
  res.set({ 'cache-control': 'public, max-age=3600', etag });
  if (req.get('if-none-match') === etag) return res.status(304).end();
  res.json(data);
}));

// Footer and PDF credit line. The ephemeris service owns the licence configuration.
kundli.get('/attribution', limit('attribution', 120), wrap(async (_req, res) => {
  res.set('cache-control', 'public, max-age=300').json(await calc('/attribution', { method: 'GET' }));
}));

kundli.get('/places/search', limit('places', 60), wrap(async (req, res) => {
  res.set('cache-control', 'public, max-age=3600').json({ results: searchPlaces(String(req.query.q ?? '')), credit: PLACES_CREDIT });
}));

// --- Ramdut: state lives on the server; the client sends only the message text ---
const chats = new Map<string, { state: State; until: number }>();
export const resetChats = () => chats.clear();

function birthFromState(state: State, save = false): Birth {
  const s = state.slots;
  return parse({
    name: s.name, date: s.date, time: s.time ?? null, time_accuracy: s.time_accuracy ?? 'exact',
    place: s.place, save,
    consent: { version: '2026-12-v1', accepted: true, is_minor: !!state.is_minor, guardian_confirmed: !!state.guardian },
  });
}

async function act(action: Action, state: State, s: Session): Promise<Record<string, unknown>> {
  switch (action) {
    case 'panchang': return { panchang: await panchangFor({}) };
    case 'delete': return { deleted: await deleteMyData(s) };
    case 'calculate': return { chart: await calculate(s, birthFromState(state)) };
    case 'save':
      if (!s.userId) return { login_required: true };
      return { saved_id: await saveKundli(s, birthFromState(state)) };
    case 'dasha': {
      const birth = birthFromState(state);
      if (birth.time_accuracy === 'unknown') return { unavailable: 'time_required' };
      return { dasha: await calc('/dasha', { body: { ...toCalcRequest(birth), depth: 2 } }) };
    }
    case 'pdf': {
      const birth = birthFromState(state);
      // The web client posts this body to /kundli/report, so one code path handles PDFs.
      const { minor, ...body } = birth;
      return { report_request: body };
    }
  }
}

kundli.post('/ramdut/kundli', guard('guest'), limit('ramdut', 40), wrap(async (req, res) => {
  const message = z.string().min(1).max(200).safeParse(req.body?.message);
  if (!message.success) throw new AppError(422, 'validation_error');
  const s = session(res), now = Date.now();
  for (const [k, v] of chats) if (v.until <= now) chats.delete(k);
  const prior = chats.get(s.tokenHash)?.state;
  const intent = detectIntent(message.data);
  let reply = prior ? advance(prior, message.data, searchPlaces)
    : intent === 'panchang.today' || intent === 'kundli.delete_my_data' ? advance(start().state, message.data, searchPlaces)
    : start();
  let data: Record<string, unknown> = {};
  try {
    if (reply.action) data = await act(reply.action, reply.state, s);
  } catch (e) {
    if (!(e instanceof UpstreamError)) throw e;
    // Keep the previous step so that the same message can simply be sent again.
    return noStore(res).json({ text: 'अभी गणना नहीं हो पा रही, थोड़ी देर में कोशिश करें · Cannot calculate just now; please try again shortly.',
      buttons: [message.data], step: prior?.step ?? reply.state.step, action: null });
  }
  chats.set(s.tokenHash, { state: reply.state, until: now + 15 * 60_000 });
  if (reply.action === 'delete') chats.delete(s.tokenHash);
  if (data.login_required) reply = { ...reply, text: 'सहेजने के लिए लॉग-इन करें · Please log in to save' };
  noStore(res).json({ text: reply.text, buttons: reply.buttons ?? [], step: reply.state.step, action: reply.action ?? null, ...data });
}));

kundli.use('/admin', admin);

kundli.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof UpstreamError) return res.status(err.status).json({ error: { code: err.code } });
  if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, fields: (err as any).fields } });
  console.error('kundli_error', (err as Error).name); // never log request bodies
  return res.status(500).json({ error: { code: 'internal_error' } });
});
