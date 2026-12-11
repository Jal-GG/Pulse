import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanRows } from './clean.js';
import { overview, SLO_TARGETS } from './metrics.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function createApp(raw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'service-usage.json'), 'utf8'))) {
  const { rows, issues, stats } = cleanRows(raw);
  const allDates = [...new Set(rows.map((r) => r.date))].sort();
  const meta = {
    minDate: allDates[0],
    maxDate: allDates[allDates.length - 1],
    sloTargets: SLO_TARGETS,
    services: [...new Map(rows.map((r) => [r.service, r.region])).entries()].map(([name, region]) => ({ name, region })),
    quality: { issues, ...stats },
  };

  const app = express();
  app.get('/api/meta', (_req, res) => res.json(meta));

  // /api/overview?services=a,b&from=YYYY-MM-DD&to=YYYY-MM-DD&q=text&slo=99
  app.get('/api/overview', (req, res) => {
    const { services, from, to, q, slo } = req.query;
    for (const [k, v] of [['from', from], ['to', to]]) {
      if (v && !ISO.test(v)) return res.status(400).json({ error: `${k} must be YYYY-MM-DD` });
    }
    const target = slo === undefined ? 99 : Number(slo);
    if (!(target >= 90 && target < 100)) return res.status(400).json({ error: 'slo must be between 90 and 99.99' });

    const set = services ? new Set(String(services).split(',').filter(Boolean)) : null;
    const text = q ? String(q).trim().toLowerCase() : '';
    const dates = allDates.filter((d) => (!from || d >= from) && (!to || d <= to));
    const inRange = new Set(dates);
    const filtered = rows.filter(
      (r) => inRange.has(r.date) && (!set || set.has(r.service)) && (!text || r.service.includes(text) || (r.region ?? '').includes(text)),
    );
    res.json(overview(filtered, { slo: target, dates }));
  });

  const dist = path.join(root, 'dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  return app;
}
