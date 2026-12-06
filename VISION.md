# GridPulse: what it is and what it will be

> **Germany's grid has a pulse. GridPulse shows you when it beats green.**
>
> Watch Germany's power turn green, hour by hour.

## The question it answers

1. **Now:** how green is Germany's electricity at the moment?
2. **Past:** how green were the last 7 and 30 days, and which sources carried them?
3. **Next:** when are the greenest hours still to come today?

"Green" means exactly one thing: the **renewable share of load**, i.e. the % of electricity use covered by wind, solar, hydro and biomass, as published by Energy-Charts.

## The page

1. **Top (visible without scrolling):** the latest renewable share, plus a chart of the **last 24 hours**.
2. **Widgets:** small cards, one question each: "greenest 3 hours left today", "where the power came from in the last 24 hours".
3. **What the data says:** analyst widgets, calculated with SQL from my own archive (see the widget list).
4. **The past:** 7 or 30 days, renewable share and production by source.
5. **Footer:** a clear data-source label (Energy-Charts, Fraunhofer ISE, CC BY 4.0) and what "renewable share" means.

"Live" means: the data updates every hour, the page reloads itself every 10 minutes, and the charts animate. It is **not** real-time. Measured data arrives about 1 to 2 hours late, and the page says so.

## Who it is for

- **Recruiters and hiring managers** for junior data-engineering, data-analyst and frontend roles, especially in German energy companies (the original trigger was an E.ON application).
- **Me**, as proof that I can take a real data source from API to live website on my own.

## What it shows about me: three small but real parts

Build order: engineering first, then analysis, then frontend. Charts built on unreliable data are worthless.

| Part | What it proves | How |
|---|---|---|
| Data engineering | I can fetch, check and keep data reliably | Hourly GitHub Action, data checks that fail loudly, my own stored history |
| Data analysis | I can turn data into findings with numbers | Widgets answering one question each, computed with SQL (SQLite) from my own history |
| Frontend | I can present data clearly | One page, plain HTML/CSS/JS + Apache ECharts, two themes, works on a phone |

## What it is NOT (scope limits)

- No forecasting model of my own. The forecast comes from Energy-Charts.
- No city or regional view. Germany is one electricity market and one price zone: the renewable share is the same for Essen and for Munich, so a city search would show the same number everywhere. That would be a fake feature.
- No customisable widgets or user accounts. Maybe later; not before the basics are finished.
- No CO₂ intensity. Renewable share only.
- No second data source for now (SMARD is a possible later addition, not a goal).
- No backend server, no database server, no React.

Any new feature needs a one-line "why" before it goes in.

## How it works

```
Energy-Charts API ──(every hour)──> fetch.py ──> checks ──> data/history.csv + data/forecasts.csv (my archive)
                                                                      │
                                                    analyze.py (SQL) <┘──> site/data.js ──> GitHub Pages
```

Why not let the browser call the API directly? The API only allows browser requests from its own website (CORS) and is rate-limited to about 2 requests per minute per IP. Verified 2026-11-30.

## Milestones

| # | Milestone | Done when | Status |
|---|---|---|---|
| 1 | Working page | Live data, 7/30-day charts, forecast, greenest 3 hours, tests pass | ✅ Done (2026-11-30) |
| 2 | Repo + live site | Code is on GitHub in its own repo, site is live on GitHub Pages | ✅ Done (2026-12-05) |
| 3 | Reliable data | Checks for missing hours, impossible values, negative production and stale data. A failed check fails the workflow. History is appended to `data/history.csv` once a day (one commit per day, not 24). | ✅ Done (2026-12-05) |
| 4 | Analyst widgets | `analyze.py` loads the archive into SQLite (built into Python), answers the widget questions with SQL queries, and writes the answers for the page | ✅ Done (2026-12-05) |
| 5 | Design pass | Fixed logo, two themes (Fintech dark, Swiss light), linked charts: hovering the 24-hour line moves the ring and the mix bar | ✅ Done (2026-12-05) |
| 6 | What I learned | I write the findings and lessons in my own words | To do |

### Analyst widgets (one widget = one question)

All 8 are built. Number 7 shows "Collecting" until enough forecasts are archived.

1. **When should I charge?** Which hour of the day is greenest on average?
2. **Weekend vs weekday:** are weekends greener, and by how much?
3. **Wind or sun?** Which one carried the renewables this month?
4. **Over 100 %:** how many hours this month did Germany make more green power than it used?
5. **Green streak:** longest run of hours above 50 % renewable.
6. **Dunkelflaute watch:** hours with almost no wind and sun (wind + solar under 10 % of use), and who filled the gap: coal or gas?
7. **How good is the forecast?** Compare the Energy-Charts forecast with what was really measured. Only forecasts saved *before* the hour started count, otherwise the "forecast" is just a copy of the result.
8. **This week vs last week:** greener or dirtier, and by how many percentage points?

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
| 2026-12-05 | Tagline: "Germany's grid has a pulse. GridPulse shows you when it beats green." | Owner liked it best |
| 2026-12-05 | Renewable share may go up to 150 %, not 100 % | Real data reached 102.4 %: on very green hours Germany exports the extra |
| 2026-12-05 | Show values above 100 % as they are; the axis grows past 100 when needed | They are real. Cutting or averaging them would make the data wrong |
| 2026-12-05 | Main view = last 24 hours, then widgets | One clear answer before scrolling |
| 2026-12-05 | No city view, no custom widgets for now | No real city-level data exists; custom widgets add accounts and complexity |
| 2026-12-05 | SQL (SQLite) for the analysis, CSV stays the archive | Shows SQL skills; a CSV is readable on GitHub and easy to diff |
| 2026-12-05 | Archive the forecast, only for hours that have not started | Lets me measure forecast accuracy honestly; nobody can collect this data afterwards |

## Still open

- Which of the "make it bigger" ideas comes next (see below).

## Make it bigger: ideas, best first

The goal is more *depth*, not more features. Each idea builds on what exists.

1. **Findings write-up.** A short "What I found" section in the README with the real numbers (greenest hour, weekend effect, Dunkelflaute hours), written in my own words. A recruiter reads this before looking at any code.
2. **Forecast accuracy over months.** The forecast archive grows every day. After a few months GridPulse can answer "how often is the green-hours forecast wrong, and when?" Nobody can collect that data after the fact.
3. **Pipeline health widget.** Archive size, missing hours, last successful run. Shows that the data engineering part is reliable, in public.
4. **Monthly report.** `analyze.py` writes a short Markdown report per month into `reports/`. A history of findings that builds itself.
5. **Seasons.** Once the archive covers winter and summer: when does solar overtake wind?
6. **Germany vs a neighbour** (for example France, mostly nuclear). Same API, one extra parameter. Only after 1 to 5.
| 2026-12-05 | Apache ECharts instead of Chart.js | Linked hover between charts, heat map and dial built in; still one file from a CDN, no build step |
| 2026-12-05 | Logo never changes: black "Grid", green "Pulse" (#00804a), Inter Tight | One identity across themes; a white plate keeps it readable on the dark theme |
| 2026-12-05 | Two themes only: Fintech (dark, default) and Swiss (light) | Every extra theme is more to test; colours live only in CSS variables |
| 2026-12-05 | No 3D charts, no layout switcher | 3D makes values harder to read; a layout switcher adds code without new information |
| 2026-12-05 | Energy-source colours stay the same meaning in both themes | Coal is always red, wind always blue; checked for contrast on both backgrounds |
| 2026-12-05 | One "How it works" page (about.html), linked from an ⓘ on every widget | One place to maintain; each ⓘ jumps straight to its own section |
| 2026-12-05 | Logo on the dark theme: thin white outline around "Grid", no plate | Keeps black "Grid" readable without changing the logo |
| 2026-12-06 | Dark theme: the same white outline around "Pulse" too | Owner's decision: both halves of the wordmark look the same on the dark theme |
| 2026-12-05 | Widget texts change with the result (e.g. weekend greener or not) | Every answer must stay true as the data changes |
| 2026-12-05 | Dashboard can show any hour of the last 90 days, chosen in a clickable calendar | Users can explore the past with the same widgets; "now" stays the default |
| 2026-12-05 | Fetch 90 days and backfill the archive once from the same API | 90 days to explore; same source, same checks, saved rows never change |
| 2026-12-05 | Donut for "where the power came from" (part of production), ring for the renewable share of use | Owner wanted a pie; the donut shows parts of production, the ring a single share of use, labelled separately so the two are not confused |
| 2026-12-05 | Three tabs (Dashboard, What the data says, Forecast) plus the How it works page | One page per question instead of one long scroll |
| 2026-12-05 | No 7-day forecast | Energy-Charts only forecasts the rest of today; an own model would be a separate project, and a guess shown as a forecast would not be honest |
| 2026-12-05 | Findings link to the hour or day they are about | Every number can be checked on the dashboard in one click |
| 2026-12-05 | Energy-source colours replaced by earth colours: sun gold, water blue, air grey (wind), crop green, flame orange (gas), lignite brown (coal), muted plum (Other) | Supersedes "coal red, wind blue". A colour-blindness test showed the old dark palette had two pairs that looked identical (Wind/Other for red-blind, Hydro/Gas for green-blind). The new colours come from a small search: closest to their real-world colour, every pair kept apart under red-green and blue-yellow colour blindness, at least 3:1 contrast to the card (light-theme solar is 2:1 so it stays sunny) |
| 2026-12-05 | Wind is grey (owner's choice: "air gets grey") | Known cost: the site uses grey for "not green", and wind is the biggest green source, so very green days show a lot of grey. Kept light and cool so it differs from fossil browns |
| 2026-12-05 | One emoji per energy source: ☀️ Solar, 💧 Hydro, 💨 Wind, 🌾 Biomass, 🔥 Gas, ⚡ Other, 🪨 Coal | Shape next to colour, so charts read without colour. 🔥 not ⛽: a fuel pump means petrol, which belongs to Other. Emojis only where they carry meaning: sources, tabs, finding headers; never in the logo, numbers or axes. Hidden from screen readers |
| 2026-12-05 | Donut: big emoji inside slices of 6 % or more, outside on a short line below 6 % | Small slices are too thin to hold a symbol without spilling over |
| 2026-12-05 | 3D feel on cards, not charts: shadow depth, lift and glow on hover; small stat tiles also lean towards the cursor | Chart cards never tilt, so chart hover stays exact. Only with a mouse, off with reduced motion. Swiss gets a flat offset shadow instead of a glow |
| 2026-12-05 | Background turns greener with the renewable share of the hour shown (default: now) | The page itself shows the answer. Kept faint so text contrast does not change |
| 2026-12-05 | Wordmark bigger; "GP" mark (black G, green P, set tight, on a white tile) only as the browser tab icon | Owner's decision. The page header shows only the wordmark: one word, black "Grid", green "Pulse" |
| 2026-12-05 | Everything stays inside its card: tooltips confined to their chart, big numbers sized to the card, charts redraw when their card changes size | A chart or tooltip spilling out of its box looks broken |

