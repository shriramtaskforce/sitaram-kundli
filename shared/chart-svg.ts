/** Kundli chart renderer (pure function). Used by the Angular component and the PDF. */
import { TOKENS } from './tokens';

export interface ChartHouse { house: number; rashi_index: number; grahas: string[] }
export interface ChartModel { reference: 'lagna' | 'moon'; houses: ChartHouse[] }
export type ChartStyle = 'north' | 'south';

export const CHART_COLOURS = {
  background: TOKENS.cream, line: TOKENS.bhagwa, frame: TOKENS.maroon, text: TOKENS.ink,
  sign: TOKENS.maroon, lagna: TOKENS.lagna,
};

const SHORT: Record<string, string> = {
  sun: 'सू', moon: 'चं', mars: 'मं', mercury: 'बु', jupiter: 'गु', venus: 'शु', saturn: 'श', rahu: 'रा', ketu: 'के',
};

// North Indian diamond on a 400x400 canvas: label centre per house (1..12), anticlockwise from top.
const NORTH: [number, number][] = [[200, 100], [100, 45], [45, 100], [100, 200], [45, 300], [100, 355],
  [200, 300], [300, 355], [355, 300], [300, 200], [355, 100], [300, 45]];

// South Indian: fixed sign cells (column, row) on a 4x4 grid, index 0 = Mesha.
const SOUTH: [number, number][] = [[1, 0], [2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0]];

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function label(x: number, y: number, sign: number, grahas: string[]): string {
  const rows: string[] = [];
  for (let i = 0; i < grahas.length; i += 3) rows.push(grahas.slice(i, i + 3).map(g => SHORT[g] ?? g).join(' '));
  return `<text x="${x}" y="${y - 10}" text-anchor="middle" font-size="12" fill="${CHART_COLOURS.sign}">${sign + 1}</text>`
    + rows.map((r, i) => `<text x="${x}" y="${y + 8 + i * 16}" text-anchor="middle" font-size="15" fill="${CHART_COLOURS.text}">${r}</text>`).join('');
}

export function renderChart(model: ChartModel, style: ChartStyle = 'north', title = 'D1 राशि'): string {
  const c = CHART_COLOURS;
  const summary = model.houses.filter(h => h.grahas.length).map(h => `house ${h.house}: ${h.grahas.join(', ')}`).join('; ');
  let body = `<rect x="2" y="2" width="396" height="396" fill="${c.background}" stroke="${c.frame}" stroke-width="3"/>`;
  if (style === 'north') {
    body += `<polygon points="200,2 300,100 200,200 100,100" fill="${c.lagna}"/>`
      + `<path d="M2 2L398 398M398 2L2 398M200 2L398 200L200 398L2 200Z" fill="none" stroke="${c.line}" stroke-width="2"/>`
      + model.houses.map(h => label(...NORTH[h.house - 1], h.rashi_index, h.grahas)).join('');
  } else {
    for (const h of model.houses) {
      const [col, row] = SOUTH[h.rashi_index];
      const x = 2 + col * 99, y = 2 + row * 99;
      body += `<rect x="${x}" y="${y}" width="99" height="99" fill="${h.house === 1 ? c.lagna : 'none'}" stroke="${c.line}" stroke-width="2"/>`
        + label(x + 50, y + 45, h.rashi_index, h.grahas);
    }
    body += `<text x="200" y="205" text-anchor="middle" font-size="20" fill="${c.frame}">${esc(title)}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${esc(`${title}. ${summary}`)}" `
    + `font-family="'Noto Sans Devanagari', sans-serif">${body}</svg>`;
}
