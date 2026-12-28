import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, start, detectIntent, parseDate, parseTime } from '../src/ramdut/kundliIntent';
import { searchPlaces } from '../src/services/places';
import { take } from '../src/services/rateLimit';
import { TtlCache } from '../src/services/cache';
import { birthSchema, isMinor } from '../src/validation';
import { encrypt, decrypt, signDownload, verifyDownload } from '../src/services/crypto';
import { renderChart } from '../../shared/chart-svg';
import { randomBytes } from 'node:crypto';
import { reportHtml } from '../src/pdf/template';

test('intents', () => {
  assert.equal(detectIntent('meri kundli banao'), 'kundli.create');
  assert.equal(detectIntent('aaj ka panchang'), 'panchang.today');
  assert.equal(detectIntent('meri dasha batao'), 'kundli.dasha');
  assert.equal(detectIntent('kundli ki PDF bhejo'), 'kundli.report_pdf');
  assert.equal(detectIntent('mera data hatao'), 'kundli.delete_my_data');
});

test('date and time parsing', () => {
  assert.equal(parseDate('23-05-1985'), '1985-05-23');
  assert.equal(parseDate('31-02-1985'), null);
  assert.equal(parseTime('5:00 AM'), '05:00');
  assert.equal(parseTime('17:30'), '17:30');
  assert.equal(parseTime('5:00'), null);
});

test('full slot flow', () => {
  let r = start();
  for (const msg of ['सहमत हूँ', 'Skip', '23-05-1985', '5:00 AM', 'Lucknow', 'लखनऊ, Uttar Pradesh', 'कुंडली बनाएँ']) {
    r = advance(r.state, msg, searchPlaces);
  }
  assert.equal(r.state.step, 'done');
  assert.equal(r.state.slots.place?.place_id, 'in-lucknow');
  assert.equal(r.action, 'calculate');
});

test('crisis message stops the flow', () => {
  assert.equal(advance(start().state, 'mujhe jeena nahi hai', searchPlaces).state.step, 'handoff');
});

test('minor needs guardian consent', () => {
  const body = { date: '2015-01-01', time: '10:00', place: { lat: 26.8, lon: 80.9, tz: 'Asia/Kolkata' }, consent: { version: 'v1', accepted: true, is_minor: true } };
  assert.equal(birthSchema.safeParse(body).success, false);
});

test('encryption and signed links', () => {
  const key = randomBytes(32);
  assert.equal(decrypt(encrypt('जन्म', key, 'row-1'), key, 'row-1'), 'जन्म');
  assert.throws(() => decrypt(encrypt('x', key, 'row-1'), key, 'row-2'));
  const t = signDownload('r1', 2000, 's');
  assert.ok(verifyDownload('r1', t, 's', 1999));
  assert.ok(!verifyDownload('r1', t, 's', 2001));
  assert.ok(!verifyDownload('r2', t, 's', 1999));
});

test('svg renders 12 houses in both styles', () => {
  const model = { reference: 'lagna' as const, houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, rashi_index: (1 + i) % 12, grahas: i === 0 ? ['sun', 'mars'] : [] })) };
  for (const s of ['north', 'south'] as const) assert.match(renderChart(model, s), /<svg[\s\S]*सू मं/);
});

test('report carries the configured credit line, escaped', () => {
  const m = { houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, rashi_index: i, grahas: [] })), reference: 'lagna' };
  const chart = { meta: { ayanamsha: 'lahiri' }, charts: { d1: m, d9: m }, grahas: [], doshas: [], birth_panchang: null };
  const base = { date: '1985-05-23', time: '05:00', place: 'x', chart, fontCss: '' };
  const agpl = reportHtml({ ...base, attribution: { text: 'Licence <AGPL>', source_url: 'https://example.org/src' } });
  assert.ok(agpl.includes('Licence &lt;AGPL&gt;') && agpl.includes('href="https://example.org/src"'));
  const commercial = reportHtml({ ...base, attribution: { text: 'SWISS EPHEMERIS Inside', source_url: null } });
  assert.ok(commercial.includes('SWISS EPHEMERIS Inside') && !commercial.includes('Source code:'));
});

test('Ramdut: a child needs a guardian, even if adult consent was chosen first', () => {
  let r = start();
  for (const msg of ['I agree', 'Skip', '01-01-2020']) r = advance(r.state, msg, searchPlaces);
  assert.equal(r.state.step, 'guardian');
  assert.equal(r.state.slots.date, undefined);
  assert.equal(advance(r.state, 'No', searchPlaces).state.step, 'handoff');
  r = advance(r.state, 'हाँ', searchPlaces);
  for (const msg of ['Skip', '01-01-2020', '10:30', 'Ayodhya']) r = advance(r.state, msg, searchPlaces);
  r = advance(r.state, r.buttons![0], searchPlaces);
  r = advance(r.state, 'Calculate', searchPlaces);
  assert.equal(r.state.is_minor, true);
  assert.ok(!r.buttons!.some(b => b.includes('Save')));
});

test('age is computed on the server', () => {
  assert.equal(isMinor('2008-12-28', '2026-12-27'), true);
  assert.equal(isMinor('2008-12-27', '2026-12-27'), false);
  const body = { date: '2015-01-01', time: '10:00', place: { lat: 26.8, lon: 80.9, tz: 'Asia/Kolkata' }, consent: { version: 'v', accepted: true, is_minor: false } };
  assert.equal(birthSchema.safeParse(body).success, false);
  const guarded = { ...body, consent: { ...body.consent, guardian_confirmed: true } };
  assert.equal(birthSchema.parse(guarded).minor, true);
  assert.equal(birthSchema.safeParse({ ...guarded, save: true }).success, false);
});

test('places: Hindi seed first, then offline GeoNames', () => {
  assert.equal(searchPlaces('अयो')[0].name_en, 'Ayodhya');
  assert.ok(searchPlaces('Gorakh').some(p => p.region === 'Uttar Pradesh' && p.tz === 'Asia/Kolkata'));
  assert.ok(searchPlaces('Londo').some(p => p.tz === 'Europe/London'));
  assert.deepEqual(searchPlaces('a'), []);
});

test('rate limiter and cache expire', () => {
  assert.equal(take('k', 2, 60, 0), 0);
  assert.equal(take('k', 2, 60, 1), 0);
  assert.ok(take('k', 2, 60, 2) > 0);
  assert.equal(take('k', 2, 60, 61_000), 0);
  const c = new TtlCache<number>(2, 100);
  c.set('a', 1, 0); c.set('b', 2, 0); c.set('c', 3, 0);
  assert.equal(c.get('a', 1), undefined);
  assert.equal(c.get('b', 99), 2);
  assert.equal(c.get('c', 101), undefined);
});
