import { Pool } from 'pg';

let pool: Pool | undefined;
export function db(): Pool {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('Missing environment variable DATABASE_URL');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  }
  return pool;
}
export async function closeDb(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
