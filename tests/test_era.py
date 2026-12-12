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

    def test_checked_only_after_validated_fields(self):
        from scripts import era_grid
        import datetime as dt
        from pathlib import Path
        import json,tempfile
        today=dt.date(2026,12,12)
        with tempfile.TemporaryDirectory() as d, patch.dict('os.environ',{'CDS_API_TOKEN':'offline-test'}):
            base=Path(d)/'grids'
            base.mkdir()
            index=base.parent/'layers.json'
            def fetch(years,months):
                for y in years:
                    for m in months:(base/f'{y}-{m:02d}.bin').write_bytes(bytes(360*181*2))
            with patch.object(era_grid,'BASE',base),patch.object(era_grid,'fetch',side_effect=fetch) as call:
                era_grid.refresh(today)
                self.assertEqual(len(json.loads(index.read_text())['months']),23)
                self.assertTrue(json.loads(index.read_text())['checked'].endswith('Z'))
                index.write_text('{"checked":"previous"}')
                call.side_effect=ValueError('403')
                era_grid.refresh(today)
                self.assertEqual(json.loads(index.read_text())['checked'],'previous')
