"""Prepare coastline GeoJSON for the station plot using Natural Earth 1:50m."""
import json
import sys
from pathlib import Path

# Source https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
coasts = []
for feature in json.loads(Path(sys.argv[1]).read_text())['features']:
    country = feature['properties']['ADM0_A3']
    if country not in ('GBR', 'IRL', 'GGY', 'JEY', 'IMN', 'FRA'):
        continue
    geom=feature['geometry']
    polygons = geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]
    for polygon in polygons:
        coords=polygon[0]
        if country=='FRA':
            # Keep the north coast alongside the Channel Islands.
            north=[[x,y] for x,y in coords if 48.2<y<52 and -6<x<4]
            if len(north)<2: continue
            coords=north+[[north[-1][0],48],[north[0][0],48]]
        if not all(-12 < lon < 4 and 47 < lat < 62 for lon,lat in coords):
            continue
        coasts.append([[round(lon,3), round(lat,3)] for lon,lat in coords])
Path('uk/coast.json').write_text(json.dumps(coasts,separators=(',',':'))+'\n')
