from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import provider as p

NOW = datetime(2026, 7, 1, tzinfo=timezone.utc)


class Health(unittest.TestCase):
    def test_error_classification(self):
        self.assertEqual([p.classify(i) for i in [401,403,429,400,503]],
                         ['rejected','rejected','quota','invalid','upstream'])

    def test_missing_invalid_rejected_keep_last_and_recover(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            def sample(secret, today):
                if secret == 'blocked-value':
                    raise p.SourceError('rejected')
                return {'rows': [] if secret == 'bad-value' else [1]}
            def attempt(value, date=NOW):
                with patch('builtins.print') as out:
                    receipt = p.refresh(root, {'KEY_NAME':('sample.json',sample)}, date, {'KEY_NAME':value})[0]
                self.assertEqual(set(receipt), {'key','status','checkedAt','lastSuccessAt'})
                if value:
                    self.assertNotIn(value, str(out.call_args_list)+json.dumps(receipt))
                return receipt
            self.assertIsNone(attempt('')['lastSuccessAt'])
            initial = attempt('valid-value')
            captured = (root/'sample.json').read_bytes()
            for value, expected in [('', 'missing'), ('bad-value','invalid'), ('blocked-value','rejected')]:
                result = attempt(value, NOW+timedelta(days=2))
                self.assertEqual(result['status'], expected)
                self.assertEqual(result['lastSuccessAt'],initial['checkedAt'])
                self.assertEqual((root/'sample.json').read_bytes(), captured)
            self.assertEqual(attempt('updated-value',NOW+timedelta(days=3))['status'],'ok')
            self.assertNotEqual((root/'sample.json').read_bytes(), captured)

    def test_spanish_decimal_and_independent_frost_failure(self):
        rows = [dict(indicativo='3129',fecha=str((NOW-timedelta(days=i+1)).date()),tmed='11,2') for i in range(30)]
        with TemporaryDirectory() as folder, patch.object(p,'fetch',side_effect=[
                {'estado':200,'datos':'https://opendata.aemet.es/opendata/shortrun'},rows,
                p.SourceError('quota')]) as call, patch('builtins.print'):
            result = p.refresh(Path(folder), p.PROVIDERS, NOW, dict(AEMET_API_KEY='secret-1',FROST_CLIENT_ID='secret-2'))
            self.assertEqual(call.call_args_list[1].args[1],{})
            self.assertEqual([r['status'] for r in result],['ok','quota'])
            self.assertEqual(json.loads((Path(folder)/'madrid.json').read_text())['rows'][0][1],11.2)

    def test_unapproved_link(self):
        with patch.object(p,'fetch',return_value={'estado':200,'datos':'https://example.org/opendata/'}) as call:
            with self.assertRaises(ValueError):
                p.aemet('some-key', NOW.date())
            self.assertEqual(call.call_count, 1)

    def test_frost_quality_wrong_units_and_duplicate(self):
        data = [dict(sourceId='SN18700:0',referenceTime=(NOW-timedelta(days=i+1)).isoformat(),
                     observations=[dict(elementId=p.ELEMENT,unit='degC',value=0,qualityCode=1)]) for i in range(28)]
        with patch.object(p,'fetch',return_value={'data':data}):
            self.assertEqual(p.frost('secret',NOW.date())['rows'][0][1:],[0,1])
            data.append(data[0])
            with self.assertRaises(ValueError):
                p.frost('secret',NOW.date())
            data.pop()
            data[0]['observations'][0]['qualityCode'] = 7
            self.assertEqual(len(p.frost('secret',NOW.date())['rows']),27)
            data[0]['observations'][0]['unit']='K'
            with self.assertRaises(ValueError):
                p.frost('secret',NOW.date())
