// Injects the real, cleaned data into the Pulse prototype. Run: node design/build-pulse.mjs
import fs from 'node:fs';
import { cleanRows } from '../server/clean.js';

const raw = JSON.parse(fs.readFileSync(new URL('../data/service-usage.json', import.meta.url), 'utf8'));
const { rows, issues, stats } = cleanRows(raw);
const tpl = fs.readFileSync(new URL('./pulse.template.html', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./pulse.html', import.meta.url), tpl.replace('/*DATA*/null', JSON.stringify({ rows, issues, stats })));
console.log('wrote design/pulse.html', rows.length, 'rows');
