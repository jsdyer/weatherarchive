"""Cache examples for complete Canadian springs, independent of custom GeoMet queries."""
from datetime import date
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import json
import sys

OUT = Path(__file__).resolve().parents[1] / 'climate' / 'sap'
# The station picker can open any other Canadian climate ID directly.
STARTERS = ['7028123', '6106001', '8101505', '8202251', '1102912', '701S001']
FIELDS = ['MIN_TEMPERATURE', 'MAX_TEMPERATURE', 'MIN_TEMPERATURE_FLAG', 'MAX_TEMPERATURE_FLAG']


def get(station, start, end):
    query = urlencode(dict(f='json', CLIMATE_IDENTIFIER=station,
                           datetime=f'{start}-01-01/{end}-05-31', limit=5000,
                           sortby='LOCAL_DATE', properties=','.join(['LOCAL_DATE']+FIELDS)))
    url = 'https://api.weather.gc.ca/collections/climate-daily/items?' + query
    with urlopen(url, timeout=65) as r:
        payload = json.load(r)
    rows = []
    seen = set()
    if payload['numberMatched'] != len(payload['features']):
        raise ValueError('GeoMet returned an incomplete page')
    for feature in payload['features']:
        props = feature['properties']
        day = date.fromisoformat(props['LOCAL_DATE'][:10])
        if day in seen or not start <= day.year <= end or not feature['id'].startswith(station+'.'):
            raise ValueError('Unrecognized or duplicate record')
        seen.add(day)
        if day.month <= 5:
            rows.append([day.isoformat(), *(props[k] for k in FIELDS)])
    if not all(any(d.year == y for d in seen) for y in range(start, end+1)):
        raise ValueError('Absent station year')
    return dict(id=station, first=start, last=end, retrieved=date.today().isoformat(), url=url, days=rows)


def main(force):
    now = date.today()
    latest = now.year if now.month > 6 else now.year - 1
    failures = 0
    for station in STARTERS:
        path = OUT / (station+'.json')
        if not force and path.exists() and json.loads(path.read_text())['last'] >= latest:
            continue
        try:
            data = get(station, latest-11, latest)
            tmp = path.with_suffix('.tmp')
            tmp.write_text(json.dumps(data, separators=(',',':'))+'\n')
            tmp.replace(path)
            print(station, len(data['days']), 'spring records', flush=True)
        except Exception as exc:
            print('Station unavailable',station,type(exc).__name__,flush=True)
            failures += 1
    if failures:
        raise SystemExit(1)


if __name__ == '__main__':
    main('--force' in sys.argv)
