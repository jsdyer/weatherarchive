"""Save a compact, dated station directory. Never replace it with a partial page."""
import json
import re
from datetime import date
from pathlib import Path
from urllib.request import urlopen

SOURCE = ('https://api.weather.gc.ca/collections/climate-stations/items?f=json&limit=10000'
          '&properties=CLIMATE_IDENTIFIER,STATION_NAME,PROV_STATE_TERR_CODE,DLY_FIRST_DATE,DLY_LAST_DATE&sortby=STN_ID')
TARGET = Path(__file__).resolve().parents[1] / 'data/stations.json'


def save(payload):
    features = payload['features']
    if len(features) != payload['numberMatched'] or len(features) != payload['numberReturned']:
        raise ValueError('Incomplete ECCC station list. Check the page limit.')
    rows = {}
    for feature in features:
        p = feature['properties']
        if not p['DLY_FIRST_DATE']:
            continue
        code = p['CLIMATE_IDENTIFIER']
        name, province = p['STATION_NAME'].strip(), p['PROV_STATE_TERR_CODE']
        start, end = [date.fromisoformat(p[key][:10]).isoformat()
                      for key in ('DLY_FIRST_DATE', 'DLY_LAST_DATE')]
        if code in rows or not re.fullmatch('[0-9][A-Z0-9]{6}', code) or not name or not province or start > end:
            raise ValueError(f'Check station {code}')
        rows[code] = [code, name, province, start, end]
    if len(rows) < 8000 or not {'1104570', '8202251'} <= rows.keys():
        raise ValueError('Unexpected loss of station records')
    saved = date.fromisoformat(payload['timeStamp'][:10]).isoformat()
    lines = [json.dumps(rows[key], ensure_ascii=False, separators=(',', ':')) for key in sorted(rows)]
    TARGET.write_text('{"asOf":"' + saved + '","stations":[\n' + ',\n'.join(lines) + '\n]}\n', encoding='utf-8')
    print(f'{len(rows)} daily series as of {saved}')


if __name__ == '__main__':
    with urlopen(SOURCE, timeout=120) as response:
        save(json.load(response))
