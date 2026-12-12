"""Build a smaller search index from the station directories for the Europe map."""
import json
from pathlib import Path
import sys

def build(root):
    source=json.loads((root/'climate/stations.json').read_text())
    uk=json.loads((root/'uk/data/stations.json').read_text())
    rows=[[code,label,lat,lon,area] for code,(label,area,lat,lon) in uk.items()]
    cities=json.loads((root/'climate/cities/places.json').read_text())
    rows.extend(['City',label,lat,lon,', '.join(filter(None,[area,cc]))]
        for _,label,lat,lon,cc,area in cities if 33<=lat<=68 and -14<=lon<=37)
    rows.extend([code,label,lat,lon,source['countries'].get(code[:2],code[:2])]
        for code,label,lat,lon,*_ in source['rows'] if 33<=lat<=68 and -14<=lon<=37)
    (root/'europe/places.json').write_text(json.dumps(rows,separators=(',',':'),ensure_ascii=False))

if __name__=='__main__':
    build(Path(sys.argv[1]))
