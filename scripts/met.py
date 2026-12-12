"""Read Weather DataHub without forwarding API credentials across redirects."""
import json
import os
import sys
from urllib.parse import quote, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError

ROOT = 'https://data.hub.api.metoffice.gov.uk/'
FEEDS = {'LAND_OBS': 'observation-land/1/', 'MAP_IMAGES': 'map-images/1.0.0/',
         'MODELS': 'atmospheric-models/1.0.0/'}


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *a, **kw):
        return None


def fetch(name, path):
    key = os.environ['METOFFICE_'+name+'_API_KEY'].strip()
    if not key:
        raise ValueError('Missing credential')
    req = Request(ROOT+FEEDS[name]+path, headers={'apikey': key, 'Accept': 'application/json'})
    with build_opener(Direct).open(req, timeout=25) as resp:
        return json.load(resp)


from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
from math import isfinite
from time import sleep

BASE = Path('uk/data')
NOW = datetime.now(timezone.utc).replace(microsecond=0)
STAMP = NOW.isoformat().replace('+00:00', 'Z')
METRICS = ['temperature','humidity','mslp','wind_speed','wind_gust','visibility','wind_direction','pressure_tendency','weather_code']
ALPHABET = '0123456789bcdefghjkmnpqrstuvwxyz'


def read(name, fallback):
    p = BASE / (name+'.json')
    return json.loads(p.read_text()) if p.is_file() else fallback


def save(name, value):
    p = BASE / (name+'.json')
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(value, allow_nan=False, separators=(',',':'), sort_keys=True)+'\n')


def decode(code):
    """Cell centre, not an instrument's exact coordinates."""
    if len(code) != 6 or any(c not in ALPHABET for c in code):
        raise ValueError('Invalid geohash')
    bounds = [[-180,180],[-90,90]]
    dim = 0
    for letter in code:
        n = ALPHABET.index(letter)
        for mask in (16,8,4,2,1):
            interval = bounds[dim]
            interval[0 if n & mask else 1] = sum(interval)/2
            dim = 1-dim
    return [round(sum(part)/2,4) for part in bounds[::-1]]


def locations():
    # Grid of points around the UK including NI, islands and Scottish Highlands.
    # Fetch up to five near each point and reuse the geohashes between checks.
    out = dict(read('stations', {}))
    positions = [(60.3,-1.2),(59,-3),(58,-6.3),(57.2,-7.2),(55,-7.7),
                 (54.3,-7.7),(54.4,-6.1),(51.5,-.1),(49.4,-2.4),(49.9,-6.3)]
    for i,(west,east) in enumerate([(-6,1),(-5,1),(-5,2),(-5,2),(-5,2),(-5,1),
                                   (-5,1),(-5,0),(-6,-1),(-6,-1),(-6,-1),(-6,-2)]):
        positions += [(50+i*.75,j) for j in range(west,east+1)]
    for lat,lon in positions:
        rows = fetch('LAND_OBS',f'nearest?lat={lat}&lon={lon}&max=5')
        for loc in rows:
            code = loc['geohash']
            coords = decode(code)
            if not (49 <= coords[0] <= 61 and -9 <= coords[1] <= 2.5):
                continue
            out[code] = [loc.get('area') or code, loc.get('country') or '', *coords]
        sleep(.15)
    print('Discovery lookups',len(positions),'locations',len(out))
    return out


def normalize(raw):
    if not isinstance(raw,list):
        raise ValueError('Invalid observations')
    result={}
    for obs in raw:
        stamp = datetime.fromisoformat(obs['datetime'].replace('Z','+00:00'))
        if stamp.tzinfo is None or stamp.minute or stamp.second or not (NOW-timedelta(days=3) <= stamp <= NOW+timedelta(hours=1)):
            continue
        fields=[]
        for name in METRICS:
            v=obs.get(name)
            if name in ['wind_direction','pressure_tendency']:
                if v is not None and not re.fullmatch('[A-Za-z-]{1,14}',str(v)):
                    v=None
            elif type(v) not in (int,float) or not isfinite(v):
                v=None
            fields.append(v)
        if any(x is not None for x in fields[:6]):
            result[stamp.astimezone(timezone.utc).strftime('%Y-%m-%dT%H')]=fields
    return result


def collect():
    prev=read('status',{})
    discovered=prev.get('discovered')
    if not discovered or NOW.date().isoformat() >= (datetime.fromisoformat(discovered)+timedelta(days=28)).date().isoformat():
        stations=locations()
        discovered=STAMP
    else:
        stations=read('stations',{})
    if not 5 <= len(stations) <= 245:
        raise ValueError('Station discovery or budget check failed')
    success=0
    by_day={}
    for idx,code in enumerate(sorted(stations)):
        try:
            records=normalize(fetch('LAND_OBS',code))
        except HTTPError as err:
            if err.code in (401,403,429):
                raise
            continue
        except (ValueError, KeyError, OSError, TypeError):
            continue
        if records: success+=1
        if success==0 and idx>=8:
            raise ValueError('No valid observations')
        for instant,values in records.items():
            day=instant[:10]
            if day not in by_day: by_day[day]=read(day,{})
            by_day[day].setdefault(instant,{})[code]=values
        sleep(.2)
    if success < len(stations)*.6 or not by_day:
        raise ValueError('Too few valid responses, preserving prior archive')
    end=max(t for observations in by_day.values() for t in observations)
    if prev.get('last','') > end or datetime.fromisoformat(end+'+00:00')<NOW-timedelta(hours=12):
        raise ValueError('Source not current')
    for day,observations in by_day.items():
        save(day,observations)
    save('stations',stations)
    dates=sorted(set(prev.get('dates',[]))|set(by_day))
    save('status',dict(checked=STAMP,last=end,dates=dates,count=success,discovered=discovered,fields=METRICS))
    print(success,'locations with readings',len(dates),'UTC dates through',end)


def product_data(feed, path, accept, timeout=25):
    """Follow the provider's one-time download redirect without forwarding the key."""
    req=Request(ROOT+FEEDS[feed]+path,headers={
        'apikey':os.environ['METOFFICE_'+feed+'_API_KEY'].strip(),'Accept':accept})
    client=build_opener(Direct)
    try:
        response=client.open(req,timeout=timeout)
    except HTTPError as err:
        if err.code not in (302,303,307): raise
        dest=err.headers['Location']
        parsed=urlsplit(dest)
        if parsed.scheme!='https' or not (parsed.hostname or '').endswith(('.amazonaws.com','.metoffice.gov.uk','.blob.core.windows.net')):
            raise ValueError('Not a provider download host')
        response=client.open(Request(dest),timeout=timeout)
    return response


def frame_data(path, accept='image/png'):
    with product_data('MAP_IMAGES',path,accept) as response:
        payload=response.read(4_000_001)
    if len(payload)>4_000_000 or not payload.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Invalid map')
    return payload


def run_time(value):
    stamp=datetime.fromisoformat(value.replace('Z','+00:00'))
    if stamp.tzinfo is None:
        raise ValueError('Missing forecast time zone')
    return stamp.astimezone(timezone.utc)


def frame_info(info):
    """Keep only meteorological fields. The order ID and signed URL stay on the runner."""
    start=run_time(info['runDateTime'])
    step,=info['timesteps']
    lead=int(step)
    if lead<0 or lead>384:
        raise ValueError('Unexpected forecast hour')
    layer,=info['parameters']
    if not re.fullmatch('[a-zA-Z0-9 ._()-]{1,90}', layer):
        raise ValueError('Unexpected layer')
    return dict(run=start.strftime('%Y-%m-%d %H:%M'),
                valid=(start+timedelta(hours=lead)).strftime('%Y-%m-%d %H:%M'),
                hours=lead,layer=layer.replace('_',' ').strip())


def products(label):
    words=label.lower().split()
    if 'cloud' in words:return 'cloud'
    if 'temperature' in words:return 'temperature'
    if 'precipitation' in words or 'rainfall' in words:return 'rain'
    if 'pressure' in words:return 'pressure'
    if 'land' in words or 'landsea' in words:return 'land'
    raise ValueError('Unsupported parameter')


def european(info):
    region=info.get('region',{})
    if str(region.get('name','')).strip().lower() in ('europe','eur'):
        return True
    extent=region.get('extent',{})
    x,y=extent.get('x',{}),extent.get('y',{})
    try:
        return all(abs(float(v)-expected)<.2 for v,expected in (
            (x['lowerBound'],-14),(x['upperBound'],37),
            (y['lowerBound'],33),(y['upperBound'],68)))
    except (KeyError,TypeError,ValueError):
        return False


def lead_hours(row):
    # Every image is listed twice, an absolute issue date and a relative
    # issue hour. The last number is the issue time, never the forecast lead.
    match=re.search(r'_[A-Za-z]+(\d{1,3})_(?:\+\d{2}|\d{4,14})$',row['fileId'])
    if match:
        return int(match[1])
    if len(row.get('timesteps',[]))==1:
        return int(row['timesteps'][0])
    raise ValueError('Unknown image convention')


def describe(row,path):
    target=path+'/'+quote(row['fileId'],safe='')
    lead=lead_hours(row)
    # The individual response lists all hours for the product, even though
    # the PNG represents one. Check that the requested hour belongs to it.
    if not all(row.get(k) for k in ('timesteps','parameters','region')):
        meta=fetch('MAP_IMAGES',target)['fileDetails']['file']
    else:
        meta=row
    if lead not in {int(step) for step in meta['timesteps']}:
        raise ValueError('Forecast time unavailable')
    return frame_info(dict(meta,timesteps=[lead])),european(meta),target


def order_files(order):
    path='orders/'+quote(order['orderId'],safe='')+'/latest'
    files=fetch('MAP_IMAGES',path)['orderDetails']['files']
    print('Map files available',len(files),flush=True)
    groups={}
    for row in files:
        if not row.get('timesteps') and re.search(r'_\d{4,14}$',row['fileId']):
            continue # absolute alias of a relative run above
        groups.setdefault(run_time(row['runDateTime']),[]).append(row)
    return path,groups


def maps(orders):
    """Save two complete runs of the Europe order, reusing already validated files."""
    from concurrent.futures import ThreadPoolExecutor
    if not orders:return []
    path,groups=order_files(orders[0])
    old=read('models',{}).get('MAP_IMAGES',{}).get('frames',[])
    frames=[]
    payloads={}
    with ThreadPoolExecutor(3) as pool:
        for stamp in sorted(groups,reverse=True)[:2]:
            rows=groups[stamp]
            if len(rows)>60:
                raise ValueError('Unexpected number of files per run')
            run=stamp.strftime('%Y-%m-%d %H:%M')
            existing=[item for item in old if item['run']==run and item.get('region')=='Europe']
            if existing and all((BASE/x['file']).is_file() for x in existing):
                frames.extend([f for f in existing if f['product']!='land' or not frames])
                continue
            products_by_hour={}
            for info,allowed,target in pool.map(lambda x:describe(x,path),rows):
                if not allowed:
                    raise ValueError('Unexpected map extent')
                if info['run']!=run:
                    raise ValueError('Run changed during download')
                kind=products(info['layer'])
                hour=info['hours']
                if hour>24 or hour%3:continue
                # A land/sea mask has no weather. The other four layers already
                # include it. Save just one copy for reading the coastlines.
                if kind=='land' and (frames or hour!=0):continue
                fname='map-'+stamp.strftime('%Y%m%d%H')+'-'+kind+'-%02d.png'%hour
                entry=dict(**info,product=kind,file=fname,region='Europe')
                products_by_hour[kind,hour]=(entry,target)
            print('Frame counts for',run, sorted({kind:sum(key[0]==kind for key in products_by_hour)
                                                for kind,h in products_by_hour}.items()),flush=True)
            expected={(p,h) for p in ('temperature','rain','pressure','cloud') for h in range(0,25,3)}
            if not expected.issubset(products_by_hour):
                raise ValueError('Incomplete run')
            def download(pair):
                entry,url=pair
                params='?includeLand=true&legend=true' if entry['product']!='land' else ''
                try:
                    data=frame_data(url+'/data'+params)
                except Exception as err:
                    if entry['product']!='land':raise
                    print('Land layer unavailable',type(err).__name__,getattr(err,'code',''))
                    return None
                return entry,data
            for item in pool.map(download,products_by_hour.values()):
                if item:
                    entry,data=item
                    payloads[entry['file']]=data
                    frames.append(entry)
    if not frames:return []
    if old and max(f['run'] for f in frames)<max(f['run'] for f in old):
        raise ValueError('Stale weather maps')
    for filename,blob in payloads.items():
        (BASE/filename).write_bytes(blob)
    files={item['file'] for item in frames}
    for previous in BASE.glob('map-*.png'):
        if previous.name not in files: previous.unlink()
    print('Frame totals',len(frames),'downloaded',len(payloads),flush=True)
    return sorted(frames,key=lambda f:(f['run'],f['product'],f['hours']))


def check_orders():
    """Verify map delivery and model access without collecting observations."""
    for feed in ('MAP_IMAGES','MODELS'):
        try:
            suffix='?dataSpec=1.1.0' if feed=='MODELS' else ''
            orders=fetch(feed,'orders'+suffix)['orders']
            print(feed,'order count',len(orders),flush=True)
            if feed!='MAP_IMAGES' or not orders:continue
            path,groups=order_files(orders[0])
            if groups:
                print('Metadata groups',[(stamp.isoformat(),len(rows)) for stamp,rows in groups.items()])
                info,allowed,target=describe(groups[max(groups)][0],path)
                print('Metadata',info['layer'],info['run'],'Europe',allowed)
                data=frame_data(target+'/data?includeLand=true&legend=true')
                print('PNG size',int.from_bytes(data[16:20],'big'),int.from_bytes(data[20:24],'big'),len(data),flush=True)
        except Exception as err:
            print(feed,type(err).__name__,getattr(err,'code',''))


def model_info():
    result = read('models',{})
    for feed in ['MAP_IMAGES','MODELS']:
        suffix='?dataSpec=1.1.0' if feed=='MODELS' else ''
        try:
            payload = fetch(feed,'runs'+suffix)
            rows={}
            for entry in payload['runs']:
                if re.fullmatch(r'[a-zA-Z0-9._-]{1,48}',entry['modelId']):
                    stamps=[datetime.fromisoformat(x['runDateTime'].replace('Z','+00:00')).isoformat() for x in entry['completeRuns']]
                    if stamps: rows[entry['modelId']]=sorted(set(stamps))
            if rows and feed!='MAP_IMAGES':
                result[feed]={**result.get(feed,{}),'checked':STAMP,'runs':rows}
            print(feed,'available models',len(rows))
            orders=fetch(feed,'orders'+suffix)['orders']
            print(feed,'order count',len(orders))
            if feed=='MAP_IMAGES' and rows and orders:
                frames=maps(orders)
                if frames:
                    result[feed]={'checked':STAMP,'runs':rows,'frames':frames}
        except HTTPError as err:
            hints=err.read(1000).lower()
            tag=next((s for s in ('invalid api key','not subscribed','forbidden','quota','unauthorized','invalid subscription','invalid credentials') if s.encode() in hints),'')
            print('::warning::',feed, 'HTTP',err.code,tag)
        except Exception as err:
            import traceback
            print('::warning::',feed,type(err).__name__,[x.lineno for x in traceback.extract_tb(err.__traceback__) if x.filename.endswith('/met.py')])
    if result:
        save('models',result)


def atmospheric_inventory(orders):
    """Inspect only UK standard file descriptions, never a metered /data URL."""
    for order in orders:
        if order['modelId']!='mo-uk' or order['format']!='GRIB2':continue
        print('UK standard midnight only',order['requiredLatestRuns']==['00'],
              'requested hours',sorted({int(x) for x in order.get('timesteps',[])}))
        path='orders/'+quote(order['orderId'],safe='')+'/latest'
        files=fetch('MODELS',path+'?detail=FULL')['orderDetails']['files']
        print('UK standard file entries',len(files))
        if not files:continue
        latest=max(files,key=lambda f:run_time(f['runDateTime']))
        meta=fetch('MODELS',path+'/'+quote(latest['fileId'],safe=''))['fileDetails']['file']
        rain=[label for label in meta['parameters']
              if re.fullmatch(r'(?:total[-_ ])?precipitation[-_ ]rate(?:[-_ ]ground)?',label,re.I)]
        print('Latest UK grid',run_time(meta['runDateTime']).isoformat(),
              'precipitation rates',rain,'parameter count',len(meta['parameters']),
              'hours',sorted({int(x) for x in meta['timesteps']}))


def atmospheric_access():
    """Metadata only. Never log credentials, error bodies, IDs, names or files."""
    if not os.getenv('METOFFICE_MODELS_API_KEY','').strip():
        raise ValueError('Missing models credential')
    for resource in ('orders', 'runs'):
        for suffix in ('', '?dataSpec=1.1.0'):
            path=resource+suffix
            try:
                payload=fetch('MODELS',path)
                entries=payload[resource]
                if not isinstance(entries,list):
                    raise ValueError('Unexpected response')
                print('Atmospheric', path, 'OK', len(entries), resource)
                if resource=='orders' and suffix:atmospheric_inventory(entries)
            except HTTPError as err:
                body=err.read(2000).lower()
                hint=next((label for label in ('invalid api key', 'invalid credentials',
                    'not subscribed', 'invalid subscription', 'quota', 'unauthorized',
                    'forbidden') if label.encode() in body), 'unspecified')
                print('::warning::Atmospheric', path, 'HTTP', err.code, hint)
            except Exception as err:
                print('::warning::Atmospheric', path, type(err).__name__)


if __name__=='__main__':
    try:
        if '--atmospheric' in sys.argv:
            atmospheric_access()
        elif '--check' in sys.argv:
            check_orders()
        else:
            model_info()
            if '--models' not in sys.argv and read('status',{}).get('checked','')[:10]!=STAMP[:10]:
                collect()
    except Exception as err:
        print('::error::Met Office request failed',type(err).__name__,getattr(err,'code',''))
        sys.exit(1)
