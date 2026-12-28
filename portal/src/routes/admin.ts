/** Read-only admin view: identifiers, dates and counts. Birth details are never decrypted here. */
import { Router } from 'express';
import { db } from '../db';
import { guard, session } from '../services/session';
import { limit } from '../services/rateLimit';
import { audit } from '../services/records';

export const admin = Router();

admin.get('/kundli', guard('admin'), limit('admin', 30), (req, res, next) => {
  const page = Math.max(1, Math.min(10_000, Number(req.query.page) || 1));
  const size = 50;
  (async () => {
    const [items, totals] = await Promise.all([
      db().query(
        `SELECT s.id, s.user_id, s.created_at, s.updated_at, c.notice_version, c.accepted_at
         FROM saved_kundli s JOIN kundli_consent c ON c.id = s.consent_id
         ORDER BY s.created_at DESC LIMIT $1 OFFSET $2`, [size, (page - 1) * size]),
      db().query(
        `SELECT (SELECT count(*)::int FROM saved_kundli) AS saved,
                (SELECT count(*)::int FROM kundli_consent WHERE is_minor) AS guardian_declarations,
                (SELECT count(*)::int FROM kundli_report WHERE status='ready' AND expires_at > now()) AS reports_ready,
                (SELECT count(*)::int FROM kundli_report WHERE status='failed') AS reports_failed`),
    ]);
    await audit(session(res).subject, 'admin_list_viewed');
    res.set('cache-control', 'no-store').json({ page, page_size: size, totals: totals.rows[0], items: items.rows });
  })().catch(next);
});
