import Chart from './Chart.jsx';
import { METRICS } from '../lib/metrics.js';

// One small chart per service, each on its own scale, so close lines can be read separately.
export default function SplitView({ series, services, dates, metric, hidden, colorIndex, slo }) {
  const m = METRICS[metric];
  return (
    <div className="split">
      {series.filter((s) => !hidden.has(s.name)).map((s) => {
        const svc = services.find((x) => x.service === s.name);
        const last = [...s.vals].reverse().find((v) => v != null);
        return (
          <div key={s.name} className={`tile sev-${svc.status}`}>
            <div className="th"><i style={{ background: `var(--c${colorIndex[s.name] % 8})` }} /><b>{s.name}</b><span className="num">{last == null ? '–' : m.f(last)}</span></div>
            <p className="tsub">{svc.region} · {svc.status === 'ok' ? 'healthy' : svc.status === 'critical' ? 'critical' : 'watch'}</p>
            <Chart series={[s]} dates={dates} mode="line" f={m.f} yf={m.yf} refLine={m.ref} height={132} single color={`var(--c${colorIndex[s.name] % 8})`} />
          </div>
        );
      })}
    </div>
  );
}
