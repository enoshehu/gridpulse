import csv
import os
import tempfile
import unittest

from analyze import analyze, load
from fetch import add_new_rows, check_data, greenest_window, hourly


class TestHourly(unittest.TestCase):
    def test_keeps_only_complete_hours(self):
        times = [0, 900, 1800, 2700, 3600, 4500]
        values = [10, 20, 30, 40, 50, 60]  # second hour has only 2 values
        self.assertEqual(hourly(times, values), ([0], [25.0]))

    def test_missing_value_makes_hour_incomplete(self):
        self.assertEqual(hourly([0, 900, 1800, 2700], [10, None, 30, 40]), ([], []))


class TestGreenestWindow(unittest.TestCase):
    def test_finds_best_three_hours(self):
        times = [0, 3600, 7200, 10800, 14400]
        shares = [10, 50, 60, 70, 20]
        self.assertEqual(greenest_window(times, shares), (3600, 60.0))

    def test_not_enough_hours(self):
        self.assertEqual(greenest_window([0, 3600], [10, 20]), (None, None))


class TestCheckData(unittest.TestCase):
    def setUp(self):
        self.times = [i * 3600 for i in range(20)]
        self.share = [50.0] * 20
        self.sources = {"Wind": [5.0] * 20}
        self.now = self.times[-1] + 3600

    def test_good_data_has_no_problems(self):
        self.assertEqual(check_data(self.times, self.share, self.sources, self.now), [])

    def test_above_100_percent_is_allowed(self):
        self.share[3] = 102.4  # really happened in Nov 2026: Germany exported extra green power
        self.assertEqual(check_data(self.times, self.share, self.sources, self.now), [])

    def test_impossible_share(self):
        self.share[3] = -5
        self.assertEqual(len(check_data(self.times, self.share, self.sources, self.now)), 1)

    def test_too_many_missing_hours(self):
        times = self.times[:2] + self.times[15:]  # 13 hours missing (12 allowed)
        problems = check_data(times, [50.0] * 7, {"Wind": [5.0] * 7}, self.now)
        self.assertIn("13 hours are missing", problems[0])

    def test_old_data(self):
        problems = check_data(self.times, self.share, self.sources, self.now + 24 * 3600)
        self.assertIn("hours old", problems[0])

    def test_negative_production(self):
        self.sources["Wind"][0] = -1
        self.assertEqual(len(check_data(self.times, self.share, self.sources, self.now)), 1)


class TestAddNewRows(unittest.TestCase):
    def test_adds_only_rows_that_are_not_saved(self):
        with tempfile.TemporaryDirectory() as folder:
            filename = os.path.join(folder, "data", "history.csv")
            header = ["time_utc", "renewable_share"]
            rows = [["2026-12-01T10:00Z", 40], ["2026-12-01T11:00Z", 50]]
            self.assertEqual(add_new_rows(filename, header, rows), 2)
            # second run: one older hour (backfill), one saved hour with a
            # different value (must not change), one new hour
            rows = [["2026-12-01T09:00Z", 30], ["2026-12-01T11:00Z", 99], ["2026-12-01T12:00Z", 60]]
            self.assertEqual(add_new_rows(filename, header, rows), 2)
            with open(filename) as f:
                saved = list(csv.reader(f))
            self.assertEqual(saved, [header, ["2026-12-01T09:00Z", "30"], ["2026-12-01T10:00Z", "40"],
                                     ["2026-12-01T11:00Z", "50"], ["2026-12-01T12:00Z", "60"]])


class TestAnalyze(unittest.TestCase):
    def test_answers_from_a_small_archive(self):
        header = "time_utc,renewable_share,Wind,Solar,Biomass,Hydro,Coal,Gas,Other\n"
        rows = [  # Sat 5 Dec 2026, 11:00 to 14:00 in Berlin (UTC + 1)
            "2026-12-05T10:00Z,40,10,1,4,1,10,10,1\n",
            "2026-12-05T11:00Z,105,30,5,4,1,2,2,1\n",  # over 100 %
            "2026-12-05T12:00Z,60,20,3,4,1,8,8,1\n",
            "2026-12-05T13:00Z,10,0.5,0.5,4,1,20,20,1\n",  # Dunkelflaute
        ]
        with tempfile.TemporaryDirectory() as folder:
            history = os.path.join(folder, "history.csv")
            forecasts = os.path.join(folder, "forecasts.csv")
            with open(history, "w") as f:
                f.write(header + "".join(rows))
            with open(forecasts, "w") as f:
                f.write("time_utc,forecast_share\n2026-12-05T10:00Z,50\n2026-12-05T11:00Z,95\n")

            result = analyze(load(history, forecasts))

        self.assertEqual(result["best_hour"], {"hour": 12, "share": 105.0})
        self.assertEqual(result["weekend"], 53.8)
        self.assertIsNone(result["weekday"])
        self.assertEqual(result["over_100_hours"], 1)
        self.assertEqual(result["longest_green_streak"], 2)
        self.assertEqual(result["dunkelflaute"]["hours"], 1)
        self.assertEqual(result["forecast_error"], [{"day": "2026-12-05", "error": 10.0}])
        self.assertEqual(result["record"], {"time": "2026-12-05T11:00Z", "share": 105.0})
        self.assertEqual(result["streak_start"], "2026-12-05T11:00Z")
        self.assertEqual(result["darkest_day"], "2026-12-05")
        self.assertIsNone(result["greenest_day"])  # a day needs at least 20 hours to count


if __name__ == "__main__":
    unittest.main()
