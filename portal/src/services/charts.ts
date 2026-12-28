import { calc } from './ephemerisClient';
import { TtlCache } from './cache';
import { hmac } from './crypto';
import { secrets } from '../config';
import { toCalcRequest, todayIst, type Birth } from '../validation';

export const chartCache = new TtlCache<any>();

export async function chartFor(birth: Birth): Promise<any> {
  const body = toCalcRequest(birth);
  if (birth.minor) return calc('/chart', { body });
  const key = hmac(JSON.stringify([todayIst(), body]), secrets().subjectKey);
  let chart = chartCache.get(key);
  if (!chart) chartCache.set(key, chart = await calc('/chart', { body }));
  return chart;
}
