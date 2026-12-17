import unittest
from scripts.christmas import fields, check_history


class Coverage(unittest.TestCase):
    def test_lost_year_station_or_reading(self):
        row = [[0, None], [None, "T"], [-1, None], [3, "E"]]
        old = {"fields": fields, "stations": {"a": {"1996": row}}}
        check_history(old, {"a": {1996: row}})
        for replacement in ({}, {"a": {}}, {"a": {1996: [[None, None]] * 4}}):
            with self.assertRaises(ValueError):
                check_history(old, replacement)
        for index in range(4):
            changed = row.copy()
            changed[index] = [None, "M"]
            with self.assertRaisesRegex(ValueError, fields[index]):
                check_history(old, {"a": {1996: changed}})
