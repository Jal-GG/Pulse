import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Collapse, SegmentedControl, TextInput, Tooltip } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import Chart from './Chart.jsx';
import { findingText, fmtDate, mil, ms, pct, usd } from '../lib/format.js';
import { METRICS } from '../lib/metrics.js';

const COLS = [['risk', 'Service', 'Sorted by risk by default. Click any column to sort.'], [null, 'Daily error rate vs budget', 'One cell per day, coloured by how far that day’s error rate was from the budget.'], ['err', 'Errors', 'Failed requests ÷ all requests in the selected range.'], ['bud', 'Budget used', 'Errors so far ÷ allowed errors. The tick marks 100%.'], ['burn', 'Burn', 'How fast the budget is being spent recently. 1× = on budget.'], ['p95', 'p95', '95% of requests were faster than this.'], ['spend', 'Spend', 'Total cost in the range. * = some days had invalid cost and are excluded.']];
const KEY = { risk: (s) => s.burn, name: (s) => s.service, err: (s) => s.errorRate, bud: (s) => s.budgetUsed, burn: (s) => s.burn, p95: (s) => s.p95, spend: (s) => s.cost };
const tone = (v) => (v >= 1 ? 'crit' : v >= 0.8 ? 'warn' : '');
const dotCls = (s) => (s.status === 'critical' ? 'crit' : s.status === 'warning' ? 'warn' : '');

// Tooltip lives on <body> so no transformed ancestor can offset it; it is clamped to the viewport.
function CellTip({ tip }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: tip.x, top: tip.y });
  useLayoutEffect(() => {
    const w = ref.current.offsetWidth;
    const h = ref.current.offsetHeight;
    const left = Math.max(8, Math.min(tip.x - w / 2, window.innerWidth - w - 8));
    const top = tip.y - h - 14 < 8 ? tip.y + 18 : tip.y - h - 14;
    setPos({ left, top });
  }, [tip]);
  return createPortal(<div ref={ref} className="gt" style={{ left: pos.left, top: pos.top }}>{tip.text}</div>, document.body);
}

function HealthBar({ s, onTip, r }) {
  return (
    <div className="hb c-hb" style={{ gridTemplateColumns: `repeat(${s.daily.length}, 1fr)`, '--r': `${r * 60}ms` }}>
      {s.daily.map((d, i) => {
        const r = d.errorRate;
        const c = r == null ? 'gap' : r / s.budget > 2 ? 'crit' : r / s.budget > 1 ? 'warn' : '';
        const text = `${fmtDate(d.date)} · ${r == null ? 'no data' : `${pct(r)} errors · ${mil(d.requests)} req · ${ms(d.p95)}`}`;
        return <i key={d.date} className={c} style={{ '--i': i }} onMouseMove={(e) => onTip({ x: e.clientX, y: e.clientY, text })} onMouseLeave={() => onTip(null)} />;
      })}
    </div>
  );
}

function Row({ s, i, open, toggle, setHover, onTip, dates, colorIndex }) {
  const miniDates = dates;
  const mini = (key) => ({ name: s.service, vals: s.daily.map(METRICS[key].at), sev: 'ok', idx: colorIndex[s.service] ?? 0 });
  return (
    <div className={`item sev-${s.status} ${open ? 'open' : ''}`} data-n={s.service}>
      <button className="row" aria-expanded={open} onClick={toggle} onMouseEnter={() => setHover(s.service)} onMouseLeave={() => setHover(null)}>
        <span className="nm c-nm"><span className={`dot ${dotCls(s)}`} /><span><b>{s.service}</b><small>{s.region}</small></span></span>
        <HealthBar s={s} onTip={onTip} r={i} />
        <span className={`r num c-err ${s.burn >= 2 ? 'up' : ''}`}>{pct(s.errorRate)}</span>
        <span className="bud c-bud"><span className="num bv">{s.budgetUsed == null ? '–' : `${(s.budgetUsed * 100).toFixed(0)}%`}</span>
          <span className="bar"><i className={tone(s.budgetUsed)} style={{ width: `${Math.min(((s.budgetUsed || 0) / 1.5) * 100, 100)}%` }} /></span></span>
        <span className={`r num c-burn ${s.burn >= 2 ? 'up' : s.burn < 1 ? 'fl' : ''}`}>{s.burn.toFixed(1)}×</span>
        <span className={`r num c-p95 ${s.findings.some((f) => f.metric === 'p95') ? 'up' : ''}`}>{ms(s.p95)}</span>
        <span className="r num c-spend">{usd(s.cost)}{s.costMissingDays ? '*' : ''}</span>
      </button>
      <Collapse in={open} transitionDuration={300}>
        <div className="dstats">
          {[['Error budget used', s.budgetUsed == null ? '–' : `${(s.budgetUsed * 100).toFixed(0)}%`], ['Burn rate', `${s.burn.toFixed(1)}×`], ['Requests', mil(s.requests)], ['p95 latency', ms(s.p95)], ['Spend', usd(s.cost) + (s.costMissingDays ? '*' : '')], ['Cost / 1k req', usd(s.costPer1k, 3)]].map(([l, v]) => (
            <div key={l}><span className="lbl">{l}</span><span className="num">{v}</span></div>
          ))}
        </div>
        <div className="dgrid">
          <div>
            <h4>Why it is {s.status === 'ok' ? 'healthy' : 'flagged'}</h4>
            <div className="find">
              {s.findings.length ? s.findings.map((f) => { const t = findingText(f); return (
                <div key={f.metric}><span className={`dot ${f.severity === 'critical' ? 'crit' : 'warn'}`} /><div>{t.title}<p>{t.detail}</p></div></div>); })
                : <div><span className="dot" /><div>Inside budget<p>{s.burn.toFixed(2)}× burn, no worsening trend, no latency or cost spike.</p></div></div>}
            </div>
          </div>
          {['err', 'p95', 'cost'].map((k) => (
            <div key={k}><h4>{k === 'cost' ? 'Daily spend' : METRICS[k].label}</h4>
              {open && <Chart series={[mini(k)]} dates={miniDates} f={METRICS[k].f} yf={METRICS[k].yf} height={150} single />}</div>
          ))}
        </div>
      </Collapse>
    </div>
  );
}

export default function Ledger({ data, open, setOpen, setHover, q, setQ, colorIndex }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'risk', dir: -1 });
  const [tip, setTip] = useState(null);
  const rows = useMemo(() => {
    const get = KEY[sort.key];
    return data.services.filter((s) => filter === 'all' || s.status !== 'ok').sort((a, b) => {
      const x = get(a); const y = get(b);
      if (typeof x === 'string') return x.localeCompare(y) * -sort.dir;
      return ((x ?? -1) - (y ?? -1)) * sort.dir;
    });
  }, [data.services, filter, sort]);
  const toggle = (n) => setOpen((o) => { const x = new Set(o); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const clickCol = (k) => k && setSort((s) => ({ key: k, dir: s.key === k ? -s.dir : -1 }));
  const risky = data.services.filter((s) => s.status !== 'ok').length;

  return (
    <section className="ledger card in" style={{ '--i': 4 }} id="ledger">
      <div className="lhead">
        <h2>Services</h2>
        <SegmentedControl size="xs" color="pulse" value={filter} onChange={setFilter} data={[{ value: 'all', label: 'All' }, { value: 'risk', label: `At risk${risky ? ` · ${risky}` : ''}` }]} aria-label="Filter by status" />
        <TextInput size="xs" w={200} placeholder="Search name or region" leftSection={<IconSearch size={14} />} value={q} onChange={(e) => setQ(e.currentTarget.value)} aria-label="Search services" />
      </div>
      <div className="key"><span><i />Inside budget</span><span><i className="warn" />Over budget</span><span><i className="crit" />More than 2× over</span><span><i className="gap" />No data</span><span className="muted">Click a row for details. Hover a cell for the day.</span></div>
      <div className="cols">
        {COLS.map(([k, label, tip], i) => (
          <Tooltip key={label} label={tip} multiline w={220} withArrow openDelay={250}>
            <button disabled={!k} className={sort.key === k ? 'on' : ''} style={{ textAlign: i === 0 || i === 1 ? 'left' : 'right' }} onClick={() => clickCol(k)}>
              {label}{sort.key === k ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}
            </button>
          </Tooltip>
        ))}
      </div>
      {rows.length ? rows.map((s, i) => <Row key={s.service} i={i} s={s} open={open.has(s.service)} toggle={() => toggle(s.service)} setHover={setHover} onTip={setTip} dates={data.dates} colorIndex={colorIndex} />)
        : <div className="empty">{filter === 'risk' ? 'No services at risk in this range.' : 'No services match.'}</div>}
      {tip && <CellTip tip={tip} />}
    </section>
  );
}
