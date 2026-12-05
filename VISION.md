# GridPulse: what it is and what it will be

> **Germany's grid has a pulse. GridPulse shows you when it beats green.**
> (Proposed tagline, not yet chosen. The other candidates are at the bottom.)

## The question it answers

1. **Now:** how green is Germany's electricity at the moment?
2. **Past:** how green were the last 7 and 30 days, and which sources carried them?
3. **Next:** when are the greenest hours still to come today?

"Green" means exactly one thing: the **renewable share of load**, i.e. the % of electricity use covered by wind, solar, hydro and biomass, as published by Energy-Charts.

## Who it is for

- **Recruiters and hiring managers** for junior data-engineering, data-analyst and frontend roles, especially in German energy companies (the original trigger was an E.ON application).
- **Me**, as proof that I can take a real data source from API to live website on my own.

## What it shows about me: three small but real parts

Build order: engineering first, then analysis, then frontend. Charts built on unreliable data are worthless.

| Part | What it proves | How |
|---|---|---|
| Data engineering | I can fetch, check and keep data reliably | Hourly GitHub Action, data checks that fail loudly, my own stored history |
| Data analysis | I can turn data into findings with numbers | 3 written findings, computed by a script, shown on the page |
| Frontend | I can present data clearly | One page, plain HTML/CSS/JS + Chart.js, works on a phone |

## What it is NOT (scope limits)

- No forecasting model of my own. The forecast comes from Energy-Charts.
- No regional breakdown. All of Germany only.
- No CO₂ intensity. Renewable share only.
- No second data source for now (SMARD is a possible later addition, not a goal).
- No backend server, no database server, no React, no user accounts.

Any new feature needs a one-line "why" before it goes in.

## How it works

```
Energy-Charts API ──(every hour, GitHub Actions)──> fetch.py ──> checks ──> site/data.js ──> GitHub Pages
                                                                      └──> data/history.csv (my own archive)
```

Why not let the browser call the API directly? The API only allows browser requests from its own website (CORS) and is rate-limited to about 2 requests per minute per IP. Verified 2026-11-30.

## Milestones

| # | Milestone | Done when | Status |
|---|---|---|---|
| 1 | Working page | Live data, 7/30-day charts, forecast, greenest 3 hours, tests pass | ✅ Done (2026-11-30) |
| 2 | Repo + live site | Code is on GitHub in its own repo, site is live on GitHub Pages | ⏳ Waiting for the repo |
| 3 | Reliable data | Checks for gaps, values outside 0–100 %, negative production and stale data. A failed check fails the workflow. History is appended to `data/history.csv` once a day (one commit per day, not 24). | To do |
| 4 | Findings | `analyze.py` answers the 3 questions below from my own history. The numbers appear on the page and in the README. | To do |
| 5 | Design pass | I restyle the page myself and write "What I learned" in my own words | To do |

### The 3 analyst questions (milestone 4)

1. What is the greenest hour of the day, on average?
2. Are weekends greener than weekdays, and by how much?
3. Did wind or solar carry the renewables this month?

## Decisions so far

| Date | Decision | Why |
|---|---|---|
| 2026-11-30 | Germany's renewable share, not EV chargers or Signal Ops | My actual idea; earlier versions were drift |
| 2026-11-30 | One data source: Energy-Charts (Fraunhofer ISE) | Has past, forecast and sources in one free API, no key |
| 2026-11-30 | Use their forecast, no own model | Own model is a separate, much larger project |
| 2026-11-30 | Option B: script fetches hourly, the site reads saved data | API blocks browser calls (CORS) and is rate-limited |
| 2026-11-30 | Plain HTML/CSS/JS + Chart.js | Simple, no build step |
| 2026-11-30 | Portfolio covers data engineering, analysis and frontend | Each part kept small but real |
| 2026-12-01 | Name: GridPulse, one word | Owner's decision |
| 2026-12-05 | Own repo, separate from SIGNAL-OPS | Signal Ops stays visible as earlier, finished work |

## Still open

- **Tagline.** Other candidates:
  - "Wind, sun or coal? See where Germany's power is coming from right now, how green the last month really was, and when the next green hour hits."
  - "Every hour, Germany's electricity gets a little greener or a little dirtier. GridPulse catches it live, remembers the past month, and tells you when to plug in."
  - "Don't guess when your power is clean. Watch it happen."
- **Repo name:** `gridpulse` (proposed; lowercase to match the kebab-case cleanup of my other repos).
