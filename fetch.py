"""GridPulse: download German electricity data from Energy-Charts,
check it, save it as site/data.js for the web page, and add new hours
to my own archive in data/history.csv.

Run:  python fetch.py
Uses only the Python standard library.
"""
import csv
import json
import os
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

API = "https://api.energy-charts.info"
DAYS = 30  # how many days of history to download
HISTORY_FILE = "data/history.csv"

# Limits for the data checks
MAX_SHARE = 150         # share of load can go above 100 % when Germany exports extra green power
MAX_MISSING_HOURS = 6   # allowed missing hours in the 30 days
MAX_AGE_HOURS = 6       # newest complete hour must be at most this old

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
    """Turn 15-minute data into hourly averages.
    Only complete hours (all four 15-minute values present) are kept."""
    hours = {}
    for t, v in zip(times, values):
        if v is not None:
            hours.setdefault(t - t % 3600, []).append(v)
    hour_list = sorted(h for h in hours if len(hours[h]) == 4)
    averages = [round(sum(hours[h]) / 4, 1) for h in hour_list]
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


def check_data(times, share, sources, now):
    """Return a list of problems with the data. An empty list means all good."""
    if not times:
        return ["No complete hours of data at all"]
    problems = []

    expected = (times[-1] - times[0]) // 3600 + 1
    missing = expected - len(times)
    if missing > MAX_MISSING_HOURS:
        problems.append(f"{missing} hours are missing (allowed: {MAX_MISSING_HOURS})")

    age = (now - times[-1]) / 3600
    if age > MAX_AGE_HOURS:
        problems.append(f"Newest data is {age:.0f} hours old (allowed: {MAX_AGE_HOURS})")

    for t, s in zip(times, share):
        if not 0 <= s <= MAX_SHARE:
            problems.append(f"Renewable share {s} % at {t} is outside 0-{MAX_SHARE} %")

    for name, values in sources.items():
        if min(values) < 0:
            problems.append(f"{name} has negative production ({min(values)} GW)")

    return problems


def save_history(times, share, sources, filename=HISTORY_FILE):
    """Add hours that are not in the CSV yet. Old rows are never changed.
    Returns how many rows were added."""
    columns = ["time_utc", "renewable_share"] + list(sources)
    last_saved = ""
    if os.path.exists(filename):
        with open(filename) as f:
            rows = list(csv.reader(f))
            if len(rows) > 1:
                last_saved = rows[-1][0]

    new_rows = []
    for i, t in enumerate(times):
        stamp = datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
        if stamp > last_saved:
            new_rows.append([stamp, share[i]] + [sources[name][i] for name in sources])

    os.makedirs(os.path.dirname(filename), exist_ok=True)
    is_new_file = not os.path.exists(filename)
    with open(filename, "a", newline="") as f:
        writer = csv.writer(f)
        if is_new_file:
            writer.writerow(columns)
        writer.writerows(new_rows)
    return len(new_rows)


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
        group_times, group_values = hourly(times, total)
        by_hour = dict(zip(group_times, group_values))
        sources[group] = [round(by_hour[h] / 1000, 2) for h in hour_times]

    # 2) Check the data. If something is wrong, stop here: the workflow
    #    fails (I get an email) and the old site stays online.
    problems = check_data(hour_times, share, sources, time.time())
    if problems:
        for problem in problems:
            print("DATA PROBLEM:", problem)
        raise SystemExit(1)

    # 3) Future: renewable share forecast (usually covers the rest of today)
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

    added = save_history(hour_times, share, sources)
    print(f"Saved site/data.js: {len(hour_times)} hours of history, "
          f"{len(f_times)} forecast hours, latest {share[-1]}% renewable. "
          f"Added {added} new hours to {HISTORY_FILE}.")


if __name__ == "__main__":
    main()
