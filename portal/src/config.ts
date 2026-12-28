function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

function key32(name: string): Buffer {
  const k = Buffer.from(required(name), 'base64');
  if (k.length !== 32) throw new Error(`${name} must be 32 bytes, base64`);
  return k;
}

export const config = () => ({
  ephemerisUrl: required('EPHEMERIS_URL'),
  serviceApiKey: required('SERVICE_API_KEY'),
  timeoutMs: Number(process.env.EPHEMERIS_TIMEOUT_MS ?? 3000),
});

/** Secrets and storage settings, checked together at start-up. */
export const secrets = () => ({
  fieldKey: key32('FIELD_KEY_1'),
  subjectKey: key32('SUBJECT_HMAC_KEY'),
  downloadKey: key32('DOWNLOAD_SIGNING_KEY').toString('base64'),
  reportDir: required('REPORT_DIR'),
  reportTtlHours: Number(process.env.REPORT_TTL_HOURS ?? 24),
  cookieSecure: process.env.COOKIE_SECURE !== 'false',
  cookiePath: process.env.COOKIE_PATH ?? '/',
  publicOrigin: process.env.PUBLIC_ORIGIN ?? '',
});

export const CONSENT_VERSION = '2026-12-v1';
