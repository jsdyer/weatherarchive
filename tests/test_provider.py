from datetime import datetime, timedelta, timezone
from pathlib import Path
import base64
import json
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import provider as p

NOW = datetime(2026, 7, 1, tzinfo=timezone.utc)


def synthetic_key(payload):
    encoded = base64.urlsafe_b64encode(payload.encode()).decode().rstrip('=')
    return f'e30.{encoded}.c2FtcGxl'


class AemetRenewal(unittest.TestCase):
    def test_utc_cutoffs(self):
        for seconds, expected in [
            (-1, 'expired'), (0, 'expired'), (1, 'within7'),
            (7*86400, 'within7'), (7*86400+1, 'within14'),
            (14*86400, 'within14'), (14*86400+1, 'within30'),
            (30*86400, 'within30'), (30*86400+1, 'within60'),
            (60*86400, 'within60'), (60*86400+1, 'over60')
        ]:
            with self.subTest(seconds=seconds):
                key = synthetic_key(json.dumps({'exp': int(NOW.timestamp()) + seconds}))
                self.assertEqual(p.aemet_expiry_window(key, NOW), expected)

    def test_unknown_formats_and_ambiguous_values(self):
        for key in ['', 'opaque', 'e30.!.c2ln', 'e30.A.c2ln', 'e30._w.c2ln',
                    'e30.e30.', 'e30.e30.c2ln.extra', 'x'*8193]:
            self.assertEqual(p.aemet_expiry_window(key, NOW), 'unknown')
        for payload in ['[', '[]', '{}', 'null', '1234567890', '{"nested":{"exp":1900000000}}',
                        '{"exp":1800000000,"exp":1900000000}', '['*2000+']'*2000]:
            self.assertEqual(p.aemet_expiry_window(synthetic_key(payload), NOW), 'unknown')
        for value in [True, None, {}, [], -1, 0, 123, '1900000000', 1900000000.1, 1900000000000]:
            key = synthetic_key(json.dumps({'exp': value}))
            self.assertEqual(p.aemet_expiry_window(key, NOW), 'unknown')

    def test_public_outputs_and_health_are_independent(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            def attempt(days, status, window, warning):
                expiry = NOW + timedelta(days=days, seconds=42)
                epoch = int(expiry.timestamp())
                key = synthetic_key(json.dumps({'exp': epoch, 'sub': 'private-marker'}))
                def collect(secret, today):
                    if status == 'rejected':
                        raise p.SourceError('rejected')
                    return {'rows': [1]}
                with patch('builtins.print') as out:
                    p.refresh(root, {'AEMET_API_KEY': ('sample.json', collect)}, NOW, {'AEMET_API_KEY': key})
                record, = json.loads((root/'api-health.json').read_text())
                self.assertEqual((record['status'], record['expiryWindow']), (status, window))
                self.assertEqual(record['lastSuccessAt'], '2026-07-01T00:00:00Z')
                self.assertEqual('::warning title=AEMET renewal::' in str(out.call_args_list), warning)
                public = str(out.call_args_list) + ''.join(path.read_text() for path in root.iterdir())
                for private in (key, key.split('.')[1], 'private-marker', str(epoch), str(expiry.date())):
                    self.assertNotIn(private, public)
            attempt(29, 'ok', 'within30', True)
            attempt(-1, 'rejected', 'expired', True)
            attempt(90, 'rejected', 'over60', False)
            attempt(90, 'ok', 'over60', False)
            for secret, status in [('', 'missing'), ('opaque', 'ok')]:
                with patch('builtins.print') as out:
                    record, = p.refresh(root, {'AEMET_API_KEY': ('sample.json', lambda *_: {'rows': [2]})},
                                        NOW, {'AEMET_API_KEY': secret})
                self.assertEqual((record['status'], record['expiryWindow']), (status, 'unknown'))
                self.assertEqual('::warning' in str(out.call_args_list), bool(secret))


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
            self.assertEqual(result[0]['expiryWindow'], 'unknown')
            self.assertNotIn('expiryWindow', result[1])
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
