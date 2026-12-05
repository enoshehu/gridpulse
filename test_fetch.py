import csv
import os
import tempfile
import unittest

from fetch import check_data, greenest_window, hourly, save_history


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
        self.times = [i * 3600 for i in range(10)]
        self.share = [50.0] * 10
        self.sources = {"Wind": [5.0] * 10}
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
        times = self.times[:2] + self.times[9:]  # 7 hours missing
        problems = check_data(times, [50.0] * 3, {"Wind": [5.0] * 3}, self.now)
        self.assertIn("7 hours are missing", problems[0])

    def test_old_data(self):
        problems = check_data(self.times, self.share, self.sources, self.now + 24 * 3600)
        self.assertIn("hours old", problems[0])

    def test_negative_production(self):
        self.sources["Wind"][0] = -1
        self.assertEqual(len(check_data(self.times, self.share, self.sources, self.now)), 1)


class TestSaveHistory(unittest.TestCase):
    def test_adds_only_new_hours(self):
        with tempfile.TemporaryDirectory() as folder:
            filename = os.path.join(folder, "data", "history.csv")
            self.assertEqual(save_history([0, 3600], [40, 50], {"Wind": [1, 2]}, filename), 2)
            # second run overlaps by one hour: only the new one is added
            self.assertEqual(save_history([3600, 7200], [50, 60], {"Wind": [2, 3]}, filename), 1)
            with open(filename) as f:
                rows = list(csv.reader(f))
            self.assertEqual(rows[0], ["time_utc", "renewable_share", "Wind"])
            self.assertEqual([r[0] for r in rows[1:]],
                             ["1970-01-01T00:00Z", "1970-01-01T01:00Z", "1970-01-01T02:00Z"])


if __name__ == "__main__":
    unittest.main()
