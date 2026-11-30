"""Grid Pulse: download German electricity data from Energy-Charts
and save it as site/data.js for the web page.

Run:  python fetch.py
Uses only the Python standard library.
"""
import json
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

API = "https://api.energy-charts.info"
DAYS = 30  # how many days of history to download

# Energy-Charts names -> the simpler groups shown on the page
GROUPS = {
    "Wind": ["Wind onshore", "Wind offshore"],
    "Solar": ["Solar"],
    "Biomass": ["Biomass"],
    "Hydro": ["Hydro Run-of-River", "Hydro water reservoir"],
    "Coal": ["Fossil brown coal / lignite", "Fossil hard coal", "Fossil coal-derived gas"],
    "Gas": ["Fossil gas"],
    "Other": ["Fossil oil", "Geothermal", "Waste", "Others"],
}


def get_json(path):
    """Download one API URL. The API allows only ~2 requests per minute,
    so on HTTP 429 we wait and try again."""
    url = API + path
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 3:
                raise
            wait = int(error.headers.get("Retry-After") or 60)
            print(f"Rate limited, waiting {wait} s ...")
            time.sleep(wait)


def hourly(times, values):
    """Turn 15-minute data into hourly averages. Missing values (None) are skipped."""
    hours = {}
    for t, v in zip(times, values):
        if v is not None:
            hours.setdefault(t - t % 3600, []).append(v)
    hour_list = sorted(hours)
    averages = [round(sum(hours[h]) / len(hours[h]), 1) for h in hour_list]
    return hour_list, averages


def greenest_window(times, shares, hours=3):
    """Find the `hours`-long stretch with the highest average renewable share.
    Returns (start_time, average) or (None, None) if there is not enough data."""
    best_start, best_avg = None, None
    for i in range(len(times) - hours + 1):
        avg = sum(shares[i:i + hours]) / hours
        if best_avg is None or avg > best_avg:
            best_start, best_avg = times[i], avg
    if best_avg is None:
        return None, None
    return best_start, round(best_avg, 1)


def main():
    end = date.today()
    start = end - timedelta(days=DAYS)

    # 1) Past: production per source + renewable share
    power = get_json(f"/public_power?country=de&start={start}&end={end}")
    series = {p["name"]: p["data"] for p in power["production_types"]}
    times = power["unix_seconds"]

    hour_times, share = hourly(times, series["Renewable share of load"])
    sources = {}
    for group, names in GROUPS.items():
        total = [0.0] * len(times)
        for name in names:
            for i, v in enumerate(series.get(name, [])):
                total[i] += v or 0
        # MW -> GW, so the numbers on the page are easier to read
        sources[group] = [round(v / 1000, 2) for v in hourly(times, total)[1]]

    # 2) Future: renewable share forecast (usually covers the rest of today)
    forecast = get_json("/ren_share_forecast?country=de")
    f_times, f_share = hourly(forecast["unix_seconds"], forecast["ren_share"])
    now = time.time()
    future = [(t, s) for t, s in zip(f_times, f_share) if t + 3600 > now]
    f_times = [t for t, s in future]
    f_share = [s for t, s in future]
    best_start, best_avg = greenest_window(f_times, f_share)

    data = {
        "updated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "now": {"time": hour_times[-1], "share": share[-1]},
        "average_30d": round(sum(share) / len(share), 1),
        "history": {"time": hour_times, "share": share, "sources": sources},
        "forecast": {"time": f_times, "share": f_share},
        "greenest": {"start": best_start, "hours": 3, "share": best_avg},
    }

    # Saved as JavaScript (not .json) so index.html also works when opened
    # by double-click, without a web server.
    with open("site/data.js", "w") as f:
        f.write("const DATA = " + json.dumps(data) + ";\n")
    print(f"Saved site/data.js: {len(hour_times)} hours of history, "
          f"{len(f_times)} forecast hours, now {share[-1]}% renewable")


if __name__ == "__main__":
    main()
