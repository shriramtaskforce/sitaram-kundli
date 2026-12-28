/** Consent, saved kundli, audit and delete-my-data. Birth details are stored only encrypted. */
import { randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { db } from '../db';
import { CONSENT_VERSION, secrets } from '../config';
import { decrypt, encrypt } from './crypto';
import { birthSchema, type Birth } from '../validation';
import type { Session } from './session';

export const MAX_SAVED = 50;
export class AppError extends Error { constructor(public status: number, public code: string) { super(code); } }

export async function audit(subject: string, action: string, objectId: string | null = null): Promise<void> {
  await db().query('INSERT INTO kundli_audit (subject_hash, action, object_id) VALUES ($1,$2,$3)', [subject, action, objectId]);
}

/** One row per subject, notice version and kind; no birth details. */
export async function recordConsent(s: Session, birth: Birth): Promise<string> {
  if (birth.consent.version !== CONSENT_VERSION) throw new AppError(422, 'consent_version_outdated');
  const found = await db().query(
    'SELECT id FROM kundli_consent WHERE subject_hash=$1 AND notice_version=$2 AND is_minor=$3 AND withdrawn_at IS NULL LIMIT 1',
    [s.subject, CONSENT_VERSION, birth.minor]);
  if (found.rows[0]) return found.rows[0].id;
  const { rows } = await db().query(
    'INSERT INTO kundli_consent (subject_hash, notice_version, is_minor, guardian_declared) VALUES ($1,$2,$3,$4) RETURNING id',
    [s.subject, CONSENT_VERSION, birth.minor, birth.consent.guardian_confirmed === true]);
  await audit(s.subject, birth.minor ? 'guardian_declared' : 'consent_given', rows[0].id);
  return rows[0].id;
}

const aad = (id: string, userId: string) => `saved:${id}:${userId}`;
const seal = (b: Birth, id: string, userId: string) => {
  const { minor, save, ...input } = b;
  return encrypt(JSON.stringify(input), secrets().fieldKey, aad(id, userId));
};
const open = (blob: Buffer, id: string, userId: string): any => JSON.parse(decrypt(blob, secrets().fieldKey, aad(id, userId)));

export async function saveKundli(s: Session, birth: Birth): Promise<string> {
  if (!s.userId) throw new AppError(401, 'login_required');
  if (birth.minor) throw new AppError(403, 'minor_not_saved');
  const consent = await recordConsent(s, birth);
  const { rows } = await db().query('SELECT count(*)::int AS n FROM saved_kundli WHERE user_id=$1', [s.userId]);
  if (rows[0].n >= MAX_SAVED) throw new AppError(409, 'saved_limit_reached');
  const id = randomUUID();
  await db().query('INSERT INTO saved_kundli (id, user_id, consent_id, key_id, birth_enc) VALUES ($1,$2,$3,1,$4)',
    [id, s.userId, consent, seal(birth, id, s.userId)]);
  await audit(s.subject, 'chart_saved', id);
  return id;
}

export async function listSaved(userId: string) {
  const { rows } = await db().query('SELECT id, birth_enc, created_at, updated_at FROM saved_kundli WHERE user_id=$1 ORDER BY created_at DESC', [userId]);
  return rows.map(r => {
    const b = open(r.birth_enc, r.id, userId);
    return { id: r.id, name: b.name ?? null, date: b.date, place: b.place.label ?? null, created_at: r.created_at, updated_at: r.updated_at };
  });
}

export async function getSaved(userId: string, id: string): Promise<Birth> {
  const { rows } = await db().query('SELECT birth_enc FROM saved_kundli WHERE id=$1 AND user_id=$2', [id, userId]);
  if (!rows[0]) throw new AppError(404, 'not_found');
  return birthSchema.parse(open(rows[0].birth_enc, id, userId));
}

export async function updateSaved(s: Session, id: string, birth: Birth): Promise<void> {
  if (birth.minor) throw new AppError(403, 'minor_not_saved');
  const consent = await recordConsent(s, birth);
  const r = await db().query('UPDATE saved_kundli SET birth_enc=$1, consent_id=$2, updated_at=now() WHERE id=$3 AND user_id=$4',
    [seal(birth, id, s.userId!), consent, id, s.userId]);
  if (!r.rowCount) throw new AppError(404, 'not_found');
  await audit(s.subject, 'chart_updated', id);
}

export async function deleteSaved(s: Session, id: string): Promise<void> {
  const r = await db().query('DELETE FROM saved_kundli WHERE id=$1 AND user_id=$2', [id, s.userId]);
  if (!r.rowCount) throw new AppError(404, 'not_found');
  await audit(s.subject, 'chart_deleted', id);
}

/** Hard-deletes saved charts and report files. Consent rows are kept, marked withdrawn. */
export async function deleteMyData(s: Session): Promise<{ saved: number; reports: number }> {
  const saved = s.userId ? (await db().query('DELETE FROM saved_kundli WHERE user_id=$1', [s.userId])).rowCount ?? 0 : 0;
  const reports = await db().query('DELETE FROM kundli_report WHERE subject_hash=$1 RETURNING file_path', [s.subject]);
  for (const r of reports.rows) if (r.file_path) await unlink(r.file_path).catch(() => {});
  await db().query('UPDATE kundli_consent SET withdrawn_at=now() WHERE subject_hash=$1 AND withdrawn_at IS NULL', [s.subject]);
  await audit(s.subject, 'data_deleted');
  return { saved, reports: reports.rowCount ?? 0 };
}
