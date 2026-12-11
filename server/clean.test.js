import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanRows } from './clean.js';
import { aggregate, detectTrends } from './metrics.js';

const row = (o = {}) => ({ date: '2026-10-01', service: 'a', region: 'r', requests: 1000, errors: 10, p95_ms: 100, cost_usd: 10, ...o });

test('removes exact duplicates', () => {
  const { rows, issues } = cleanRows([row(), row()]);
  assert.equal(rows.length, 1);
  assert.equal(issues.find((i) => i.type === 'exact_duplicate').count, 1);
});

test('normalizes service casing', () => {
  const { rows } = cleanRows([row({ service: ' A ' })]);
  assert.equal(rows[0].service, 'a');
});

test('negative cost becomes null, not dropped or abs()', () => {
  const { rows } = cleanRows([row({ cost_usd: -5 })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cost_usd, null);
  assert.equal(aggregate(rows).cost, 0);
  assert.equal(aggregate(rows).costMissingDays, 1);
});

test('null p95 excluded from weighted latency, not treated as 0', () => {
  const { rows } = cleanRows([row({ date: '2026-10-01', p95_ms: null }), row({ date: '2026-10-02', p95_ms: 200 })]);
  assert.equal(aggregate(rows).p95, 200);
});

test('renamed row colliding with a real row is quarantined', () => {
  const { rows, issues } = cleanRows([row({ service: 'a', requests: 1000 }), row({ service: 'A', requests: 5000 })]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].requests, 1000);
  assert.ok(issues.find((i) => i.type === 'conflicting_duplicate'));
});

test('impossible rows dropped (errors > requests)', () => {
  const { rows } = cleanRows([row({ errors: 5000 })]);
  assert.equal(rows.length, 0);
});

test('detects error-rate regression and its onset date', () => {
  const rows = [];
  for (let d = 1; d <= 14; d++) {
    const date = `2026-10-${String(d).padStart(2, '0')}`;
    rows.push(row({ date, errors: d >= 11 ? 50 : 10 })); // 1% -> 5% from the 11th
  }
  const f = detectTrends('a', cleanRows(rows).rows).find((x) => x.metric === 'errorRate');
  assert.ok(f);
  assert.equal(f.severity, 'critical');
  assert.equal(f.since, '2026-10-11');
});

test('stable service raises no findings', () => {
  const rows = Array.from({ length: 14 }, (_, i) => row({ date: `2026-10-${String(i + 1).padStart(2, '0')}` }));
  assert.deepEqual(detectTrends('a', cleanRows(rows).rows), []);
});

test('real dataset: known problems handled, search flagged', () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../data/service-usage.json', import.meta.url)));
  const { rows, issues } = cleanRows(raw);
  const types = issues.map((i) => i.type);
  for (const t of ['exact_duplicate', 'invalid_cost', 'missing_p95', 'conflicting_duplicate', 'service_name_case']) assert.ok(types.includes(t), t);
  assert.equal(new Set(rows.map((r) => `${r.date}|${r.service}`)).size, rows.length);
  const search = rows.filter((r) => r.service === 'search');
  assert.ok(detectTrends('search', search).some((f) => f.metric === 'errorRate' && f.severity === 'critical'));
});
