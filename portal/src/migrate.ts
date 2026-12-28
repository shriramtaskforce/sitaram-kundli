/** Applies db/001_kundli.sql once. Run: npm run migrate */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { db, closeDb } from './db';

export async function migrate(): Promise<void> {
  const { rows } = await db().query("SELECT to_regclass('kundli_session') AS t");
  if (rows[0].t) return;
  const sql = await readFile(join(__dirname, '../db/001_kundli.sql'), 'utf8');
  await db().query(`BEGIN;\n${sql}\nCOMMIT;`);
}

if (require.main === module) migrate().then(closeDb).catch(e => { console.error(e.message); process.exit(1); });
