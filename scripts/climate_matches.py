"""Build a local reference from ECCC's two Canada-wide 1991–2020 products."""
import csv
from datetime import datetime, timezone
from io import BytesIO, TextIOWrapper
import json
import math
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

URL = ('https://climate.weather.gc.ca/climate_normals/download/1991_e.html?'
       'area=canada_wide&product%5B%5D=data&product%5B%5D=station_inventory')
OUT = Path(__file__).resolve().parents[1] / 'climate/matches/stations.json'
REGIONS = dict(zip('AB BC MB NB NL NT NS NU ON PE QC SK YT'.split(),
                   'ALBERTA|BRITISH COLUMBIA|MANITOBA|NEW BRUNSWICK|NEWFOUNDLAND AND LABRADOR|NORTHWEST TERRITORIES|NOVA SCOTIA|NUNAVUT|ONTARIO|PRINCE EDWARD ISLAND|QUEBEC|SASKATCHEWAN|YUKON'.split('|')))
ELEMENTS = {'Daily Average (°C)': 't', 'Precipitation (mm)': 'p'}
MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split()


def rows(z, suffix):
    path, = [n for n in z.namelist() if n.endswith(suffix)]
    if z.getinfo(path).file_size > 50_000_000:
        raise ValueError('Unexpected size')
    with z.open(path) as f:
        yield from csv.DictReader(TextIOWrapper(f, encoding='utf-8-sig', newline=''))


def extract(data):
    stations, points = {}, {}
    with ZipFile(BytesIO(data)) as z:
        for row in rows(z, 'CANADA_station_inventory.csv'):
            key = row['COMPOSITE_STATION_NAME'], row['PROVINCE_OR_TERRITORY']
            lat, lon = (float(row[k]) for k in ('LATITUDE', 'LONGITUDE'))
            if not (40 <= lat <= 85 and -142 <= lon <= -51):
                raise ValueError(key)
            points.setdefault(key, set()).add((lat, lon))
        for row in rows(z, 'CANADA_Data.csv'):
            metric = ELEMENTS.get(row['NORMALS_ELEMENT'])
            if not metric or row['PERIOD_OF_RECORD'] != 'Normal':
                continue
            name, region = row['LOCATION_NAME'], row['PROVINCE_OR_TERRITORY']
            pos = sorted(points[(name, REGIONS[region])])
            if not all(row[m].strip() for m in MONTHS):
                continue
            values = [float(row[m]) for m in MONTHS]
            if not all(math.isfinite(x) and (-65 <= x <= 45 if metric == 't' else 0 <= x < 2000) for x in values):
                raise ValueError((name, metric))
            label = name.title().replace('(Airport)', 'Airport').replace(' (City)', ' City')
            entry = stations.setdefault((region, name), dict(name=label, region=region,
                pos=[round(sum(col)/len(col), 4) for col in zip(*pos)]))
            if metric in entry:
                raise ValueError('Duplicate normal')
            entry[metric] = values
            entry[metric+'Code'] = row['Code']
    valid = [s for _, s in sorted(stations.items()) if 't' in s]
    if len(valid)<400 or sum('p' in s for s in valid)<300 or {s['region'] for s in valid} != set(REGIONS):
        raise ValueError('Incomplete Canada-wide download')
    return valid


def save(data):
    stations = extract(data)
    stamp = datetime.now(timezone.utc).date().isoformat()
    temp = OUT.with_suffix('.tmp')
    temp.write_text(json.dumps(dict(retrieved=stamp, url=URL, stations=stations),
                               separators=(',', ':'), ensure_ascii=False)+'\n', encoding='utf-8')
    temp.replace(OUT)
    print(len(stations), 'temperature,', sum('p' in s for s in stations), 'with precipitation')


if __name__ == '__main__':
    with urlopen(Request(URL, headers={'User-Agent':'CoolCode Weather Archive (https://coolcode.ca/weatherarchive/)'}),timeout=100) as response:
        save(response.read(10_000_000))
