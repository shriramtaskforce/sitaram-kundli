/**
 * Offline place search: the Hindi-named seed list first, then GeoNames cities
 * (package all-the-cities; data (C) GeoNames, CC BY 4.0). No query leaves the server.
 */
import seed from '../../seed/places.json';

export interface Place { place_id: string; name_en: string; name_hi: string; region: string; country: string; lat: number; lon: number; tz: string; aliases: string[] }
export const PLACES_CREDIT = 'Place data (C) GeoNames, CC BY 4.0';

// Strip Latin accents only; Devanagari vowel signs must stay.
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().trim();

const IN_STATE: Record<string, string> = Object.fromEntries(('01:Andaman and Nicobar|02:Andhra Pradesh|03:Assam|05:Chandigarh|06:Dadra and Nagar Haveli|07:Delhi|09:Gujarat|10:Haryana|11:Himachal Pradesh|12:Jammu and Kashmir|13:Kerala|14:Lakshadweep|16:Maharashtra|17:Manipur|18:Meghalaya|19:Karnataka|20:Nagaland|21:Odisha|22:Puducherry|23:Punjab|24:Rajasthan|25:Tamil Nadu|26:Tripura|28:West Bengal|29:Sikkim|30:Arunachal Pradesh|31:Mizoram|32:Daman and Diu|33:Goa|34:Bihar|35:Madhya Pradesh|36:Uttar Pradesh|37:Chhattisgarh|38:Jharkhand|39:Uttarakhand|40:Telangana|41:Ladakh')
  .split('|').map(x => x.split(':')));

let rows: { key: string[]; place: () => Place }[] | undefined;
function cities() {
  if (rows) return rows;
  const all: any[] = require('all-the-cities');
  const tzOf: (lat: number, lon: number) => string = require('tz-lookup');
  const seen = new Set((seed as Place[]).map(p => `${p.country}:${norm(p.name_en)}`));
  rows = all
    .filter(c => (c.country === 'IN' || c.population >= 15000) && !seen.has(`${c.country}:${norm(c.name)}`) && Math.abs(c.loc.coordinates[1]) <= 66)
    .sort((a, b) => Number(b.country === 'IN') - Number(a.country === 'IN') || b.population - a.population)
    .map(c => {
      const [lon, lat] = c.loc.coordinates;
      return {
        key: [norm(c.name)],
        place: () => ({ place_id: `gn-${c.cityId}`, name_en: c.name, name_hi: c.name, region: c.country === 'IN' ? IN_STATE[c.adminCode] ?? 'India' : c.country,
          country: c.country, lat, lon, tz: c.country === 'IN' ? 'Asia/Kolkata' : tzOf(lat, lon), aliases: [] }),
      };
    });
  return rows;
}

export function searchPlaces(q: string, limit = 8): Place[] {
  const n = norm(q.slice(0, 60));
  if (n.length < 2) return [];
  const out = (seed as Place[]).filter(p => [p.name_en, p.name_hi, ...p.aliases].some(a => norm(a).startsWith(n))).slice(0, limit);
  for (const r of cities()) {
    if (out.length >= limit) break;
    if (r.key.some(k => k.startsWith(n))) out.push(r.place());
  }
  return out;
}
