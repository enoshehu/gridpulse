import unittest

from fetch import greenest_window, hourly


class TestFetch(unittest.TestCase):
    def test_hourly_averages_and_skips_missing(self):
        times = [0, 900, 1800, 2700, 3600]
        values = [10, 20, None, 30, 50]
        self.assertEqual(hourly(times, values), ([0, 3600], [20.0, 50.0]))

    def test_greenest_window(self):
        times = [0, 3600, 7200, 10800, 14400]
        shares = [10, 50, 60, 70, 20]
        self.assertEqual(greenest_window(times, shares), (3600, 60.0))

    def test_greenest_window_not_enough_hours(self):
        self.assertEqual(greenest_window([0, 3600], [10, 20]), (None, None))


if __name__ == "__main__":
    unittest.main()
