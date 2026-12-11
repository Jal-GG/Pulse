import { Button, Popover } from '@mantine/core';
import { IconHelpCircle } from '@tabler/icons-react';

const TERMS = [
  ['Error budget', 'The share of requests allowed to fail. A 99% target gives a 1% budget.'],
  ['Budget used', 'Errors so far ÷ the allowed errors. 100% means the budget is gone.'],
  ['Burn rate', 'How fast the budget is being spent. 1× is exactly on budget. 2× would use it up in half the time.'],
  ['p95 latency', '95% of requests were faster than this. It shows how slow the slow requests are.'],
  ['Critical / Watch', 'Critical: burning at 2× or more, or a sharp jump in errors or latency. Watch: burning at 1× or more, or a clear worsening.'],
  ['Status bar', 'One cell per day. Green = inside budget, amber = over it, red = more than 2× over, hatched = no data.'],
  ['Trend comparison', 'The latest period against the one before it, usually 7 days vs 7 days, so weekends do not distort it.'],
];

export default function Guide() {
  return (
    <Popover width={340} position="bottom-end" shadow="md" radius="md">
      <Popover.Target>
        <Button variant="default" size="xs" leftSection={<IconHelpCircle size={14} />}>Guide</Button>
      </Popover.Target>
      <Popover.Dropdown>
        <dl className="guide" style={{ margin: 0 }}>
          {TERMS.map(([t, d]) => (<div key={t}><dt>{t}</dt><dd>{d}</dd></div>))}
        </dl>
      </Popover.Dropdown>
    </Popover>
  );
}
