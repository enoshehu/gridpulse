# GridPulse

> Germany's grid has a pulse. GridPulse shows you when it beats green.

### [→ Open the live dashboard: enoshehu.github.io/gridpulse](https://enoshehu.github.io/gridpulse/)

[![Update and publish](https://github.com/enoshehu/gridpulse/actions/workflows/update.yml/badge.svg)](https://github.com/enoshehu/gridpulse/actions/workflows/update.yml)
[![Save history](https://github.com/enoshehu/gridpulse/actions/workflows/history.yml/badge.svg)](https://github.com/enoshehu/gridpulse/actions/workflows/history.yml)
[![Data: Energy-Charts, CC BY 4.0](https://img.shields.io/badge/data-Energy--Charts%20%C2%B7%20CC%20BY%204.0-00804a)](https://www.energy-charts.info)
[![Live site](https://img.shields.io/badge/live-GitHub%20Pages-111111)](https://enoshehu.github.io/gridpulse/)

![GridPulse dashboard, dark theme: the ring shows the renewable share, the line shows the last 24 hours and today's forecast, the donut shows where the power came from, the calendar shows every hour of the last 90 days](docs/dashboard-dark.png)

<table>
<tr>
<td width="68%"><img src="docs/day-light.png" alt="The dashboard showing Wednesday 18 November in the light theme: 101 % renewable at 13:00, mostly wind"></td>
<td width="32%"><img src="docs/phone-dark.png" alt="GridPulse on a phone"></td>
</tr>
<tr>
<td><sub>Click any hour in the calendar and the whole dashboard switches to it. Here: 18 November, 101 % renewable at 13:00, 65 % of production from wind. Swiss (light) theme.</sub></td>
<td><sub>On a phone</sub></td>
</tr>
</table>

![What the data says: record hour, greenest and greyest day, streaks, Dunkelflaute, the green clock, daily averages and 90 days of production by source](docs/findings-dark.png)

**How every number is calculated:** [How GridPulse works](https://enoshehu.github.io/gridpulse/about.html), also linked from the ⓘ on each widget.

![The "How GridPulse works" page](docs/about-dark.png)

## Features

- **Dashboard**: the live renewable share of Germany's electricity, the last 24 hours and today's forecast, where the power came from, and the greenest 3 hours left today
- **Calendar of 90 days**: click any hour and the whole dashboard (ring, line, donut, cards) switches to it; every hour has its own link, e.g. [`#day-2026-11-18-13`](https://enoshehu.github.io/gridpulse/#day-2026-11-18-13)
- **Linked charts**: hover the line and the ring and the donut follow the hour under your cursor
- **What the data says**: record hour, greenest and greyest day, streaks, Dunkelflaute, wind vs sun and more, all answered with SQL and linked to the day they are about
- **Forecast**: today's Energy-Charts forecast and how accurate it has been so far
- **Two themes**: Fintech (dark) and Swiss (light); the choice is remembered
- **Readable without colour**: each energy source has an earth colour and its own symbol (☀️ 💧 💨 🌾 🔥 ⚡ 🪨), tested for colour blindness
- **The page shows the answer**: the background turns greener the greener the hour on show
- **Honest data**: values above 100 % are shown as they are, gaps stay gaps, bad data is never published, and there is no made-up 7-day forecast

How green is Germany's electricity right now, how green was it over the last 7 or 30 days, and when are the greenest hours left today? Plus small widgets that answer one question each, calculated with SQL from GridPulse's own growing archive.

What the project is, who it is for, and where it is going: see [VISION.md](VISION.md).

## How it works

```
Energy-Charts API ──> fetch.py ──> checks ──> data/history.csv + data/forecasts.csv (archive)
                                                     │
                                                     └──> analyze.py (SQL) ──> site/data.js ──> site/index.html
```

1. `fetch.py` downloads two things from the free [Energy-Charts API](https://api.energy-charts.info) (Fraunhofer ISE):
   - `public_power`: electricity production by source for the last 90 days (15-minute data, turned into hourly averages)
   - `ren_share_forecast`: forecast of the renewable share for the rest of today
2. It **checks** the data: at most 12 missing hours, newest data at most 6 hours old, renewable share between 0 and 150 % (it can go above 100 % when Germany exports extra green power), no negative production. If a check fails, the script stops, the workflow fails, and the old site stays online.
3. It adds new rows to the **archive**: measured hours to `data/history.csv`, and forecasts for hours that have not started yet to `data/forecasts.csv`. Rows that are already saved are never changed.
4. `analyze.py` loads the archive into SQLite (built into Python) and answers each widget question with a SQL query.
5. Everything the page needs is saved in `site/data.js`.

Two GitHub Actions workflows run it:
- `update.yml`: every hour. Tests, fetches and publishes `site/` to GitHub Pages.
- `history.yml`: once a day. Commits the new archive rows (one commit per day).

**Why not call the API straight from the browser?** The API only allows browser requests from its own website (its CORS header is `access-control-allow-origin: https://www.api.energy-charts.info`), and it is rate-limited to about 2 requests per minute per IP. So one script fetches the data once an hour, and every visitor gets the saved copy.

## Files

| File | What it does |
|---|---|
| `fetch.py` | Download, check, archive, write `site/data.js` |
| `analyze.py` | The widget questions, as SQL queries |
| `tests.py` | Tests for both |
| `site/` | The website: `index.html` (dashboard), `about.html` (how it works), `style.css` (two themes as CSS variables), `app.js` (charts with [Apache ECharts](https://echarts.apache.org)) |
| `docs/` | Screenshots for this README |
| `data/` | The archive: `history.csv`, `forecasts.csv` |
| `.github/workflows/` | `update.yml` (hourly), `history.yml` (daily) |

## Run it locally

Needs Python 3.9+. Nothing to install.

```bash
python fetch.py
```

Then open `site/index.html` in your browser (a double-click works). The button at the top switches between the Fintech (dark) and Swiss (light) theme.

Run the tests:

```bash
python -m unittest tests
```

See the widget answers on their own:

```bash
python analyze.py
```

## Limits

- The "latest measurement" is usually 1 to 2 hours old, because that is when measured data arrives.
- The forecast covers only the rest of the current day.
- Germany is one electricity market, so there is no city or regional view.
- The archive starts on 6 September 2026 (the first 60 days were backfilled from the same API); forecasts are archived from 5 December 2026.
- Energy-Charts only forecasts the rest of the current day, so there is no 7-day forecast.

## Data source and links

- Data: [Energy-Charts](https://www.energy-charts.info) by [Fraunhofer ISE](https://www.ise.fraunhofer.de/en.html), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). API: [api.energy-charts.info](https://api.energy-charts.info)
- A second official view of the German grid: [SMARD](https://www.smard.de/en) by the Federal Network Agency
- Built with [Python](https://www.python.org/) (standard library only), [SQLite](https://www.sqlite.org/), [Apache ECharts](https://echarts.apache.org/), [GitHub Actions](https://docs.github.com/en/actions) and [GitHub Pages](https://pages.github.com/)
- Scope, milestones and every design decision: [VISION.md](VISION.md)
