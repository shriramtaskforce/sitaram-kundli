import { renderChart, type ChartModel } from '../../../shared/chart-svg';
import { TOKENS as T } from '../../../shared/tokens';

const esc = (v: unknown) => String(v ?? '—').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const dm = (deg: number) => { const d = Math.floor(deg); return `${d}° ${String(Math.floor((deg - d) * 60)).padStart(2, '0')}′`; };

const GRAHA_HI: Record<string, string> = { sun: 'सूर्य', moon: 'चन्द्र', mars: 'मंगल', mercury: 'बुध', jupiter: 'गुरु', venus: 'शुक्र', saturn: 'शनि', rahu: 'राहु', ketu: 'केतु' };
const DOSHA_NAME: Record<string, string> = { manglik: 'मंगल दोष · Manglik', kaal_sarp: 'काल सर्प · Kaal Sarp', pitra: 'पितृ संकेत · Pitra', sade_sati: 'साढ़े साती · Sade Sati' };

export interface ReportInput { name?: string; date: string; time: string | null; place: string; chart: any; fontCss: string; attribution: Attribution; minor?: boolean; tz?: string }
const REASON: Record<string, string> = { mars_own_sign: 'मंगल स्वराशि में · Mars in own sign', mars_exalted: 'मंगल उच्च · Mars exalted', jupiter_conjunction: 'गुरु की युति · Jupiter conjunction', jupiter_aspect: 'गुरु की दृष्टि · Jupiter aspect' };
const SEVERITY: Record<string, string> = { low: 'हल्का · low', medium: 'मध्यम · medium', high: 'प्रबल · high' };
/** From GET /api/v1/attribution. Required, so a report cannot be built without its credit line. */
export interface Attribution { text: string; source_url: string | null }

export function reportHtml(r: ReportInput): string {
  // Period boundaries are shown as dates at the birth place, not in UTC.
  const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: r.tz ?? 'Asia/Kolkata' }).format(new Date(iso));
  const c = r.chart;
  const table = (head: string[], rows: unknown[][]) =>
    `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows
      .map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const chart = (m: ChartModel, title: string) => `<figure>${renderChart(m, 'north', title)}<figcaption>${title}</figcaption></figure>`;
  return `<!doctype html><html lang="hi"><head><meta charset="utf-8"><style>${r.fontCss}
@page{size:A4;margin:14mm} body{font-family:'Noto Sans Devanagari',sans-serif;color:${T.ink};background:${T.cream};-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1,h2{font-family:'Noto Serif Devanagari',serif;color:${T.maroon}} h2{border-bottom:3px solid ${T.bhagwa}} section{break-before:page}
.cover{border:8px solid ${T.bhagwa};outline:2px solid ${T.maroon};outline-offset:-14px;text-align:center;height:250mm;display:flex;flex-direction:column;justify-content:center}
table{width:100%;border-collapse:collapse;font-size:11pt} th{background:${T.maroon};color:${T.cream};text-align:left} th,td{border:1px solid ${T.border};padding:4px 6px}
figure{display:inline-block;width:48%;margin:0 1% 0 0} svg{width:100%;height:auto}</style></head><body>
<div class="cover"><h1>SITARAM PATHSHALA TRUST</h1><h2>जन्म कुंडली · Janma Kundli</h2><p>${esc(r.name ?? '')}</p>${r.minor ? '<p>अभिभावक की घोषणा पर बनी · सहेजी नहीं गई<br>Made on a guardian declaration · not saved</p>' : ''}</div>
<section><h2>जन्म विवरण · Birth details</h2>${table(['तिथि', 'समय', 'स्थान', 'Ayanamsha'], [[r.date, r.time ?? 'अज्ञात', r.place, c.meta.ayanamsha]])}
${chart(c.charts.d1, 'D1 राशि')}${chart(c.charts.d9, 'D9 नवांश')}</section>
<section><h2>ग्रह स्थिति · Graha positions</h2>${table(['ग्रह', 'राशि', 'अंश', 'नक्षत्र', 'पाद', 'भाव', 'वक्री'],
    c.grahas.map((g: any) => [g.name_hi, g.rashi.name_hi, dm(g.degree_in_sign), g.nakshatra.name_hi, g.pada, g.house, g.retrograde ? 'व' : '']))}</section>
<section><h2>विंशोत्तरी दशा · Dasha</h2>${table(['महादशा', 'आरम्भ', 'समाप्ति'],
    (c.dasha_timeline ?? []).map((d: any) => [GRAHA_HI[d.lord] ?? d.lord, day(d.start), day(d.end)]))}
${(c.dasha_timeline ?? []).filter((d: any) => d.lord === c.dasha_current?.[0]?.lord && d.start === c.dasha_current?.[0]?.start).map((d: any) =>
    `<h3>वर्तमान महादशा की अन्तर्दशा · Antar dasha (${esc(GRAHA_HI[d.lord])})</h3>${table(['अन्तर्दशा', 'आरम्भ', 'समाप्ति'], (d.sub ?? []).map((x: any) => [GRAHA_HI[x.lord] ?? x.lord, day(x.start), day(x.end)]))}`).join('')}
${c.dasha_timeline ? '' : '<p>जन्म समय अज्ञात होने से दशा नहीं दी गई · No dasha without a birth time</p>'}</section>
<section><h2>योग-संकेत · Indicators</h2>${c.doshas.map((d: any) => `<h3>${esc(DOSHA_NAME[d.code] ?? d.code)}: ${d.present ? 'उपस्थित · present' : 'नहीं · not present'}${d.present && SEVERITY[d.severity] ? ` (${SEVERITY[d.severity]})` : ''}</h3>${(d.cancellations ?? []).length ? `<p>निवारण · Easing: ${d.cancellations.map((x: string) => esc(REASON[x] ?? x)).join(', ')}</p>` : ''}<p>${esc(d.disclaimer)}</p>`).join('')}</section>
<section><h2>जन्म समय का पंचांग · Panchang at birth</h2>${c.birth_panchang ? table(['वार', 'तिथि', 'नक्षत्र', 'योग', 'करण'],
    [[c.birth_panchang.vara.name_hi, `${c.birth_panchang.tithi.paksha} ${c.birth_panchang.tithi.name_en}`, c.birth_panchang.nakshatra.name_hi, c.birth_panchang.yoga.name_en, c.birth_panchang.karana.name_en]]) : '<p>जन्म समय अज्ञात</p>'}</section>
<section><h2>अस्वीकरण · Disclaimer</h2><p>यह रिपोर्ट पारम्परिक ज्योतिष गणना पर आधारित है। यह चिकित्सा, कानूनी या वित्तीय सलाह नहीं है।
This report is a traditional Jyotish calculation. It is not medical, legal or financial advice.</p><p>डेटा हटाने के लिए कुंडली पृष्ठ पर “मेरी जानकारी हटाएँ” चुनें या लिखें · To delete your data use “Delete my data” on the Kundli page, or write to seva@sitarampathshala.com (CC sitarampathshala@gmail.com).</p>
<footer><small>${esc(r.attribution.text)}${r.attribution.source_url ? ` <a href="${esc(r.attribution.source_url)}">Source code: ${esc(r.attribution.source_url)}</a>` : ''}</small></footer></section></body></html>`;
}
