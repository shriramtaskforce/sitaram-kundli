import express from 'express';
import { kundli } from './routes/kundli';
import { secrets } from './config';
import { migrate } from './migrate';
import { startWorker } from './services/reports';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1)); // the one reverse proxy in front
app.use((_req, res, next) => { res.set({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' }); next(); });
app.use(express.json({ limit: '10kb' }));
app.get('/healthz', (_req, res) => { res.json({ status: 'ok' }); });
app.use('/api/v1', kundli);
// Body-parser errors quote the request body, so never let them reach the default logger.
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(err?.status === 413 ? 413 : 400).json({ error: { code: 'bad_request' } });
});

if (require.main === module) {
  secrets(); // fail fast on missing or short keys
  migrate().then(() => {
    startWorker();
    app.listen(Number(process.env.PORT ?? 3000));
  }).catch(e => { console.error('startup_failed', e.message); process.exit(1); });
}
