# GridPulse

How green is Germany's electricity right now, how green was it over the last 7 or 30 days, and when are the greenest hours left today?

What the project is, who it is for, and where it is going: see [VISION.md](VISION.md).

## How it works

```
Energy-Charts API  -->  fetch.py  -->  site/data.js  -->  site/index.html (Chart.js)
```

- `fetch.py` downloads two things from the free [Energy-Charts API](https://api.energy-charts.info) (Fraunhofer ISE):
  - `public_power`: electricity production by source for the last 30 days (15-minute data, turned into hourly averages)
  - `ren_share_forecast`: forecast of the renewable share for the rest of today
- It **checks** the data before using it: not too many missing hours, newest data at most 6 hours old, renewable share between 0 and 150 % (it can go above 100 % when Germany exports extra green power), no negative production. If a check fails, the script stops, the workflow fails, and the old site stays online.
- It saves the page data into `site/data.js`, and adds new hours to my own archive `data/history.csv` (old rows are never changed).
- `update.yml` runs this every hour and publishes `site/` to GitHub Pages.
- `history.yml` runs once a day and commits the new rows of `data/history.csv` (one commit per day).

**Why not call the API straight from the browser?** The API only allows browser requests from its own website (its CORS header is `access-control-allow-origin: https://www.api.energy-charts.info`). It is also rate-limited to about 2 requests per minute per IP. So one script fetches the data once an hour, and every visitor gets the saved copy.

## Run it locally

Needs Python 3.9+. Nothing to install.

```bash
python fetch.py
```

Then open `site/index.html` in your browser (a double-click works).

Run the tests:

```bash
python -m unittest
```

## Publish it

In the GitHub repo, go to Settings → Pages → Source and choose **GitHub Actions**. The workflow in `.github/workflows/update.yml` does the rest.

## Limits

- The "latest measurement" is usually 1 to 2 hours old, because that is when measured data arrives.
- The forecast covers only the rest of the current day.
- Data covers all of Germany, with no regional breakdown.

## Data source

Data: [Energy-Charts](https://www.energy-charts.info), Fraunhofer ISE. Check their terms before you reuse the data.
