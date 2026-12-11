import { useEffect, useMemo, useState } from 'react';
import { Alert, SegmentedControl, Skeleton, Stack, Text } from '@mantine/core';
import { Spotlight, spotlight } from '@mantine/spotlight';
import { IconAlertTriangle, IconChartLine, IconCalendar, IconSearch, IconServer } from '@tabler/icons-react';
import { useMantineColorScheme } from '@mantine/core';
import TopBar from './components/TopBar.jsx';
import Headline from './components/Headline.jsx';
import KpiStrip from './components/KpiStrip.jsx';
import Chart from './components/Chart.jsx';
import Ledger from './components/Ledger.jsx';
import ServiceChips from './components/ServiceChips.jsx';
import SplitView from './components/SplitView.jsx';
import { METRICS, buildSeries } from './lib/metrics.js';
import dayjs from 'dayjs';

export default function App() {
  const { toggleColorScheme } = useMantineColorScheme();
  const [meta, setMeta] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [range, setRange] = useState({ from: null, to: null });
  const [slo, setSlo] = useState(99);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [view, setView] = useState('combined');
  const [colorBy, setColorBy] = useState('status');
  const [hidden, setHidden] = useState(new Set());
  const [metric, setMetric] = useState('err');
  const [hover, setHover] = useState(null);
  const [open, setOpen] = useState(new Set());

  useEffect(() => {
    fetch('/api/meta').then((r) => r.json()).then(setMeta).catch((e) => setError(e.message));
  }, []);

  const query = useMemo(() => {
    const p = new URLSearchParams({ slo: String(slo) });
    if (range.from) p.set('from', range.from);
    if (range.to) p.set('to', range.to);
    if (q.trim()) p.set('q', q.trim());
    if (picked.length) p.set('services', picked.join(','));
    return p.toString();
  }, [range, slo, q, picked]);

  useEffect(() => {
    const ctl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/overview?${query}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : r.json().then((b) => Promise.reject(new Error(b.error || `API ${r.status}`)))))
        .then((d) => { setData(d); setError(null); })
        .catch((e) => e.name !== 'AbortError' && setError(e.message))
        .finally(() => setLoading(false));
    }, 120);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query]);

  const colorIndex = useMemo(() => Object.fromEntries((meta?.services ?? []).map((s, i) => [s.name, i])), [meta]);
  const series = useMemo(() => (data ? buildSeries(data.services, metric, colorIndex) : []), [data, metric, colorIndex]);

  const openService = (name) => {
    setQ('');
    setOpen((o) => new Set(o).add(name));
    setTimeout(() => document.querySelector(`.item[data-n="${name}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
  };

  const actions = useMemo(() => [
    { group: 'Services', actions: (meta?.services ?? []).map((s) => ({ id: `s-${s.name}`, label: s.name, description: s.region, leftSection: <IconServer size={16} />, onClick: () => openService(s.name) })) },
    { group: 'Show on chart', actions: Object.entries(METRICS).map(([k, m]) => ({ id: `m-${k}`, label: m.label, leftSection: <IconChartLine size={16} />, onClick: () => { setMetric(k); window.scrollTo({ top: 0, behavior: 'smooth' }); } })) },
    { group: 'Range', actions: [7, 14, 30].map((n) => ({ id: `r-${n}`, label: `Last ${n} days`, leftSection: <IconCalendar size={16} />, onClick: () => setRange(meta ? { from: dayjs(meta.maxDate).subtract(n - 1, 'day').format('YYYY-MM-DD'), to: meta.maxDate } : range) })) },
    { group: 'View', actions: [{ id: 'theme', label: 'Toggle dark mode', onClick: toggleColorScheme }] },
  ], [meta]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = METRICS[metric];
  const empty = data && data.services.length === 0;

  return (
    <div className="wrap">
      <Spotlight actions={actions} nothingFound="Nothing found" highlightQuery searchProps={{ leftSection: <IconSearch size={16} />, placeholder: 'Jump to a service or action…' }} />
      {meta && <TopBar meta={meta} range={range} setRange={setRange} slo={slo} setSlo={setSlo} picked={picked} setPicked={setPicked} dirty={!!(picked.length || range.from || q || slo !== 99)} onReset={() => { setPicked([]); setRange({ from: null, to: null }); setQ(''); setSlo(99); }} />}
      {error && <Alert color="red" icon={<IconAlertTriangle />} title="Could not load data" mt="md">{error}</Alert>}
      {!data && !error && <Stack mt="xl"><Skeleton h={90} /><Skeleton h={110} /><Skeleton h={300} /></Stack>}
      {empty && <Text c="dimmed" ta="center" py={80}>No data for this range or search. Clear the search or pick a wider range.</Text>}
      {data && !empty && (
        <div style={{ opacity: loading ? 0.55 : 1, transition: 'opacity .15s' }}>
          <Headline data={data} onOpen={openService} />
          <KpiStrip data={data} metric={metric} setMetric={setMetric} />
          <section className="chartbox card in" style={{ '--i': 3 }}>
            <div className="chead">
              <div><h2>{m.label} by service</h2><span>{m.sub}{metric === 'bud' ? ` · target ${data.slo}%` : ''}</span></div>
              <div className="right">
                {view === 'combined' && m.mode === 'line' && <SegmentedControl size="xs" color="pulse" value={colorBy} onChange={setColorBy} data={[{ value: 'status', label: 'Focus problems' }, { value: 'service', label: 'Colour by service' }]} aria-label="Line colouring" />}
                <SegmentedControl size="xs" color="pulse" value={view} onChange={setView} data={[{ value: 'combined', label: 'Combined' }, { value: 'split', label: 'Split by service' }]} aria-label="Chart layout" />
              </div>
            </div>
            {view === 'combined'
              ? <Chart key={`${metric}-${data.dates.length}-${data.slo}`} series={series.filter((x) => !hidden.has(x.name))} dates={data.dates} mode={m.mode} f={m.f} yf={m.yf} refLine={m.ref} flag={m.mode === 'line'} label={m.mode === 'line'} highlight={hover} colorBy={colorBy} />
              : <SplitView key={`${metric}-${data.dates.length}-${data.slo}`} series={series} services={data.services} dates={data.dates} metric={metric} hidden={hidden} colorIndex={colorIndex} />}
            <ServiceChips services={data.services} colorIndex={colorIndex} hidden={hidden} setHidden={setHidden} setHover={setHover} colorBy={view === 'combined' && m.mode === 'line' ? colorBy : 'service'} />
            <div className="legend"><span className="muted" style={{ marginLeft: 0 }}>{view === 'combined' ? (colorBy === 'status' && m.mode === 'line' ? (data.services.filter((x) => x.status !== 'ok').length > 3 ? 'Many services are flagged, so each keeps its own colour and the three highest are labelled. Click a service to hide it.' : 'Red or amber = needs attention, grey = healthy. Hover a line or service to see it in colour, click a service to hide it.') : 'Click a service to hide it, hover to isolate its line.') + ' Use Split to read each one on its own scale.' : 'Each chart is scaled to its own data (budget charts always include the 100% line). Click a service to hide it.'}</span></div>
          </section>
          <Ledger data={data} open={open} setOpen={setOpen} setHover={setHover} q={q} setQ={setQ} colorIndex={colorIndex} />
          <div className="foot"><span>Error budget = 1 − target. The {data.slo}% target is an assumption: change it at the top.</span><span>* Spend excludes days with invalid cost.</span><span>p95 across days is a request-weighted average, an approximation.</span></div>
        </div>
      )}
    </div>
  );
}
