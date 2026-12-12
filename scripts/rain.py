"""One midnight delivery. Only rounded nine-point averages leave the runner."""
from datetime import datetime, timezone
import json
from pathlib import Path
import os
import sys
import tempfile
import traceback
from urllib.parse import quote

if __package__:
    from . import met
else:
    import met

LIMIT = 28 * 1024 ** 2
LEADS = tuple(range(0, 55, 3))
COUNTRIES = {'GB','IE','IM','JE','GG'}
REGION = Path('climate/cities/places.json')


def city_list():
    cities = [row for row in json.loads(REGION.read_text()) if row[4] in COUNTRIES]
    # Include smaller, more northerly towns from the UK station finder.
    existing = {row[1] for row in cities}
    for name, lat, lon in json.loads(Path('uk/places.json').read_text()):
        if lat >= 57 and name not in existing:
            cities.append([0, name, lat, lon, 'GB', 'Scotland'])
    return cities


def delivery(now, previous):
    """Require this UTC day's run and one eligible order, even after a manual retry."""
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if previous and met.run_time(previous['run']) >= start:
        print('Midnight run already saved')
        return None
    choices = []
    for order in met.fetch('MODELS', 'orders?dataSpec=1.1.0')['orders']:
        if (order['modelId'], order['format'], order['requiredLatestRuns']) != ('mo-uk','GRIB2',['00']):
            continue
        base = 'orders/' + quote(order['orderId'], safe='') + '/latest'
        files = met.fetch('MODELS', base + '?detail=FULL')['orderDetails']['files']
        current = [row for row in files if met.run_time(row['runDateTime']) == start]
        # Relative and dated aliases name the same file. Prefer the dated one.
        current.sort(key=lambda f: ('+' in f['fileId'], f['fileId']))
        for row in current:
            if row.get('parameters') and row['parameters'] != ['total-precipitation-rate']:
                continue
            path = base + '/' + quote(row['fileId'], safe='')
            meta = met.fetch('MODELS', path)['fileDetails']['file']
            if (met.run_time(meta['runDateTime']) == start and
                    meta['parameters'] == ['total-precipitation-rate'] and
                    tuple(sorted(map(int, meta['timesteps']))) in (LEADS, LEADS[1:])):
                choices.append(path + '/data')
                break
    if len(choices) != 1:
        print('::warning::Expected one matching midnight delivery, found', len(choices))
        return None
    return choices[0]


def download(path, out):
    """Request one GRIB2 file. Follow an approved redirect with no API header."""
    with met.product_data('MODELS', path, 'application/x-grib', timeout=70) as source:
        if int(source.headers.get('Content-Length', 0)) > LIMIT:
            raise ValueError('Forecast exceeds daily allowance')
        while block := source.read(min(1024**2, LIMIT + 1 - out.tell())):
            out.write(block)
            if out.tell() > LIMIT:
                raise ValueError('Forecast exceeds daily allowance')
    print('Single UK GRIB2 download, bytes', out.tell(), flush=True)
    out.seek(0)
    if out.read(4) != b'GRIB':
        raise ValueError('Unexpected download')
    out.seek(-4, 2)
    if out.read(4) != b'7777':
        raise ValueError('Incomplete file')
    out.seek(0)


def neighbours(lat, lon, cities):
    """Nearest nine grid centres by great-circle distance, with an edge guard."""
    import numpy as np
    from scipy.spatial import cKDTree
    def sphere(y, x):
        y, x = np.deg2rad(y), np.deg2rad(x)
        return np.column_stack((np.cos(y)*np.cos(x), np.cos(y)*np.sin(x), np.sin(y)))
    points = sphere([r[2] for r in cities], [r[3] for r in cities])
    dist, index = cKDTree(sphere(lat, lon)).query(points, k=9)
    covered = dist[:, -1] * 6371 < 6
    print('UK grid latitude bounds', round(float(lat.min()),3), round(float(lat.max()),3),
          'towns covered', int(covered.sum()), 'of', len(cities), flush=True)
    # The GB and Ireland subset can omit outlying islands. Never substitute
    # a distant boundary cell, or let one such town block all other towns.
    if not covered.any():
        raise ValueError('Unexpected grid coverage')
    return index[covered], [city for city, ok in zip(cities, covered) if ok]


def lead_of(field, start):
    """Take the actual valid time from each instantaneous surface message."""
    if (field['edition'] != 2 or field['discipline'] != 0 or
            field['parameterCategory'] != 1 or field['parameterNumber'] not in (7,52) or
            field['stepType'] != 'instant' or field['typeOfLevel'] != 'surface' or
            field['gridType'] != 'lambert_azimuthal_equal_area' or
            field['units'] != 'kg m**-2 s**-1'):
        raise ValueError('Unexpected precipitation field')
    def timestamp(date, hour):
        return datetime.strptime(f'{date:08d}{hour:04d}', '%Y%m%d%H%M').replace(tzinfo=timezone.utc)
    if timestamp(field['dataDate'], field['dataTime']) != start:
        raise ValueError('Wrong run')
    valid = timestamp(field['validityDate'], field['validityTime'])
    lead = (valid - start).total_seconds() / 3600
    if lead not in LEADS:
        raise ValueError('Unexpected valid time')
    return int(lead)


def rates(values, missing):
    import numpy as np
    bad = (~np.isfinite(values)) | (values == missing) | (values < 0)
    hourly = np.round(values.mean(axis=1) * 3600, 2)
    return [None if gap else float(number) for number, gap in zip(hourly, bad.any(axis=1))]


def decode(stream, start, cities):
    import eccodes as ec
    rows, grid = {}, None
    keys = ('edition','discipline','parameterCategory','parameterNumber','stepType','typeOfLevel',
            'gridType','units','dataDate','dataTime','validityDate','validityTime')
    while (gid := ec.codes_grib_new_from_file(stream)) is not None:
        try:
            meta = {k: ec.codes_get(gid, k) for k in keys}
            if grid is None:
                print('First GRIB field', *(meta[k] for k in keys), flush=True)
            hour = lead_of(meta, start)
            if hour in rows:
                raise ValueError('Duplicate valid time')
            digest = ec.codes_get(gid, 'md5Section3')
            if grid is None:
                grid = digest
                print('UK grid shape, scan, spacing and origin',
                      *(ec.codes_get(gid, k) for k in ('numberOfPointsAlongXAxis',
                        'numberOfPointsAlongYAxis','scanningMode','xDirectionGridLengthInMetres',
                        'yDirectionGridLengthInMetres','latitudeOfFirstGridPointInDegrees',
                        'longitudeOfFirstGridPointInDegrees')), flush=True)
                indices, cities = neighbours(ec.codes_get_array(gid, 'latitudes'),
                                             ec.codes_get_array(gid, 'longitudes'), cities)
            if digest != grid:
                raise ValueError('Grid changed within delivery')
            local = ec.codes_get_values(gid)[indices]
            rows[hour] = rates(local, ec.codes_get(gid, 'missingValue'))
        finally:
            ec.codes_release(gid)
    hours = sorted(rows)
    if tuple(hours) not in (LEADS, LEADS[1:]):
        raise ValueError('Missing forecast hours')
    return {'run': start.strftime('%Y-%m-%dT00:00:00Z'), 'checked': met.STAMP, 'hours': hours,
            'places': [row + [[rows[h][i] for h in hours]] for i,row in enumerate(cities)]}


def validate(doc, previous=None):
    """The writer accepts only complete, dated estimates for known city rows."""
    if set(doc) != {'run','checked','hours','places'}:
        raise ValueError('Unexpected fields')
    start = met.run_time(doc['run'])
    checked = met.run_time(doc['checked'])
    if (doc['run'] != start.strftime('%Y-%m-%dT00:00:00Z') or
            doc['checked'] != checked.strftime('%Y-%m-%dT%H:%M:%SZ') or
            start.date() != checked.date() or previous and previous['run'] > doc['run']):
        raise ValueError('Stale or invalid date')
    if tuple(doc['hours']) not in (LEADS, LEADS[1:]):
        raise ValueError('Invalid forecast hours')
    known = city_list()
    selected = [tuple(p[:-1]) for p in doc['places']]
    if (len(set(selected)) != len(selected) or len(selected) < .8*len(known) or
            not set(selected).issubset(map(tuple, known))):
        raise ValueError('Unknown or insufficient places')
    for *_, series in doc['places']:
        if len(series) != len(doc['hours']) or any(
                n is not None and (type(n) not in (int,float) or not 0 <= n <= 1000 or round(n,2) != n)
                for n in series):
            raise ValueError('Invalid rates')
    for slot in zip(*(p[-1] for p in doc['places'])):
        if sum(n is not None for n in slot) < .9*len(slot):
            raise ValueError('Incomplete coverage')


def main():
    path = delivery(met.NOW, met.read('rain', None))
    if not path:
        return
    day = met.STAMP[:10]
    if sys.argv[1:] == ['--check']:
        with open(os.environ['GITHUB_OUTPUT'], 'a') as out:
            print('day=' + day, file=out)
        print('Midnight precipitation file available for', day)
    elif sys.argv[1:] == ['--collect', day]:
        with tempfile.TemporaryFile() as raw:
            download(path, raw)
            data = decode(raw, met.NOW.replace(hour=0, minute=0, second=0), city_list())
        validate(data)
        met.save('rain', data)
        print('Published estimates prepared', data['run'], len(data['places']), 'places', data['hours'])
    else:
        raise ValueError('Missing or expired day reservation')


if __name__ == '__main__':
    try:
        main()
    except Exception as err:
        # Do not expose errors containing signed URLs, order IDs, file IDs or credentials.
        lines = [x.lineno for x in traceback.extract_tb(err.__traceback__) if x.filename.endswith('/rain.py')]
        print('::warning::UK precipitation unavailable', type(err).__name__, getattr(err,'code',''), lines)
        sys.exit(1)
