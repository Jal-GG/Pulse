import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { analyseService, overview, windows } from './metrics.js';
import { createApp } from './app.js';

const day = (i) => `2026-10-${String(i).padStart(2, '0')}`;
const mk = (n, over = {}) =>
  Array.from({ length: n }, (_, i) => ({ date: day(i + 1), service: 'a', region: 'r', requests: 10000, errors: 100, p95_ms: 100, cost_usd: 10, ...over }));
const dates = (n) => Array.from({ length: n }, (_, i) => day(i + 1));

test('burn rate = error rate / budget; 1% errors on a 99% target burns at 1.0x', () => {
  const s = analyseService('a', mk(14), dates(14), 99);
  assert.ok(Math.abs(s.burn - 1) < 1e-9);
  assert.ok(Math.abs(s.budgetUsed - 1) < 1e-9);
});

test('tightening the SLO raises burn and flips status', () => {
  const rows = mk(14);
  assert.equal(analyseService('a', rows, dates(14), 99).status, 'warning'); // burn 1.0
  assert.equal(analyseService('a', rows, dates(14), 99.9).status, 'critical'); // burn 10
  assert.equal(analyseService('a', rows, dates(14), 99).findings[0].metric, 'burn');
});

test('healthy service raises nothing', () => {
  const s = analyseService('a', mk(14, { errors: 10 }), dates(14), 99);
  assert.equal(s.status, 'ok');
  assert.deepEqual(s.findings, []);
});

test('daily series is aligned to the date axis and gaps are null, not 0', () => {
  const rows = mk(5).filter((r) => r.date !== day(3));
  const s = analyseService('a', rows, dates(5), 99);
  assert.equal(s.daily.length, 5);
  assert.equal(s.daily[2].requests, null);
  assert.equal(s.daily[2].errorRate, null);
});

test('windows: 7v7 for long ranges, half/half for short, none for tiny', () => {
  assert.equal(windows(mk(30)).span, 7);
  assert.equal(windows(mk(8)).span, 4);
  assert.equal(windows(mk(3)), null);
});

async function get(server, path) {
  const { port } = server.address();
  const res = await fetch(`http://127.0.0.1:${port}${path}`);
  return { status: res.status, body: await res.json() };
}

test('API: filters, date range, SLO and validation', async (t) => {
  const server = http.createServer(createApp()).listen(0);
  t.after(() => server.close());

  const all = await get(server, '/api/overview');
  assert.equal(all.status, 200);
  assert.equal(all.body.services.length, 8);
  assert.deepEqual(all.body.summary.critical, ['search']);
  const search = all.body.services.find((s) => s.service === 'search');
  assert.ok(search.burn > 2.5 && search.burn < 3);
  const gw = all.body.services.find((s) => s.service === 'web-gateway');
  assert.equal(gw.daily.find((d) => d.date === '2026-10-19').requests, null); // quarantined row leaves a gap

  const one = await get(server, '/api/overview?services=ledger');
  assert.equal(one.body.services.length, 1);
  assert.equal(one.body.summary.critical.length, 0);

  const early = await get(server, '/api/overview?from=2026-10-01&to=2026-10-14');
  assert.equal(early.body.dates.length, 14);
  assert.deepEqual(early.body.summary.critical, []); // search was healthy before Oct 21

  const q = await get(server, '/api/overview?q=eu-west');
  assert.deepEqual(q.body.services.map((s) => s.service), ['reports']);

  const strict = await get(server, '/api/overview?slo=99.9');
  assert.ok(strict.body.summary.critical.length > 1);

  assert.equal((await get(server, '/api/overview?from=nope')).status, 400);
  assert.equal((await get(server, '/api/overview?slo=50')).status, 400);
});
