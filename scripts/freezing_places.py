"""Rebuild the Canadian community directory from the published CGNDB and a pinned sort index.

Names, IDs and points adapted from Natural Resources Canada, Canadian Geographical
Names Database. Contains information licensed under the Open Government Licence – Canada.
https://app.geo.ca/en-ca/map-browser/record/e27c6eba-3c5d-4051-9db2-082dc6411c2c
https://open.canada.ca/en/open-government-licence-canada
Ordering uses the GeoNames cities500 population order adapted by Nightfinder, CC BY 4.0.
https://download.geonames.org/export/dump/  https://creativecommons.org/licenses/by/4.0/
No population threshold or claim of present habitation is implied by inclusion.
"""
import argparse
from collections import defaultdict
import csv
from hashlib import sha256
from io import BytesIO, TextIOWrapper
import json
import math
from pathlib import Path
import re
import unicodedata
from urllib.request import urlopen
from zipfile import ZipFile

NR = 'https://ftp.maps.canada.ca/pub/nrcan_rncan/vector/geobase_cgn_toponyme/prov_csv_eng/cgn_canada_csv_eng.zip'
SORT = 'https://raw.githubusercontent.com/jsdyer/nightfinder/a7b83c98a314e74a678025451b03ddfd9288196e/web/geonames.mjs'
OUT = Path(__file__).resolve().parents[1] / 'climate/freezing/ca/locations.json'
REGIONS = dict(zip(
    ['Alberta','British Columbia','Manitoba','New Brunswick','Newfoundland and Labrador',
     'Nova Scotia','Northwest Territories','Nunavut','Ontario','Prince Edward Island',
     'Quebec','Saskatchewan','Yukon'],
    'AB BC MB NB NL NS NT NU ON PE QC SK YT'.split(), strict=True))
# Fixed examples first. Where city and community records overlap, keep the city.
ANCHORS = 'CAPHL JBRIK JAPSJ JAGOL JBOBQ IACMP HAIMP GBEIN FEUZB EHTWR DAFMJ BAARG ABEFS KAHFT LBAMG OATRP FEVNT EHHUN IAKID'.split()
TERMS = {
    'City', 'Town', 'Separated Town', 'Community', 'Compact Rural Community',
    'Dispersed Rural Community', 'Hamlet', 'Organized Hamlet', 'Settlement',
    'Village', 'District Municipality', 'Municipality', 'Parish Municipality',
    'Northern Community', 'Summer Village', 'Village Municipality', 'Township Municipality',
    'Resort Village', 'Rural Community', 'Rural Village', 'Northern Village Municipality',
    'Northern Hamlet', 'Northern Village', 'Northern Settlement', 'Cree Village Municipality',
    'Cree Village', 'First Nation Village', 'Metis Settlement', 'Amerindian Settlement',
    'Community Government', 'Charter Community', 'United Townships Municipality',
    'Townsite', 'Resort Municipality', 'Naskapi Village', 'Naskapi Village Municipality',
    'Forest Village', 'Mountain Resort Municipality'
}


def key(name):
    return ''.join(c for c in unicodedata.normalize('NFKD', name.casefold()) if c.isalnum())


def distance(lat, lon, lat2, lon2):
    # Only used for short distances between records with the same normalized name.
    return 111.2 * math.hypot(lat-lat2, (lon-lon2) * math.cos(math.radians((lat+lat2)/2)))


def records(raw, geo):
    if sha256(geo).hexdigest() != '282d437ce92df38adc758a27c06ee59906a61c54662d6d2e341f4ce4489c5df1':
        raise ValueError('Review changed population order')
    ranked = defaultdict(list)
    for rank, (name, abbr, lat, lon, _) in enumerate(json.loads(geo.decode().split('export const places = ')[1].strip().removesuffix(';'))):
        ranked[abbr,key(name)].append((rank,lat,lon))
    candidates = []
    with ZipFile(BytesIO(raw)) as z:
        member = z.getinfo('cgn_canada_csv_eng.csv')
        if member.file_size > 130_000_000:
            raise ValueError('Unexpected archive size')
        with z.open(member) as f:
            for row in csv.DictReader(TextIOWrapper(f, encoding='utf-8-sig', newline='')):
                if row['Generic Category'] != 'Populated Place' or row['Generic Term'] not in TERMS:
                    continue
                ident, name, abbr = row['CGNDB ID'], row['Geographical Name'], REGIONS[row['Province - Territory']]
                lat, lon = float(row['Latitude']), float(row['Longitude'])
                if not (re.fullmatch('[A-Z]{5}', ident) and name.strip() and 41<lat<84 and -142<lon<-52 and row['Toponymic Feature ID']):
                    raise ValueError('Check CGNDB record '+ident)
                group = abbr,key(name)
                rank = min((r for r,y,x in ranked[group] if distance(lat,lon,y,x)<20), default=10**6)
                priority = (ANCHORS.index(ident) if ident in ANCHORS else len(ANCHORS),
                            rank, row['Concise Code']=='UNP', key(name), ident)
                candidates.append((priority, group, row['Toponymic Feature ID'], [ident,name,abbr,lat,lon]))
    used, coords, neighbours = set(), set(), defaultdict(list)
    ordered = []
    for _, group, feature, item in sorted(candidates):
        lat,lon = item[-2:]
        if feature in used or (lat,lon) in coords or any(distance(lat,lon,y,x)<12 for y,x in neighbours[group]):
            continue
        used.add(feature)
        coords.add((lat,lon))
        neighbours[group].append((lat,lon))
        ordered.append(item)
    # Include several places from every region early, then prefer higher-ranked names nationally.
    early = set(ANCHORS)
    for abbr in REGIONS.values():
        early.update([r[0] for r in ordered if r[2]==abbr][:10])
    result = sorted(ordered, key=lambda item: item[0] not in early)
    if ([r[0] for r in result[:len(ANCHORS)]] != ANCHORS or len(result)<14000
            or len({r[0] for r in result})!=len(result)
            or {r[2] for r in result[:450]}!=set(REGIONS.values())):
        raise ValueError('Review national coverage and examples')
    return result


def read(path, url):
    if path:
        return path.read_bytes()
    with urlopen(url, timeout=120) as r:
        return r.read(30_000_000)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--zip',type=Path, help='Saved CGNDB national ZIP')
    parser.add_argument('--order',type=Path, help='Pinned Nightfinder web/geonames.mjs')
    parser.add_argument('--output',type=Path,default=OUT)
    args=parser.parse_args()
    raw = read(args.zip, NR)
    data = records(raw, read(args.order, SORT))
    encoded = '[\n'+',\n'.join(json.dumps(item, ensure_ascii=False, separators=(',',':')) for item in data)+'\n]\n'
    args.output.parent.mkdir(exist_ok=True,parents=True)
    tmp=args.output.with_suffix('.tmp')
    tmp.write_text(encoded,encoding='utf-8')
    tmp.replace(args.output)
    print('CGNDB ZIP SHA-256',sha256(raw).hexdigest())
    print(len(data),'points in',args.output)
