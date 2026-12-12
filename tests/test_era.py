import unittest
from unittest.mock import patch
from scripts.era_stations import cdo_month
from scripts.era_grid import scrub

class WeatherTests(unittest.TestCase):
    def test_sanitized(self):
        self.assertEqual(scrub(ValueError('DENIED licence at private-url')), 'dataset terms need acceptance')
    def test_flags(self):
        with patch('scripts.era_stations.fetch',return_value=b'{"results":[{"station":"GHCND:ABC","date":"2010-01-12","datatype":"TMIN","value":0},{"station":"GHCND:ABC","date":"2010-01-12","datatype":"TMAX","value":2,"attributes":",Q,1"}]}'):
            self.assertEqual(cdo_month('ABC','2010-01','token'),{'12':[None,0,None]})
