/** Needs: a running ephemeris service and Chromium for Playwright. */
import { calc } from '../src/services/ephemerisClient';
import { fontCss, renderPdf } from '../src/pdf/report';

(async () => {
  const req = { date: '1985-05-23', time: '05:00', lat: 26.8467, lon: 80.9462, tz: 'Asia/Kolkata' };
  const chart: any = await calc('/chart', { body: req });
  chart.dasha_timeline = (await calc<any>('/dasha', { body: { ...req, depth: 1 } })).maha;
  const attribution: any = await calc('/attribution', { method: 'GET' });
  const pdf = await renderPdf({ attribution, date: req.date, time: req.time, place: 'लखनऊ', chart, fontCss: await fontCss() });
  if (pdf.subarray(0, 4).toString() !== '%PDF' || pdf.length < 20_000) throw new Error('PDF smoke test failed');
  (await import('node:fs')).writeFileSync('smoke.pdf', pdf);
  console.log('PDF ok', pdf.length);
})();
