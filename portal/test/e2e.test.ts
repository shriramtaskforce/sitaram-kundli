/**
 * End to end against a real PostgreSQL (DATABASE_URL, empty database), a running ephemeris
 * service (EPHEMERIS_URL) and Chromium. Uses synthetic birth data only.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import type { Server } from 'node:http';
import { app } from '../src/server';
import { db, closeDb } from '../src/db';
import { migrate } from '../src/migrate';
import { issueSession } from '../src/services/session';
import { cleanup, runOneJob } from '../src/services/reports';
import { resetLimits } from '../src/services/rateLimit';

let base = '', server: Server, reportDir = '';

before(async () => {
  reportDir = await mkdtemp(join(tmpdir(), 'reports-'));
  Object.assign(process.env, {
    FIELD_KEY_1: randomBytes(32).toString('base64'), SUBJECT_HMAC_KEY: randomBytes(32).toString('base64'),
    DOWNLOAD_SIGNING_KEY: randomBytes(32).toString('base64'), REPORT_DIR: reportDir, COOKIE_SECURE: 'false',
    EPHEMERIS_TIMEOUT_MS: '10000',
  });
  await migrate();
  // Test-only login stand-in. The real portal calls issueSession() after its own login.
  const host = express();
  host.post('/test-login/:id/:role', (req, res, next) => {
    issueSession(res, { id: req.params.id, role: req.params.role as 'user' | 'admin' }).then(s => res.json({ csrf_token: s.csrf })).catch(next);
  });
  host.use(app);
  server = host.listen(0);
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
after(async () => { server.close(); await closeDb(); });

async function client(who?: [string, 'user' | 'admin']) {
  let cookie = '', csrf = '';
  const raw = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf, ...headers } });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') ?? '';
    const data: any = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers, setCookie: set };
  };
  const first = who ? await raw('POST', `/test-login/${who[0]}/${who[1]}`) : await raw('GET', '/api/v1/session');
  csrf = first.data.csrf_token;
  return { call: (m: string, p: string, b?: unknown, h?: Record<string, string>) => raw(m, `/api/v1${p}`, b, h), first, noCsrf: () => { csrf = ''; } };
}

const birth = (extra: Record<string, unknown> = {}) => ({
  name: 'परीक्षण', date: '1985-05-23', time: '05:00', time_accuracy: 'exact',
  place: { label: 'लखनऊ', lat: 26.8467, lon: 80.9462, tz: 'Asia/Kolkata' },
  consent: { version: '2026-12-v1', accepted: true, is_minor: false }, ...extra,
});
const child = () => birth({ date: '2018-03-04', consent: { version: '2026-12-v1', accepted: true, is_minor: true, guardian_confirmed: true } });
const count = async (table: string) => (await db().query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

test('session cookie, CSRF and guest calculation', async () => {
  const anon = await fetch(`${base}/api/v1/kundli/chart`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(birth()) });
  assert.equal(anon.status, 401);
  const g = await client();
  assert.match(g.first.setCookie!, /HttpOnly/);
  assert.match(g.first.setCookie!, /SameSite=Lax/);
  const r = await g.call('POST', '/kundli/chart', birth());
  assert.equal(r.status, 200);
  assert.equal(r.data.lagna.rashi.key, 'vrishabha');
  assert.equal(r.data.saved_id, null);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await g.call('POST', '/kundli/chart', birth({ save: true }))).data.error.code, 'login_required');
  assert.equal((await g.call('GET', '/kundli/saved')).status, 401);
  assert.equal((await g.call('POST', '/kundli/chart', birth({ consent: { version: 'old', accepted: true, is_minor: false } }))).data.error.code, 'consent_version_outdated');
  assert.equal((await g.call('POST', '/kundli/chart', birth(), { origin: 'https://evil.example' })).status, 200); // PUBLIC_ORIGIN unset
  process.env.PUBLIC_ORIGIN = 'https://sitarampathshala.com';
  assert.equal((await g.call('POST', '/kundli/chart', birth(), { origin: 'https://evil.example' })).status, 403);
  delete process.env.PUBLIC_ORIGIN;
  g.noCsrf();
  assert.equal((await g.call('POST', '/kundli/chart', birth())).data.error.code, 'csrf_failed');
  assert.equal(await count('saved_kundli'), 0);
});

test('malformed JSON is refused without echoing it', async () => {
  const r = await fetch(`${base}/api/v1/kundli/chart`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"date":"1985-05-23",' });
  assert.equal(r.status, 400);
  assert.equal(await r.text(), '{"error":{"code":"bad_request"}}');
});

test('saved CRUD is encrypted and scoped to its owner', async () => {
  const a = await client(['user-a', 'user']), b = await client(['user-b', 'user']);
  const made = await a.call('POST', '/kundli/saved', birth());
  assert.equal(made.status, 201);
  const id = made.data.id;
  const raw = (await db().query('SELECT birth_enc FROM saved_kundli WHERE id=$1', [id])).rows[0].birth_enc as Buffer;
  assert.ok(!raw.includes('1985') && !raw.includes('परीक्षण'));
  assert.equal((await a.call('GET', '/kundli/saved')).data.items[0].name, 'परीक्षण');
  assert.equal((await b.call('GET', '/kundli/saved')).data.items.length, 0);
  for (const [method, body] of [['GET'], ['PUT', birth()], ['DELETE']] as const) {
    assert.equal((await b.call(method, `/kundli/saved/${id}`, body)).status, 404, method);
  }
  assert.equal((await a.call('PUT', `/kundli/saved/${id}`, birth({ time: '06:00' }))).status, 204);
  assert.equal((await a.call('GET', `/kundli/saved/${id}`)).data.birth.time, '06:00');
  assert.equal((await a.call('GET', '/kundli/saved/not-a-uuid')).status, 404);
  assert.equal((await a.call('DELETE', `/kundli/saved/${id}`)).status, 204);
  assert.equal((await a.call('POST', '/kundli/chart', birth({ save: true }))).data.saved_id.length, 36);
});

test('minors: guardian declaration required, nothing stored', async () => {
  const u = await client(['user-m', 'user']);
  const saved = await count('saved_kundli'), reports = await count('kundli_report');
  const noGuardian = await u.call('POST', '/kundli/chart', birth({ date: '2018-03-04' }));
  assert.equal(noGuardian.status, 422);
  assert.equal((await u.call('POST', '/kundli/saved', child())).data.error.code, 'minor_not_saved');
  assert.equal((await u.call('POST', '/kundli/chart', child())).status, 200);
  const pdf = await u.call('POST', '/kundli/report', child());
  assert.equal(pdf.status, 200);
  assert.equal(pdf.data.subarray(0, 4).toString(), '%PDF');
  assert.equal(await count('saved_kundli'), saved);
  assert.equal(await count('kundli_report'), reports);
  assert.deepEqual(await readdir(reportDir), []);
  assert.ok((await db().query('SELECT 1 FROM kundli_consent WHERE is_minor AND guardian_declared')).rowCount);
});

test('PDF queue, signed download, ownership and expiry', async () => {
  const g = await client(), other = await client();
  const q = await g.call('POST', '/kundli/report', birth(), { 'idempotency-key': 'k1' });
  assert.equal(q.status, 202);
  assert.equal((await g.call('POST', '/kundli/report', birth(), { 'idempotency-key': 'k1' })).data.id, q.data.id);
  assert.equal(await runOneJob(), true);
  assert.equal(await runOneJob(), false);
  const status = await g.call('GET', `/kundli/report/${q.data.id}`);
  assert.equal(status.data.status, 'ready');
  const url = '/' + status.data.download_url.replace('api/v1/', '');
  const file = await g.call('GET', url);
  assert.equal(file.status, 200);
  assert.equal(file.data.subarray(0, 4).toString(), '%PDF');
  if (process.env.KEEP_PDF) (await import('node:fs')).writeFileSync(process.env.KEEP_PDF, file.data);
  const [stored] = await readdir(reportDir);
  assert.notEqual((await readFile(join(reportDir, stored))).subarray(0, 4).toString(), '%PDF'); // encrypted at rest
  assert.equal((await other.call('GET', url)).status, 404);
  assert.equal((await other.call('GET', `/kundli/report/${q.data.id}`)).status, 404);
  assert.equal((await g.call('GET', `/kundli/report/${q.data.id}/download?token=1.bad`)).status, 403);
  await db().query('UPDATE kundli_report SET expires_at = now() - interval \'1 second\' WHERE id=$1', [q.data.id]);
  assert.equal((await g.call('GET', url)).status, 410);
  // Asking again after expiry queues a fresh job instead of returning the dead one.
  assert.equal((await g.call('POST', '/kundli/report', birth(), { 'idempotency-key': 'k1' })).data.status, 'queued');
  await db().query('UPDATE kundli_report SET expires_at = now() - interval \'1 second\' WHERE id=$1', [q.data.id]);
  await cleanup();
  for (const name of await readdir(reportDir)) await (await import('node:fs/promises')).unlink(join(reportDir, name));
});

test('delete my data removes charts, reports and files', async () => {
  const u = await client(['user-d', 'user']);
  await u.call('POST', '/kundli/saved', birth());
  const q = await u.call('POST', '/kundli/report', birth());
  await runOneJob();
  assert.equal((await readdir(reportDir)).length, 1);
  const r = await u.call('DELETE', '/kundli/my-data');
  assert.deepEqual(r.data.deleted, { saved: 1, reports: 1 });
  assert.deepEqual(await readdir(reportDir), []);
  assert.equal((await u.call('GET', `/kundli/report/${q.data.id}`)).status, 404);
});

test('admin list is role guarded and carries no birth data', async () => {
  const u = await client(['user-z', 'user']), admin = await client(['boss', 'admin']);
  await u.call('POST', '/kundli/saved', birth());
  assert.equal((await u.call('GET', '/admin/kundli')).status, 403);
  const r = await admin.call('GET', '/admin/kundli');
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length >= 1);
  assert.doesNotMatch(JSON.stringify(r.data), /1985|परीक्षण|26\.84/);
  assert.ok((await db().query("SELECT 1 FROM kundli_audit WHERE action='admin_list_viewed'")).rowCount);
});

test('Ramdut flow: calculate, dasha, save prompt, delete', async () => {
  resetLimits();
  const g = await client();
  const say = async (message: string) => (await g.call('POST', '/ramdut/kundli', { message })).data;
  let r = await say('meri kundli banao');
  for (const m of ['सहमत हूँ', 'Skip', '23-05-1985', '5:00 AM', 'Lucknow']) r = await say(m);
  r = await say(r.buttons[0]);
  r = await say('कुंडली बनाएँ');
  assert.equal(r.action, 'calculate');
  assert.equal(r.chart.lagna.rashi.key, 'vrishabha');
  assert.ok((await say('meri dasha batao')).dasha.maha.length);
  assert.equal((await say('Save')).login_required, true);
  assert.equal((await say('PDF report')).report_request.date, '1985-05-23');
  assert.ok((await say('aaj ka panchang')).panchang);
  r = await say('mera data hatao');
  assert.equal(r.step, 'delete_confirm');
  assert.ok((await say('हाँ')).deleted);
});

test('Ramdut says so when calculation is down, and keeps the step', async () => {
  resetLimits();
  const g = await client();
  const say = async (message: string) => (await g.call('POST', '/ramdut/kundli', { message })).data;
  await say('kundli');
  let r: any;
  for (const m of ['सहमत हूँ', 'Skip', '24-05-1985', '5:00 AM', 'Lucknow']) r = await say(m);
  await say(r.buttons[0]);
  const url = process.env.EPHEMERIS_URL;
  process.env.EPHEMERIS_URL = 'http://127.0.0.1:1';
  r = await say('कुंडली बनाएँ');
  process.env.EPHEMERIS_URL = url;
  assert.equal(r.step, 'confirm');
  assert.match(r.text, /try again/);
  assert.equal((await say('कुंडली बनाएँ')).action, 'calculate');
});

test('rate limit returns 429 with retry-after', async () => {
  resetLimits();
  const g = await client();
  let last: any;
  for (let i = 0; i < 6; i++) last = await g.call('DELETE', '/kundli/my-data');
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
});
