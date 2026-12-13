"""Save NASA GISTEMP LOTI departures in narrow latitude bands for local lookup."""
from datetime import date, timedelta
import gzip
import hashlib
import json
from pathlib import Path
import sys
import tempfile
from urllib.request import urlopen

import numpy as np

ROOT = Path(__file__).resolve().parents[1] / 'climate' / 'history'
FEED = 'https://data.giss.nasa.gov/pub/gistemp/gistemp1200_GHCNv4_ERSSTv5.nc.gz'


def pack(raw):
    try:
        import netCDF4
    except ImportError:
        # The local importer can read classic netCDF using scipy, too.
        from scipy.io import netcdf_file
        import io
        handle = netcdf_file(io.BytesIO(raw), mmap=False)
    else:
        handle = netCDF4.Dataset('gistemp',memory=raw)
        handle.set_auto_maskandscale(False)
    with handle as nc:
        def text(s):
            return s.decode() if isinstance(s, bytes) else s
        field, dates = nc.variables['tempanomaly'], nc.variables['time']
        if not ('1951-1980' in text(nc.history) and 'ILAND=1200' in text(nc.history)
                and text(dates.units).startswith('days since 1800-01-01')
                and text(field.units) == 'K' and abs(field.scale_factor-.01)<1e-9
                and field._FillValue == 32767 and np.array_equal(nc.variables['lat'][:],np.arange(-89,90,2))
                and np.array_equal(nc.variables['lon'][:],np.arange(-179,180,2))):
            raise ValueError('Unexpected NASA axes, encoding or reference period')
        months = [date(1800,1,1) + timedelta(days=int(t)) for t in dates[:]]
        if len(months)<1700 or any((m.year-1880)*12+m.month-1!=i for i,m in enumerate(months)):
            raise ValueError('Missing months')
        a = np.array(field[:], dtype='<i2')
        if a.shape!=(len(months),90,180) or np.any(np.abs(a[a!=32767])>3500) or np.min((a!=32767).sum(axis=(1,2)))<300:
            raise ValueError('Bad anomaly field')
    return months[-1].strftime('%Y-%m'), a


def update(file=None):
    today = date.today()
    manifest = ROOT/'index.json'
    current = json.loads(manifest.read_text()) if manifest.exists() else {}
    latest = (today.replace(day=1) - timedelta(days=1)).strftime('%Y-%m')
    if not file and current.get('through','') >= latest:
        return
    if file:
        data=Path(file).read_bytes()
    else:
        with urlopen(FEED, timeout=90) as r:
            data=r.read(60_000_000)
    checksum = hashlib.sha256(data).hexdigest()
    if checksum == current.get('sha256'):
        return
    through, grid = pack(gzip.decompress(data))
    if through < current.get('through',''):
        raise ValueError('Refusing older series')
    (ROOT/'bands').mkdir(exist_ok=True)
    # Each new month appends to each band's time-major storage. NASA may also revise history.
    with tempfile.TemporaryDirectory(dir=ROOT) as td:
        files=[]
        for i in range(grid.shape[1]):
            file=Path(td)/f'{i}.bin'
            file.write_bytes(grid[:,i,:].tobytes())
            files.append(file)
        for f in files:
            f.replace(ROOT/'bands'/f.name)
    info = dict(since='1880-01',through=through,months=len(grid),accessed=today.isoformat(),
                url=FEED,sha256=checksum)
    manifest.write_text(json.dumps(info,indent=2)+'\n')
    print('GISTEMP through',through,'in',grid.shape[1],'bands')


if __name__=='__main__':
    update(*sys.argv[1:])
