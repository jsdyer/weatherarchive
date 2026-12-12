"""Fetch and downsample monthly 2m temperature, without persisting request URLs."""
import contextlib
import datetime as dt
import json
import logging
import os
from pathlib import Path
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT/'climate'/'grids'
CDS = 'reanalysis-era5-single-levels-monthly-means'

def scrub(e):
    s=str(e).lower()
    for key,msg in [('licence','dataset terms need acceptance'),('license','dataset terms need acceptance'),('terms of use','dataset terms need acceptance'),('401','authentication rejected'),('403','permission denied'),('400','invalid request'),('404','dataset unavailable'),('timeout','timeout'),('429','rate limited')]:
        if key in s:return msg
    return type(e).__name__

def check_grid(source,expected):
    import netCDF4 as nc
    import numpy as np
    fields={}
    with nc.Dataset(source) as ds:
        lat=ds.variables['latitude'][:]
        lon=ds.variables['longitude'][:]
        assert len(lat)==721 and np.allclose(lat,np.arange(90,-90.1,-.25)), 'latitude'
        assert len(lon)==1440 and np.allclose((lon-lon[0]),np.arange(0,360,.25)), 'longitude'
        start=int(np.argmin(np.abs((lon+360)%360-180)))
        clock=ds.variables['valid_time' if 'valid_time' in ds.variables else 'time']
        data=ds.variables['t2m']
        assert data.units=='K'
        for i,t in enumerate(nc.num2date(clock[:],clock.units)):
            code=t.strftime('%Y-%m')
            a=data[i,:,:].squeeze()
            if a.shape!=(721,1440) or np.ma.count_masked(a) or not (a.min()>150 and a.max()<350):
                raise ValueError('invalid temperature field')
            # Sample every fourth point rather than interpolate. Include both poles.
            c=np.roll(a,-start,axis=1)[::4,::4]-273.15
            fields[code]=np.rint(c*10).astype('<i2').tobytes()
    if set(fields)!=set(expected):raise ValueError('incomplete dates')
    return fields

def fetch(years,months):
    import cdsapi
    request=dict(product_type=['monthly_averaged_reanalysis'],variable=['2m_temperature'],year=list(map(str,years)),
        month=[f'{m:02d}' for m in months],time=['00:00'],data_format='netcdf',download_format='unarchived')
    logging.disable(logging.CRITICAL)
    with tempfile.TemporaryDirectory() as d:
        file=Path(d)/'field.nc'
        with open(os.devnull,'w') as log, contextlib.redirect_stdout(log),contextlib.redirect_stderr(log):
            api=cdsapi.Client(url='https://cds.climate.copernicus.eu/api',key=os.environ['CDS_API_TOKEN'].strip(),
                              quiet=True,progress=False,retry_max=2,timeout=90)
            api.retrieve(CDS,request,str(file))
        if zipfile.is_zipfile(file):
            with zipfile.ZipFile(file) as z:
                entry,=[i for i in z.namelist() if i.endswith('.nc')]
                (Path(d)/'data.nc').write_bytes(z.read(entry))
            file=Path(d)/'data.nc'
        fields=check_grid(file,[f'{y}-{m:02d}' for y in years for m in months])
        BASE.mkdir(parents=True,exist_ok=True)
        for code,payload in fields.items():(BASE/(code+'.bin')).write_bytes(payload)
        print('Validated and saved',len(fields),'ERA5 global fields')

def refresh(today):
    end=today.replace(day=1)-dt.timedelta(days=1)
    if today.day<8:end=end.replace(day=1)-dt.timedelta(days=1)
    if not os.getenv('CDS_API_TOKEN','').strip():
        print('::warning::Climate Data Store token unavailable. Existing layers retained.')
        return
    try:
        # Load the last full year and the current year's complete months.
        # Recheck early-release fields until they are final.
        years=[end.year-1,end.year]
        for year in years:
            months=[m for m in range(1,(12 if year!=end.year else end.month)+1)
                    if not (BASE/f'{year}-{m:02d}.bin').exists()
                    or (BASE/f'{year}-{m:02d}.bin').stat().st_size!=360*181*2
                    or (end.year-year)*12+end.month-m<=3]
            if months:fetch([year],months)
    except Exception as exc:
        print('::warning::CDS check: '+scrub(exc)+'. Retaining earlier layers. NOAA collection is independent.')
        return
    months=sorted([p.stem for p in BASE.glob('????-??.bin') if p.stat().st_size==360*181*2],reverse=True)
    expected={f'{year}-{m:02d}' for year in years
              for m in range(1,(12 if year!=end.year else end.month)+1)}
    if expected.issubset(months):
        checked=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        (BASE.parent/'layers.json').write_text(json.dumps(dict(months=months,checked=checked))+'\n')

if __name__=='__main__':refresh(dt.datetime.now(dt.timezone.utc).date())
