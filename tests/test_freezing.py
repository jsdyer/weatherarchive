import calendar
from datetime import date
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import freezing as f


class FreezingTest(unittest.TestCase):
    def test_strict_boundaries_and_missing(self):
        days = [(date(2024, 2, n), -1, 1) for n in range(1, 30)]
        days[0] = (days[0][0], 0, 1)
        days[1] = (days[1][0], -1, 0)
        self.assertEqual(f.monthly(days, 2024)['2024-02'], 27)
        self.assertIsNone(f.monthly(days[:-1], 2024)['2024-02'])
        days[9] = (days[9][0], None, 12)
        self.assertIsNone(f.monthly(days, 2024)['2024-02'])
        self.assertEqual(f.monthly([(d, 8, 9) for d, _, _ in days], 2024)['2024-02'], 0)

    def test_unexpected_days_and_values_rejected(self):
        day = date(2020, 1, 1)
        for records in [[(day, -2, 2)]*2, [(day, 2, 1)], [(day, -1, True)],
                        [(day, -1, '2')], [(day, -1, float('nan'))], [(date(2021, 1, 1), 0, 1)]]:
            with self.assertRaises(ValueError):
                f.monthly(records, 2020)

    def test_station_identity_and_pagination(self):
        city = {'climate':'8202251'}
        props = dict(LOCAL_DATE='2024-01-04 00:00:00', MIN_TEMPERATURE=-3, MAX_TEMPERATURE=2,
                     MIN_TEMPERATURE_FLAG='M', MAX_TEMPERATURE_FLAG=None)
        doc = dict(numberMatched=1, numberReturned=1, features=[dict(id='8202251.2024.1.4', properties=props)])
        with patch.object(f, 'fetch', return_value=doc):
            self.assertEqual(list(f.daily_eccc(city, 2024)), [(date(2024, 1, 4), None, 2)])
            with self.assertRaises(ValueError):
                list(f.daily_eccc({'climate':'1102912'}, 2024))
            doc['numberMatched'] = 2
            with self.assertRaises(ValueError):
                list(f.daily_eccc(city, 2024))

    def test_expired_plan_skips_requests(self):
        with patch.object(f,'VC_STOP',date.min),patch.object(f,'fetch') as api:
            with self.assertRaises(RuntimeError):
                list(f.daily_visualcrossing({},2024))
            api.assert_not_called()

    @patch.object(f,'VC_STOP',date.max)
    @patch.dict(f.os.environ, {'VISUAL_CROSSING_API_KEY':'mock_token_value'})
    def test_annual_requests_only_write_counts(self):
        city = json.loads(f.CONFIG.read_text())['cities'][0]
        payload = dict(latitude=city['lat'], longitude=city['lon'],
                       days=[dict(datetime=f'2024-01-{n:02d}', tempmin=-1.6, tempmax=2.6)
                             for n in range(1, 32)])
        with tempfile.TemporaryDirectory() as temp, patch.object(f, 'OUTPUT', Path(temp)), \
                patch.object(f, 'fetch', return_value=payload) as fetch, patch('sys.stdout', new_callable=io.StringIO) as log:
            record = f.collect_city(city, 'visualcrossing', 2024, 2024)
            parts = urlsplit(fetch.call_args.args[0])
            self.assertEqual(parts.netloc, 'weather.visualcrossing.com')
            self.assertTrue(parts.path.endswith('/2024-01-01/2024-12-31'))
            params = parse_qs(parts.query)
            self.assertEqual(params['unitGroup'], ['metric'])
            self.assertEqual(params['include'], ['days'])
            self.assertEqual(params['elements'], ['datetime,tempmin,tempmax'])
            self.assertEqual(record['months']['2024-01'], 31)
            self.assertIsNone(record['months']['2024-02'])
            f.save('visualcrossing', [record])
            result = (Path(temp)/'visualcrossing.json').read_text()
            self.assertEqual(json.loads(result)['attribution'], 'Weather Data by Visual Crossing')
            for token in ('mock_token_value', 'tempmin', '2024-01-01', '-1.6', '?key='):
                self.assertNotIn(token, result + log.getvalue())
            payload['longitude'] = 0
            with self.assertRaises(RuntimeError):
                f.collect_city(city, 'visualcrossing', 2024, 2024)

    def test_fail_before_write_and_hide_url(self):
        with patch.dict(f.os.environ, {}, clear=True), patch.object(f, 'save') as save, patch.object(f, 'fetch') as api:
            with self.assertRaises(RuntimeError):
                f.collect('visualcrossing')
            api.assert_not_called()
            f.os.environ['VISUAL_CROSSING_API_KEY'] = 'mock_token_value'
            api.side_effect = ValueError('mock_token_value')
            with self.assertRaises(RuntimeError) as err:
                f.collect('visualcrossing')
            self.assertNotIn('mock_token_value', str(err.exception))
            save.assert_not_called()

    def test_public_counts(self):
        config = json.loads(f.CONFIG.read_text())
        expected = {f'{year}-{month:02d}':calendar.monthrange(year, month)[1]
                    for year in range(config['first'], config['last']+1) for month in range(1, 13)}
        for source, (attribution, url) in f.SOURCES.items():
            path = f.OUTPUT / f'{source}.json'
            if source == 'visualcrossing' and not path.exists():
                continue
            doc = json.loads(path.read_text())
            self.assertEqual(set(doc), {'attribution','url','source','definition','retrieved','cities'})
            self.assertEqual((doc['source'], doc['attribution'], doc['url']), (source, attribution, url))
            self.assertEqual(len(doc['cities']), len(config['cities']))
            for record, city in zip(doc['cities'], config['cities']):
                identity = f.city_record(city, source, config['first'], config['last'])
                months = record.pop('months')
                self.assertEqual(dict(record, months={}), identity)
                self.assertEqual(set(months), set(expected))
                for month, value in months.items():
                    self.assertTrue(value is None or type(value) is int and 0 <= value <= expected[month])


if __name__ == '__main__':
    unittest.main()
