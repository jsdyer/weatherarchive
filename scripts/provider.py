"""Refresh small, validated series and publish a credential-free health receipt."""
from datetime import date, datetime, timezone, timedelta
import base64
from pathlib import Path
import json
import math
import os
import re
import urllib.error
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]

class RefuseRedirect(HTTPRedirectHandler):
    # Never follow a redirect with a provider credential.
    def redirect_request(self, *args, **kwargs):
        return None


class SourceError(Exception):
    def __init__(self, status):
        self.status = status


def classify(code):
    if code in (401, 403):
        return 'rejected'
    if code == 429:
        return 'quota'
    return 'upstream' if code >= 500 or code in (408, 425) else 'invalid'


def fetch(url, headers):
    req = Request(url, headers={'User-Agent': 'CoolCode.ca/1.0 public series', 'Accept': 'application/json', **headers})
    try:
        with build_opener(RefuseRedirect).open(req, timeout=35) as response:
            raw = response.read(3_000_001)
    except urllib.error.HTTPError as err:
        print('Provider HTTP status', int(err.code))
        raise SourceError(classify(err.code)) from None
    except (OSError, TimeoutError):
        raise SourceError('upstream') from None
    if len(raw) > 3_000_000:
        raise SourceError('invalid')
    try:
        return json.loads(raw.decode('utf-8-sig'))
    except UnicodeDecodeError:
        return json.loads(raw.decode('latin-1'))


def number(value, low, high):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError('out of range')
    return value


def aemet_expiry_window(secret, clock):
    """Read only a renewal hint. Unverified metadata never decides API health."""
    if len(secret) > 8192 or not re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', secret):
        return 'unknown'

    def expiration_only(pairs):
        # Discard unrelated fields and reject ambiguous duplicate claims.
        values = [value for key, value in pairs if key == 'exp']
        return {'exp': values[0]} if len(values) == 1 else {}

    try:
        payload = secret.split('.')[1]
        raw = base64.b64decode(payload + '=' * (-len(payload) % 4), altchars=b'-_', validate=True)
        data = json.loads(raw.decode('utf-8'), object_pairs_hook=expiration_only)
    except (ValueError, RecursionError):
        return 'unknown'
    expiry = data.get('exp') if isinstance(data, dict) else None
    # Require UTC seconds in 2000–2099. In particular, never accept milliseconds.
    if type(expiry) is not int or not 946684800 <= expiry < 4102444800:
        return 'unknown'
    remaining = expiry - clock.timestamp()
    if remaining <= 0:
        return 'expired'
    for days in (7, 14, 30, 60):
        if remaining <= days * 86400:
            return f'within{days}'
    return 'over60'


def refresh(root, providers, clock, env):
    receipt = []
    checked = clock.isoformat(timespec='seconds').replace('+00:00', 'Z')
    for key, (filename, collect) in providers.items():
        path = root / filename
        last = json.loads(path.read_text())['captured'] if path.exists() else None
        secret = env.get(key, '').strip()
        status = 'missing'
        if secret:
            try:
                sample = collect(secret, clock.date())
                if not sample.get('rows'):
                    raise ValueError('no validated observations')
                payload = json.dumps(dict(sample, captured=checked), allow_nan=False, separators=(',', ':'))
                if secret in payload:
                    raise ValueError('reflected credential')
            except SourceError as error:
                status = error.status
            except Exception as error:
                # Never serialize exception text, the upstream body, URL or headers.
                print('Validation failed', type(error).__name__)
                status = 'invalid'
            else:
                path.write_text(payload+'\n')
                status = 'ok'
                last = checked
        if status != 'ok':
            print(f'::error::{key} check failed ({status}). Keeping any previously validated data.')
        else:
            print(f'Validated {key} · {len(sample["rows"])} records')
        record = dict(key=key, status=status, checkedAt=checked, lastSuccessAt=last)
        if key == 'AEMET_API_KEY':
            window = aemet_expiry_window(secret, clock)
            record['expiryWindow'] = window
            if window == 'expired':
                print('::warning title=AEMET renewal::The key appears expired. Check the provider and renew it.')
            elif window.startswith('within'):
                print(f'::warning title=AEMET renewal::The key may expire within {window[6:]} days. Renew it in Actions secrets.')
            elif secret and window == 'unknown':
                print('::warning title=AEMET renewal::Expiry unknown. Check the renewal date with the provider.')
        receipt.append(record)
    (root / 'api-health.json').write_text(json.dumps(receipt, indent=2)+'\n')
    return receipt

# Each series is keyed by the date assigned by its own reporting service.
ELEMENT = 'mean(air_temperature P1D)'


def daily(points, first, end):
    rows = {}
    for label, celsius, quality in points:
        when = date.fromisoformat(label)
        if not first <= when < end or celsius is None:
            continue
        if label in rows:
            raise ValueError('duplicate date')
        rows[label] = [label, number(celsius, -90, 65), quality]
    if len(rows) < 24 or date.fromisoformat(max(rows)) < end-timedelta(days=5):
        raise ValueError('incomplete or stale')
    return dict(start=first.isoformat(), endExclusive=end.isoformat(), rows=sorted(rows.values()))


def aemet(secret, today):
    first = today-timedelta(days=31)
    prefix = 'https://opendata.aemet.es/opendata/api/valores/climatologicos/diarios/datos'
    url = f'{prefix}/fechaini/{first}T00:00:00UTC/fechafin/{today-timedelta(days=1)}T23:59:59UTC/estacion/3129'
    reply = fetch(url, {'api_key':secret})
    code = int(reply['estado'])
    if code != 200:
        print('AEMET response code', code)
        raise SourceError(classify(code))
    download = reply['datos']
    if not download.startswith('https://opendata.aemet.es/opendata/'):
        raise ValueError('unexpected host')
    points = []
    for item in fetch(download, {}):
        if item['indicativo'] != '3129':
            raise ValueError('station mismatch')
        raw = item.get('tmed')
        points.append((item['fecha'], float(raw.replace(',', '.')) if raw else None, None))
    return dict(station='3129', **daily(points, first, today))


def frost(secret, today):
    first = today-timedelta(days=31)
    query = urlencode(dict(sources='SN18700:0', elements=ELEMENT, referencetime=f'{first}/{today}',
                           levels='default', timeoffsets='default'))
    token = base64.b64encode((secret+':').encode()).decode()
    reply = fetch('https://frost.met.no/observations/v0.jsonld?'+query, {'Authorization':'Basic '+token})
    points = []
    for entry in reply['data']:
        if entry['sourceId'] != 'SN18700:0':
            raise ValueError('station mismatch')
        for item in entry['observations']:
            if item['elementId'] != ELEMENT or item['unit'] != 'degC':
                raise ValueError('unit or measure mismatch')
            # Very uncertain / erroneous observations cannot drive extreme comparisons.
            quality = number(item['qualityCode'], 0, 9)
            if quality in (0, 1, 2, 4):
                points.append((entry['referenceTime'][:10], item.get('value'), quality))
    return dict(station='SN18700:0', **daily(points, first, today))


PROVIDERS = {'AEMET_API_KEY': ('madrid.json', aemet), 'FROST_CLIENT_ID': ('oslo.json', frost)}
if __name__ == '__main__':
    refresh(ROOT, PROVIDERS, datetime.now(timezone.utc), os.environ)
