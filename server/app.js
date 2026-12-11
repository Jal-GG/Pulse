import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createService } from './service.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function createApp(raw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'service-usage.json'), 'utf8'))) {
  const service = createService(raw);
  const app = express();

  app.get('/api/meta', (_req, res) => res.json(service.meta));

  // /api/overview?services=a,b&from=YYYY-MM-DD&to=YYYY-MM-DD&q=text&slo=99
  app.get('/api/overview', (req, res) => {
    const { status, body } = service.getOverview(req.query);
    res.status(status).json(body);
  });

  const dist = path.join(root, 'dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  return app;
}
