"""Count complete months in memory, retaining no daily records or credentialed URLs."""
import argparse
from calendar import monthrange
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, build_opener

CONFIG = Path(__file__).with_name('freezing-locations.json')
OUTPUT = CONFIG.parents[1] / 'climate' / 'freezing'
ECCC = 'https://api.weather.gc.ca/collections/climate-daily'
FIELDS = 'LOCAL_DATE,MIN_TEMPERATURE,MAX_TEMPERATURE,MIN_TEMPERATURE_FLAG,MAX_TEMPERATURE_FLAG'
VC = 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/'
SOURCES = {
    'eccc': ('Environment and Climate Change Canada, daily climate observations', ECCC),
    'visualcrossing': ('Weather Data by Visual Crossing', 'https://www.visualcrossing.com/')
}
DEFINITION = ('Days with a minimum below 0 °C and a maximum above 0 °C. '
              'A missing day or either missing temperature makes the month null.')
VC_STOP = date(2027,3,20)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def fetch(url):
    # Keep URLs, provider responses, and exception messages out of public logs.
    for attempt in range(3):
        try:
            with build_opener(NoRedirect).open(url, timeout=45) as response:
                if response.status != 200:
                    break
                return json.load(response)
        except HTTPError as exc:
            if exc.code not in (408, 500, 502, 503, 504):
                raise RuntimeError(f'Source replied HTTP {exc.code}') from None
        except (OSError, ValueError):
            pass
        if attempt < 2:
            time.sleep(2 ** attempt)
    raise RuntimeError('No usable source response')


def daily_eccc(city, year):
    climate = city['climate']
    query = urlencode(dict(f='json', CLIMATE_IDENTIFIER=climate,
                           datetime=f'{year}-01-01/{year}-12-31', limit=366,
                           sortby='LOCAL_DATE', properties=FIELDS))
    doc = fetch(ECCC + '/items?' + query)
    if len(doc['features']) != doc['numberMatched'] or doc['numberReturned'] != doc['numberMatched']:
        raise ValueError('Incomplete page')
    for item in doc['features']:
        props = item['properties']
        day = date.fromisoformat(props['LOCAL_DATE'][:10])
        if item['id'] != f'{climate}.{day.year}.{day.month}.{day.day}':
            raise ValueError('Unexpected station or date')
        low = None if props['MIN_TEMPERATURE_FLAG'] == 'M' else props['MIN_TEMPERATURE']
        high = None if props['MAX_TEMPERATURE_FLAG'] == 'M' else props['MAX_TEMPERATURE']
        yield day, low, high


def monthly(days, year):
    seen = set()
    valid = [0] * 13
    counts = [0] * 13
    for day, low, high in days:
        if day in seen or day.year != year:
            raise ValueError('Duplicate or unexpected date')
        seen.add(day)
        for value in (low, high):
            if value is not None and (type(value) not in (float, int) or not -90 <= value <= 60):
                raise ValueError('Unexpected temperature')
        if low is None or high is None:
            continue
        if high < low:
            raise ValueError('Inverted daily range')
        valid[day.month] += 1
        counts[day.month] += int(low < 0 < high)
    return {f'{year}-{m:02d}': counts[m] if valid[m] == monthrange(year, m)[1] else None
            for m in range(1, 13)}


def daily_visualcrossing(city, year):
    if date.today() >= VC_STOP:
        raise RuntimeError('Check the plan before resuming station imports')
    # Exact coordinates are shared with the station inventory, but Timeline
    # may combine observations from multiple stations near those coordinates.
    point = f'{city["lat"]},{city["lon"]}'
    query = urlencode(dict(unitGroup='metric', include='days', contentType='json',
                           elements='datetime,tempmin,tempmax', key=os.environ['VISUAL_CROSSING_API_KEY']))
    data = fetch(f'{VC}{point}/{year}-01-01/{year}-12-31?{query}')
    if not (abs(data['latitude']-city['lat']) <= .01 and abs(data['longitude']-city['lon']) <= .01):
        raise ValueError('Unexpected coordinates')
    for item in data['days']:
        yield date.fromisoformat(item['datetime']), item['tempmin'], item['tempmax']


def city_record(city, source, first, last):
    weather = source == 'visualcrossing'
    if weather:
        location = f'{city["station"]} area ({city["lat"]}°, {city["lon"]}°)'
        url = SOURCES[source][1]
    else:
        location = f'{city["station"]} ({city["climate"]})'
        params = dict(f='json', CLIMATE_IDENTIFIER=city['climate'], properties=FIELDS,
                      datetime=f'{first}-01-01/{last}-12-31', sortby='LOCAL_DATE', limit=5000)
        url = ECCC + '/items?' + urlencode(params)
    return dict(id=city['id'], name=city['name'], location=location, url=url, months={})


def collect_city(city, source, first, last):
    record = city_record(city, source, first, last)
    daily = daily_eccc if source == 'eccc' else daily_visualcrossing
    for year in range(first, last+1):
        try:
            result = monthly(daily(city, year), year)
            if not any(v is not None for v in result.values()):
                raise ValueError('No complete month')
        except Exception as exc:
            raise RuntimeError(f'{source} unavailable for {city["id"]} in {year} ({type(exc).__name__})') from None
        record['months'].update(result)
    print(city['id'], sum(v is not None for v in record['months'].values()), 'complete months', flush=True)
    return record


def save(source, records):
    attribution, url = SOURCES[source]
    data = dict(source=source, attribution=attribution, url=url,
                retrieved=date.today().isoformat(), definition=DEFINITION, cities=records)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    path = OUTPUT / f'{source}.json'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    tmp.replace(path)


def collect(source):
    if source == 'visualcrossing' and not os.environ.get('VISUAL_CROSSING_API_KEY', '').strip():
        raise RuntimeError('Set VISUAL_CROSSING_API_KEY in the collection environment')
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    first, last, cities = config['first'], config['last'], config['cities']
    if not (1900 <= first <= last < date.today().year and last-first < 13):
        raise ValueError('Select up to 13 completed calendar years')
    ids = set()
    for city in cities:
        if (not re.fullmatch('[a-z][a-z0-9-]+', city['id']) or city['id'] in ids
                or not re.fullmatch('[0-9][0-9A-Z]{6}', city['climate'])
                or not (41 < city['lat'] < 84 and -142 < city['lon'] < -52)):
            raise ValueError('Review location configuration')
        ids.add(city['id'])
    if len(ids) < 2:
        raise ValueError('At least two locations required')

    def run(city):
        return collect_city(city, source, first, last)

    if source == 'visualcrossing':
        # The licence permits one active request. Never parallelize this branch.
        records = [run(city) for city in cities]
    else:
        with ThreadPoolExecutor(max_workers=3) as pool:
            records = list(pool.map(run, cities))
    save(source, records)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', choices=SOURCES.keys(), required=True)
    try:
        collect(parser.parse_args().source)
    except RuntimeError as exc:
        raise SystemExit(str(exc)) from None
