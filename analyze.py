"""GridPulse analysis: answers the widget questions with SQL.

Loads data/history.csv (and data/forecasts.csv) into an SQLite database
in memory, then runs one query per question. SQLite is built into Python.
"""
import csv
import os
import sqlite3
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo("Europe/Berlin")
TIME_FORMAT = "%Y-%m-%dT%H:%MZ"  # how times are written in the CSV files, e.g. 2026-12-05T13:00Z


def load(history_file, forecast_file=None):
    """Put the CSV files into SQLite tables `hours` and `forecasts`."""
    db = sqlite3.connect(":memory:")
    db.execute("""CREATE TABLE hours (
        time_utc TEXT, day TEXT, hour INTEGER, weekday INTEGER, share REAL,
        wind REAL, solar REAL, biomass REAL, hydro REAL, coal REAL, gas REAL, other REAL)""")
    db.execute("CREATE TABLE forecasts (time_utc TEXT, share REAL)")

    with open(history_file) as f:
        for row in csv.DictReader(f):
            # German local time, so "13:00" and "Saturday" mean what people expect
            utc = datetime.strptime(row["time_utc"], TIME_FORMAT).replace(tzinfo=timezone.utc)
            local = utc.astimezone(BERLIN)
            db.execute("INSERT INTO hours VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (
                row["time_utc"], local.strftime("%Y-%m-%d"), local.hour, local.isoweekday(),
                float(row["renewable_share"]), float(row["Wind"]), float(row["Solar"]),
                float(row["Biomass"]), float(row["Hydro"]), float(row["Coal"]),
                float(row["Gas"]), float(row["Other"])))

    if forecast_file and os.path.exists(forecast_file):
        with open(forecast_file) as f:
            for row in csv.DictReader(f):
                db.execute("INSERT INTO forecasts VALUES (?,?)",
                           (row["time_utc"], float(row["forecast_share"])))
    return db


def one(db, sql, params=()):
    """Run a query that returns one row."""
    return db.execute(sql, params).fetchone()


def analyze(db):
    """Answer every widget question. Returns a dict for the web page."""
    first, last = one(db, "SELECT MIN(time_utc), MAX(time_utc) FROM hours")
    # "last N days" are counted back from the newest hour in the archive
    newest = datetime.strptime(last, TIME_FORMAT)
    cutoff_30, cutoff_14, cutoff_7 = [(newest - timedelta(days=n)).strftime(TIME_FORMAT)
                                      for n in (30, 14, 7)]

    # 1) When should I charge? Average share per hour of the day
    by_hour = db.execute("""
        SELECT hour, ROUND(AVG(share), 1) FROM hours
        GROUP BY hour ORDER BY hour""").fetchall()
    best_hour = max(by_hour, key=lambda row: row[1])
    worst_hour = min(by_hour, key=lambda row: row[1])

    # 2) Weekend vs weekday
    weekday, weekend = one(db, """
        SELECT ROUND(AVG(CASE WHEN weekday <= 5 THEN share END), 1),
               ROUND(AVG(CASE WHEN weekday >= 6 THEN share END), 1)
        FROM hours""")

    # 3) Wind or sun? Energy in the last 30 days (sum of hourly GW = GWh)
    wind, solar = one(db, """
        SELECT ROUND(SUM(wind)), ROUND(SUM(solar)) FROM hours
        WHERE time_utc > ?""", (cutoff_30,))

    # 4) Over 100 %: hours with more green power than Germany used
    over_100 = one(db, """
        SELECT COUNT(*) FROM hours WHERE share > 100 AND time_utc > ?""", (cutoff_30,))[0]

    # 5) Green streak: longest run of hours above 50 %, last 30 days (and when it started)
    streak = longest = 0
    start = streak_start = None
    for time_utc, share in db.execute("""
            SELECT time_utc, share FROM hours WHERE time_utc > ? ORDER BY time_utc""", (cutoff_30,)):
        if share > 50:
            if streak == 0:
                start = time_utc
            streak += 1
            if streak > longest:
                longest, streak_start = streak, start
        else:
            streak = 0

    # 6) Dunkelflaute: wind + sun under 10 % of production. Who filled the gap?
    dark_hours, dark_coal, dark_gas = one(db, """
        SELECT COUNT(*), ROUND(AVG(coal), 1), ROUND(AVG(gas), 1) FROM hours
        WHERE time_utc > ?
          AND (wind + solar) < 0.10 * (wind + solar + biomass + hydro + coal + gas + other)""",
        (cutoff_30,))

    # The day with the most Dunkelflaute hours (the page links to it)
    darkest = one(db, """
        SELECT day, COUNT(*) AS n FROM hours
        WHERE time_utc > ?
          AND (wind + solar) < 0.10 * (wind + solar + biomass + hydro + coal + gas + other)
        GROUP BY day ORDER BY n DESC, day DESC LIMIT 1""", (cutoff_30,))

    # Records: greenest single hour, greenest and greyest day (whole archive)
    record = one(db, "SELECT time_utc, share FROM hours ORDER BY share DESC, time_utc DESC LIMIT 1")
    daily = db.execute("""
        SELECT day, ROUND(AVG(share), 1) AS avg FROM hours
        GROUP BY day HAVING COUNT(*) >= 20 ORDER BY avg""").fetchall()

    # 7) How good is the forecast? Average miss per day, in percentage points
    accuracy = db.execute("""
        SELECT h.day, ROUND(AVG(ABS(h.share - f.share)), 1)
        FROM hours h JOIN forecasts f ON f.time_utc = h.time_utc
        GROUP BY h.day ORDER BY h.day""").fetchall()

    # 8) This week vs last week
    this_week = one(db, "SELECT ROUND(AVG(share), 1) FROM hours WHERE time_utc > ?", (cutoff_7,))[0]
    last_week = one(db, """
        SELECT ROUND(AVG(share), 1) FROM hours WHERE time_utc > ? AND time_utc <= ?""",
        (cutoff_14, cutoff_7))[0]

    return {
        "since": first,
        "by_hour": [share for hour, share in by_hour],
        "best_hour": {"hour": best_hour[0], "share": best_hour[1]},
        "worst_hour": {"hour": worst_hour[0], "share": worst_hour[1]},
        "weekday": weekday,
        "weekend": weekend,
        "wind_gwh": wind,
        "solar_gwh": solar,
        "over_100_hours": over_100,
        "longest_green_streak": longest,
        "streak_start": streak_start,
        "darkest_day": darkest[0] if darkest else None,
        "record": {"time": record[0], "share": record[1]},
        "greenest_day": {"day": daily[-1][0], "share": daily[-1][1]} if daily else None,
        "greyest_day": {"day": daily[0][0], "share": daily[0][1]} if daily else None,
        "dunkelflaute": {"hours": dark_hours, "coal_gw": dark_coal, "gas_gw": dark_gas},
        "forecast_error": [{"day": day, "error": error} for day, error in accuracy],
        "this_week": this_week,
        "last_week": last_week,
    }


if __name__ == "__main__":
    import json
    print(json.dumps(analyze(load("data/history.csv", "data/forecasts.csv")), indent=2))
