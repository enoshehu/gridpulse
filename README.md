# GridPulse

> Germany's grid has a pulse. GridPulse shows you when it beats green.

**Live:** https://enoshehu.github.io/gridpulse/

How green is Germany's electricity right now, how green was it over the last 7 or 30 days, and when are the greenest hours left today? Plus small widgets that answer one question each, calculated with SQL from GridPulse's own growing archive.

What the project is, who it is for, and where it is going: see [VISION.md](VISION.md).

## How it works

```
Energy-Charts API ──> fetch.py ──> checks ──> data/history.csv + data/forecasts.csv (archive)
                                                     │
                                                     └──> analyze.py (SQL) ──> site/data.js ──> site/index.html
```

1. `fetch.py` downloads two things from the free [Energy-Charts API](https://api.energy-charts.info) (Fraunhofer ISE):
   - `public_power`: electricity production by source for the last 30 days (15-minute data, turned into hourly averages)
   - `ren_share_forecast`: forecast of the renewable share for the rest of today
2. It **checks** the data: not too many missing hours, newest data at most 6 hours old, renewable share between 0 and 150 % (it can go above 100 % when Germany exports extra green power), no negative production. If a check fails, the script stops, the workflow fails, and the old site stays online.
3. It adds new rows to the **archive**: measured hours to `data/history.csv`, and forecasts for hours that have not started yet to `data/forecasts.csv`. Old rows are never changed.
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
| `site/` | The web page: `index.html`, `style.css` (two themes as CSS variables), `app.js` (charts with [Apache ECharts](https://echarts.apache.org)) |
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
- The archive starts on 4 November 2026; forecasts are archived from 5 December 2026.

## Data source

[Energy-Charts](https://www.energy-charts.info) by Fraunhofer ISE, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
