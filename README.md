# Pulse: morning ops check

A one-page dashboard for an operations lead with ten minutes each morning. It answers three questions in order: **what is wrong, how bad is it, and can I trust the numbers?**

Built for 30 days of usage data across 8 services (`data/service-usage.json`).

**Live demo:** https://jal-gg.github.io/Pulse/ (the hosted version runs the same data logic in your browser, since GitHub Pages has no server).

## Run it

```bash
npm install && npm start
```

Open http://localhost:3000. The first start builds the UI, so give it a few seconds.

```bash
npm test        # 15 tests, no extra dependencies
npm run dev     # hot reload (UI on :5173, API on :3000)
```

Needs Node 18 or newer.

## What you see

| Area | What it does |
|---|---|
| **Headline** | One generated sentence, for example "search is burning its error budget 2.7× too fast". It changes with every filter. A "Where to look" line suggests a first step. |
| **KPI strip** | Error rate, Budget used, p95 latency, Traffic, Spend, each compared with the previous period. Click one to switch the chart below. |
| **Chart** | Problem services in red or amber, healthy ones grey. Hover for exact values. Switch to "Colour by service" or "Split by service" when lines overlap. Click a service chip to hide it. |
| **Service table** | One row per service with a 30-day status bar (a cell per day: green inside budget, amber over, red more than 2× over, hatched no data), budget used, burn rate, p95 and spend. Click a row for the reasons it was flagged and mini charts. |
| **Filters** | Service (multi-select with search, Select all, Clear all), date range (presets or custom), search by name or region, At-risk toggle, reliability target. |
| **Helpers** | Guide popover that explains each term, hover help on column headers, **Ctrl+K** jump palette, dark mode, Data trust popover. |

Works on phone, tablet and desktop.

## The numbers, in plain words

- **Error budget**: the share of requests allowed to fail. A 99% target gives a 1% budget.
- **Budget used**: errors so far ÷ allowed errors. 100% means the budget is gone.
- **Burn rate**: how fast the budget is being spent. 1× is exactly on budget, 2× is twice as fast.
- **Critical / Watch**: Critical means burning at 2× or more, or a sharp jump in errors or latency. Watch means burning at 1× or more, or a clear worsening.
- **Trend**: the latest period against the one before it, normally 7 days against 7 days so the weekday and weekend swing cancels out. Short ranges are split in half.

**Assumption:** the data has no SLO, so the target defaults to 99% (selectable: 99, 99.5, 99.9). At 99%, `search` is critical, and `reports` and `media-resize` sit close to their limit.

## Data problems found and what I did

The data has a few rough edges. Nothing is guessed silently; every fix is listed in the app under **Data trust**.

| Problem | What I did |
|---|---|
| Exact duplicate row (payments-api, Oct 12) | Removed one copy. |
| `Payments-API` on Oct 19 clashes with the real `payments-api` row, and its numbers look like web-gateway, which has no Oct 19 row | Left it out of every metric and flagged it. I did not reassign it, because that would be a guess. |
| Negative cost (search, Oct 9: -130.28) | Blanked it, not `abs()`. Spend is shown as a lower bound. |
| `p95_ms` is null (media-resize Oct 5, auth-api Oct 15) | Left blank and skipped in latency averages, never treated as 0. |
| Out-of-order rows (a ledger row dated Oct 25 sits after Oct 26) | Sorted by date. |
| A service has no row for a day | Shown as a gap, never as zero. |

Impossible rows (errors above requests, bad dates) are dropped. I checked regions, row shape and volume outliers, and found nothing else.

## How it is built

```
server/clean.js     cleaning, returns rows and a report of what it did
server/metrics.js   pure maths: aggregation, windows, trends, burn rate
server/service.js    the whole "API" as plain functions (also runs in the browser)
server/app.js       Express wrapper around it
web/                React + Mantine UI, charts are plain SVG
data/               the source JSON
design/             early prototypes (not used by the app)
```

API:

- `GET /api/meta`: services, date bounds, SLO targets, data-quality report
- `GET /api/overview?services=a,b&from=YYYY-MM-DD&to=YYYY-MM-DD&q=text&slo=99`: KPIs, per-service stats, findings and daily series. The UI builds all its wording from these fields. Bad input returns 400.

Hosting: a GitHub Actions workflow (`.github/workflows/pages.yml`) runs the tests, builds a static copy (`VITE_STATIC=1`) and deploys it to GitHub Pages on every push to `main`.

Charts are hand-written SVG because I needed gaps, stacking and line highlighting that the stock chart library could not do. Everything else uses Mantine components.

## Tests

`npm test` runs 15 tests with Node's built-in runner:

- Data handling: duplicates, name casing, negative cost, null p95, quarantine, trend onset, the real dataset.
- Maths: burn rate, SLO changes, gaps, windows.
- API end to end: service filter, date range, search, SLO, input validation.

## Caveats and what I would change

- p95 across days and services is a request-weighted average of daily p95s. A true p95 needs the raw latency distribution.
- Thresholds (1.5× error jump, +30% latency, 2× burn) are hard-coded in `server/metrics.js`. They should be per service.
- The 99% target is an assumption. I would ask the service owners for real SLOs.
- **The one thing I would change:** get the data owner to confirm the quarantined Oct 19 row and fix the upstream pipeline that emits mixed-case service names. Cleaning downstream hides a real bug.
- Not done: browser tests, authentication, live data refresh.

## Idea for frty2 (Assure inspections, WAWM shared inbox)

The same pattern fits: a sentence that says what changed, a status bar per queue or site (overdue inspections, inbox threads unanswered for N hours), a burn-rate style view of SLA-breach risk, and a "data we could not trust" panel so the reader knows what the numbers leave out.

## Built with

Claude Code (the brief suggests Codex; I used the tool I had). Plan, data decisions and checks are described above.
