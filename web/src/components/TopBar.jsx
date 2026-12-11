import { useEffect, useState } from 'react';
import { ActionIcon, Badge, Button, Kbd, Popover, SegmentedControl, Text, Tooltip, useMantineColorScheme } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { spotlight } from '@mantine/spotlight';
import { IconMoon, IconSearch, IconShieldCheck, IconSun, IconX } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { fmtDate } from '../lib/format.js';
import Guide from './Guide.jsx';
import ServiceFilter from './ServiceFilter.jsx';

const PRESETS = [7, 14, 30];
const FIX = { conflicting_duplicate: 'Left out', exact_duplicate: 'Removed', service_name_case: 'Renamed', invalid_cost: 'Blanked', missing_p95: 'Left blank', invalid_p95: 'Left blank', invalid_row: 'Dropped', missing_days: 'Shown as gap' };
const iso = (d) => dayjs(d).format('YYYY-MM-DD');

function Field({ label, hint, children, grow }) {
  return (
    <div className={`field ${grow ? 'grow' : ''}`}>
      <span className="lbl">{label}{hint && <Tooltip label={hint} multiline w={240} withArrow><span className="hint" tabIndex={0} aria-label={hint}>?</span></Tooltip>}</span>
      {children}
    </div>
  );
}

export default function TopBar({ meta, range, setRange, slo, setSlo, picked, setPicked, dirty, onReset }) {
  const { colorScheme, toggleColorScheme } = useMantineColorScheme();
  const dark = colorScheme === 'dark';
  const [pick, setPick] = useState([null, null]);
  useEffect(() => setPick([range.from ? dayjs(range.from).toDate() : null, range.to ? dayjs(range.to).toDate() : null]), [range.from, range.to]);

  const full = dayjs(meta.maxDate).diff(meta.minDate, 'day') + 1;
  const span = range.from && range.to ? dayjs(range.to).diff(range.from, 'day') + 1 : full;
  const active = !range.from ? String(full) : range.to === meta.maxDate && (PRESETS.includes(span) || span === full) ? String(span) : 'custom';
  const presets = [...PRESETS.filter((n) => n < full), full].map((n) => ({ value: String(n), label: `${n}d` }));
  if (active === 'custom') presets.push({ value: 'custom', label: 'Custom' });
  const setPreset = (v) => {
    if (v === 'custom') return;
    const n = +v;
    setRange(n >= full ? { from: null, to: null } : { from: iso(dayjs(meta.maxDate).subtract(n - 1, 'day')), to: meta.maxDate });
  };
  const fixes = meta.quality.issues.filter((i) => i.type !== 'missing_days').reduce((t, i) => t + i.count, 0);

  return (
    <>
      <div className="top">
        <div className="brand"><i />Pulse<span className="sub">Morning ops check</span></div>
        <div className="util">
          <Guide />
          <Popover width={360} position="bottom-end" shadow="md" radius="md">
            <Popover.Target>
              <Button variant="default" size="xs" leftSection={<IconShieldCheck size={14} />} aria-label="Data trust details">Data trust<Badge size="xs" variant="light" color="yellow" ml={8}>{fixes} fixes</Badge></Button>
            </Popover.Target>
            <Popover.Dropdown>
              <Text fw={600} size="sm" mb={4}>Source data had rough edges</Text>
              <Text size="xs" c="dimmed" mb={8}>{meta.quality.rawRows} rows in, {meta.quality.cleanRows} used. Nothing is guessed silently.</Text>
              {meta.quality.issues.map((i) => {
                const e = i.examples[0];
                return (
                  <div className="q" key={i.type}>
                    <span><Badge size="xs" variant="light" mr={6}>{FIX[i.type] ?? 'Handled'}</Badge>{i.message.replace(/\s*\(.*\)/, '')}</span>
                    <span>{i.count}× · {e.service} {fmtDate(e.date)}</span>
                  </div>
                );
              })}
            </Popover.Dropdown>
          </Popover>
          <ActionIcon variant="default" size={30} onClick={toggleColorScheme} aria-label="Toggle dark mode">{dark ? <IconSun size={16} /> : <IconMoon size={16} />}</ActionIcon>
          <Button variant="default" size="xs" leftSection={<IconSearch size={14} />} rightSection={<Kbd size="xs">Ctrl K</Kbd>} onClick={spotlight.open} aria-label="Jump to a service or action">Jump to</Button>
        </div>
      </div>

      <div className="fbar card in" style={{ '--i': 0, gridTemplateColumns: dirty ? 'minmax(200px,1.1fr) minmax(300px,1.6fr) minmax(220px,1fr) auto' : 'minmax(200px,1.1fr) minmax(300px,1.6fr) minmax(220px,1fr)' }} role="group" aria-label="Filters">
        <Field label="Service">
          <ServiceFilter services={meta.services} picked={picked} setPicked={setPicked} />
        </Field>
        <Field label="Date range">
          <div className="pair">
            <SegmentedControl size="xs" color="pulse" value={active} onChange={setPreset} data={presets} aria-label="Date range preset" />
            <DatePickerInput type="range" size="xs" className="datepick" placeholder="Pick dates" valueFormat="MMM D" clearable aria-label="Custom date range"
              minDate={dayjs(meta.minDate).toDate()} maxDate={dayjs(meta.maxDate).toDate()} value={pick}
              onChange={(v) => { setPick(v); const [a, b] = v; if (a && b) setRange({ from: iso(a), to: iso(b) }); if (!a && !b) setRange({ from: null, to: null }); }} />
          </div>
        </Field>
        <Field label="Reliability target" hint="Success-rate target. Error budget = 1 − target. The data does not state an SLO, so this is an assumption you can change.">
          <SegmentedControl fullWidth size="xs" color="pulse" value={String(slo)} onChange={(v) => setSlo(+v)} data={meta.sloTargets.map((v) => ({ value: String(v), label: `${v}%` }))} aria-label="Reliability target" />
        </Field>
        {dirty && <Button variant="subtle" size="xs" leftSection={<IconX size={14} />} onClick={onReset}>Reset</Button>}
      </div>
    </>
  );
}
