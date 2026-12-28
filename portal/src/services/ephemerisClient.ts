import { config } from '../config';

export class UpstreamError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export async function calc<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  const { ephemerisUrl, serviceApiKey, timeoutMs } = config();
  let res: Response;
  try {
    res = await fetch(`${ephemerisUrl}/internal/v1${path}`, {
      method: init.method ?? 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': serviceApiKey },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new UpstreamError(503, 'ephemeris_unavailable');
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new UpstreamError(res.status === 422 ? 422 : 502, data?.detail?.code ?? data?.error?.code ?? 'calculation_failed');
  return data as T;
}
