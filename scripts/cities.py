"""Build a local GeoNames index and pack existing ERA5 monthly grids for city pairs."""
import io
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from zipfile import ZipFile

SOURCE = 'https://download.geonames.org/export/dump/'


def download(file):
    with urlopen(SOURCE+file, timeout=45) as response:
        return response.read(12_000_000)


def directory(archive, admin):
    areas = {row[0]: row[1] for line in admin.decode().splitlines() if len(row:=line.split('\t'))>=2}
    with ZipFile(io.BytesIO(archive)) as file:
        if file.getinfo('cities15000.txt').file_size > 60_000_000:
            raise ValueError('Unexpected city directory size')
        source = file.read('cities15000.txt').decode()
    records = []
    for line in source.splitlines():
        f = line.split('\t')
        if len(f)!=19 or not re.fullmatch('[A-Z]{2}', f[8]):
            raise ValueError('Unexpected GeoNames fields')
        lat, lon = float(f[4]), float(f[5])
        if not (-90<=lat<=90 and -180<=lon<=180 and f[1].strip()):
            raise ValueError('Invalid coordinates or place label')
        area = areas.get(f[8]+'.'+f[10], '')
        records.append((int(f[14]),[int(f[0]),f[1],lat,lon,f[8],area]))
    places = [row for pop,row in sorted(records,key=lambda item:(-item[0],item[1][0]))]
    ids = {c[0] for c in places}
    if len(places)<30000 or len(ids)!=len(places) or not {6173331,2648579,2650225}<=ids or len(areas)<3000:
        raise ValueError('Incomplete GeoNames index')
    return places


def refresh():
    places=directory(download('cities15000.zip'), download('admin1CodesASCII.txt'))
    target=Path('climate/cities/places.json')
    tmp=target.with_suffix('.tmp')
    tmp.write_text('[\n'+',\n'.join(json.dumps(c,ensure_ascii=False,separators=(',',':')) for c in places)+'\n]\n')
    tmp.replace(target)
    print('Indexed',len(places),'GeoNames places')


def pack(root):
    """Ten latitude rows per band. Two cities need at most two small reads."""
    folder=root/'climate'
    months=sorted(json.loads((folder/'layers.json').read_text())['months'])
    if not months or any(not re.fullmatch(r'\d{4}-(?:0[1-9]|1[0-2])',m) for m in months):
        raise ValueError('Invalid layer manifest')
    grids=[(folder/'grids'/(month+'.bin')).read_bytes() for month in months]
    if any(len(block)!=181*720 for block in grids):
        raise ValueError('Incomplete monthly layer')
    dest=folder/'cities'/'bands'
    dest.mkdir(exist_ok=True)
    for row in range(0,181,10):
        (dest/f'{row}.bin').write_bytes(b''.join(g[row*720:(row+10)*720] for g in grids))


if __name__=='__main__':
    if sys.argv[1:] == ['--refresh']:
        refresh()
    else:
        pack(Path(sys.argv[1]))
