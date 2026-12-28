/** PDF queue in PostgreSQL. Inputs and finished files are encrypted and expire. */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db } from '../db';
import { secrets } from '../config';
import { calc } from './ephemerisClient';
import { decrypt, decryptBytes, encrypt, encryptBytes, hmac } from './crypto';
import { renderPdf, fontCss } from '../pdf/report';
import { toCalcRequest, todayIst, type Birth } from '../validation';
import { AppError, audit } from './records';
import type { Session } from './session';

export async function buildPdf(birth: Birth): Promise<Buffer> {
  const body = toCalcRequest(birth);
  const chart = await calc<any>('/chart', { body });
  if (birth.time_accuracy !== 'unknown') {
    const dasha = await calc<any>('/dasha', { body: { ...body, depth: 2 } });
    chart.dasha_timeline = dasha.maha;
    chart.dasha_current = dasha.current;
  }
  const attribution = await calc<any>('/attribution', { method: 'GET' });
  return renderPdf({
    name: birth.name, date: birth.date, time: birth.time_accuracy === 'unknown' ? null : birth.time!,
    place: birth.place.label ?? `${birth.place.lat}, ${birth.place.lon} (${birth.place.tz})`,
    chart, attribution, minor: birth.minor, tz: birth.place.tz, fontCss: await fontCss(),
  });
}

/** Adults only: a minor's PDF is streamed directly and never queued. */
export async function enqueue(s: Session, birth: Birth, idempotency?: string): Promise<{ id: string; status: string }> {
  if (birth.minor) throw new AppError(403, 'minor_not_saved');
  const { fieldKey, subjectKey, reportTtlHours } = secrets();
  const { minor, save, ...input } = birth;
  const plain = JSON.stringify(input);
  const idem = idempotency?.slice(0, 64) || hmac(todayIst() + plain, subjectKey);
  const id = randomUUID();
  const r = await db().query(
    `INSERT INTO kundli_report (id, subject_hash, idempotency_key, status, input_enc, expires_at)
     VALUES ($1,$2,$3,'queued',$4, now() + make_interval(hours => $5))
     ON CONFLICT (subject_hash, idempotency_key) DO UPDATE SET
       status = CASE WHEN (kundli_report.status IN ('failed','expired') OR kundli_report.expires_at <= now()) THEN 'queued' ELSE kundli_report.status END,
       input_enc = CASE WHEN (kundli_report.status IN ('failed','expired') OR kundli_report.expires_at <= now()) THEN $4 ELSE kundli_report.input_enc END,
       expires_at = CASE WHEN (kundli_report.status IN ('failed','expired') OR kundli_report.expires_at <= now()) THEN EXCLUDED.expires_at ELSE kundli_report.expires_at END
     RETURNING id, status, (xmax = 0) AS inserted`,
    [id, s.subject, idem, encrypt(plain, fieldKey, `report:${s.subject}:${idem}`), reportTtlHours]);
  if (r.rows[0].inserted) await audit(s.subject, 'pdf_requested', r.rows[0].id);
  return { id: r.rows[0].id, status: r.rows[0].status };
}

export async function getReport(subject: string, id: string): Promise<{ status: string; expires_at: Date; file_path: string | null }> {
  const { rows } = await db().query(
    `SELECT CASE WHEN expires_at <= now() THEN 'expired' ELSE status END AS status, expires_at, file_path
     FROM kundli_report WHERE id=$1 AND subject_hash=$2`, [id, subject]);
  if (!rows[0]) throw new AppError(404, 'not_found');
  return rows[0];
}

export async function readPdf(subject: string, id: string): Promise<Buffer> {
  const r = await getReport(subject, id);
  if (r.status !== 'ready' || !r.file_path) throw new AppError(410, 'report_unavailable');
  const pdf = decryptBytes(await readFile(r.file_path), secrets().fieldKey, `pdf:${id}`);
  await audit(subject, 'pdf_downloaded', id);
  return pdf;
}

/** Takes one queued job. Returns false when the queue is empty. */
export async function runOneJob(render: (b: Birth) => Promise<Buffer> = buildPdf): Promise<boolean> {
  const { rows } = await db().query(
    `UPDATE kundli_report SET status='running', started_at=now() WHERE id = (
       SELECT id FROM kundli_report WHERE expires_at > now()
         AND (status='queued' OR (status='running' AND started_at < now() - interval '5 minutes'))
       ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id, subject_hash, idempotency_key, input_enc`);
  const job = rows[0];
  if (!job) return false;
  const { fieldKey, reportDir } = secrets();
  const file = join(reportDir, `${randomUUID()}.bin`);
  try {
    const input = JSON.parse(decrypt(job.input_enc, fieldKey, `report:${job.subject_hash}:${job.idempotency_key}`));
    const pdf = await render({ ...input, save: false, minor: false });
    await mkdir(reportDir, { recursive: true, mode: 0o700 });
    await writeFile(file, encryptBytes(pdf, fieldKey, `pdf:${job.id}`), { mode: 0o600 });
    const done = await db().query("UPDATE kundli_report SET status='ready', file_path=$1, input_enc=NULL WHERE id=$2", [file, job.id]);
    if (!done.rowCount) await unlink(file); // deleted by the owner while rendering
  } catch (e) {
    console.error('report_failed', (e as Error).name); // never log inputs
    await unlink(file).catch(() => {});
    await db().query("UPDATE kundli_report SET status='failed', input_enc=NULL, error_code='render_failed' WHERE id=$1", [job.id]);
  }
  return true;
}

/** Removes expired files, stale sessions and orphaned files. */
export async function cleanup(): Promise<void> {
  const { reportDir, reportTtlHours } = secrets();
  const { rows } = await db().query(
    `WITH old AS (SELECT id, file_path FROM kundli_report WHERE expires_at <= now() AND status <> 'expired' FOR UPDATE)
     UPDATE kundli_report r SET status='expired', input_enc=NULL, file_path=NULL FROM old WHERE r.id=old.id RETURNING old.file_path`);
  for (const r of rows) if (r.file_path) await unlink(r.file_path).catch(() => {});
  await db().query('DELETE FROM kundli_session WHERE expires_at <= now()');
  for (const name of await readdir(reportDir).catch(() => [] as string[])) {
    const p = join(reportDir, name);
    if (Date.now() - (await stat(p)).mtimeMs > (reportTtlHours + 1) * 3600_000) await unlink(p).catch(() => {});
  }
}

export function startWorker(): () => void {
  let busy = false, last = 0;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      if (Date.now() - last > 600_000) { await cleanup(); last = Date.now(); }
      while (await runOneJob()) { /* drain */ }
    } catch (e) { console.error('worker_error', (e as Error).name); }
    finally { busy = false; }
  }, 2000);
  return () => clearInterval(timer);
}
