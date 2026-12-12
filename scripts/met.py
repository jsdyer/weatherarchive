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


def frame_data(path, accept='image/png'):
    """Follow the provider's one-time download redirect without forwarding the key."""
    req=Request(ROOT+FEEDS['MAP_IMAGES']+path,headers={
        'apikey':os.environ['METOFFICE_MAP_IMAGES_API_KEY'].strip(),'Accept':accept})
    client=build_opener(Direct)
    try:
        response=client.open(req,timeout=25)
    except HTTPError as err:
        if err.code not in (302,303,307): raise
        dest=err.headers['Location']
        parsed=urlsplit(dest)
        if parsed.scheme!='https' or not (parsed.hostname or '').endswith(('.amazonaws.com','.metoffice.gov.uk','.blob.core.windows.net')):
            raise ValueError('Not a provider download host')
        response=client.open(Request(dest),timeout=25)
    with response:
        payload=response.read(4_000_001)
    if len(payload)>4_000_000 or not payload.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('Invalid map')
    return payload


def frame_info(info):
    """Accept public product fields only. No API order name or signed URL is saved."""
    start=datetime.fromisoformat(info['runDateTime'].replace('Z','+00:00')).astimezone(timezone.utc)
    lead=int(info['timesteps'][0])
    if lead<0 or lead>384: raise ValueError('Unexpected forecast hour')
    label=' '.join(info['parameters']).replace('_',' ').strip()
    if not re.fullmatch('[a-zA-Z0-9 .-]{1,100}', label): raise ValueError('Unexpected layer')
    return dict(run=start.strftime('%Y-%m-%d %H:%M'),valid=(start+timedelta(hours=lead)).strftime('%Y-%m-%d %H:%M'),
                hours=lead,layer=label)


def maps(orders):
    choices={}
    for order in orders:
        if 'uk' not in order['modelId'].lower(): continue
        path='orders/'+quote(order['orderId'],safe='')+'/latest'
        for item in fetch('MAP_IMAGES',path)['orderDetails']['files']:
            info=frame_info(item)
            if info['hours']>24 or info['hours']%3: continue
            key=info['layer'],info['hours']
            if key not in choices or info['run']>choices[key][0]['run']:
                choices[key]=info,path+'/'+quote(item['fileId'],safe='')+'/data?includeLand=true&legend=true'
    frames=[]
    payloads=[]
    for key,(info,path) in sorted(choices.items()):
        payloads.append(frame_data(path))
        frames.append(dict(**info,file='map-%03d.png'%(len(frames)+1)))
    if frames:
        for old in BASE.glob('map-*.png'): old.unlink()
        for item,blob in zip(frames,payloads): (BASE/item['file']).write_bytes(blob)
    return frames


def check_orders():
    """Test each feed without collecting station data or writing any files."""
    for feed in ('MAP_IMAGES','MODELS'):
        try:
            suffix='?dataSpec=1.1.0' if feed=='MODELS' else ''
            orders=fetch(feed,'orders'+suffix)['orders']
            print(feed,'order count',len(orders),flush=True)
            if feed!='MAP_IMAGES':
                continue
            for order in orders[:3]:
                path='orders/'+quote(order['orderId'],safe='')+'/latest'
                files=fetch(feed,path)['orderDetails']['files']
                print('Map files available',len(files),flush=True)
                if files and not files[0].get('parameters'):
                    first=files[0]
                    print('Properties',sorted(k for k in first if re.fullmatch(r'[A-Za-z_]{1,30}',k)))
                    target=path+'/'+quote(first['fileId'],safe='')
                    try:
                        info=fetch(feed,target)['fileDetails']
                        print('Metadata keys',sorted(k for k in info if re.fullmatch(r'[a-zA-Z_]{1,30}',k)))
                        print('Metadata file keys',sorted(k for k in info['file'] if re.fullmatch(r'[A-Za-z_]{1,30}',k)))
                        labels=info['file'].get('parameters',[])
                        for key in labels:
                            if re.fullmatch(r'[a-zA-Z0-9 ._()-]{1,90}',key):print('Metadata layer',key)
                    except Exception as err:
                        print('Metadata retrieval',type(err).__name__,getattr(err,'code',''))
                    terms={'temperature','rain','pressure','cloud','temp','surface','rate','cover','wind','land','sea','precipitation','mslp','landsea','mask','total','reduced','level'}
                    for key in first:
                        if type(first[key]) in (list,str,dict):
                            words={k for k in re.findall('[a-z]+',str([x[key] for x in files if key in x]).lower()) if k in terms}
                            if words and re.fullmatch(r'[A-Za-z_]{1,30}',key):print('Preview parameter vocabulary',key,sorted(words))
                    for accept in ['image/png','application/x-grib']:
                        try:
                            data=frame_data(target+'/data?includeLand=true&legend=true',accept)
                            print('PNG size',int.from_bytes(data[16:20],'big'),int.from_bytes(data[20:24],'big'),len(data),flush=True)
                            break
                        except Exception as err:print('Preview download',accept,type(err).__name__,getattr(err,'code',''))
                for label in sorted(set(str(item['parameters'][0]) for item in files if item.get('parameters'))):
                    if not re.fullmatch(r'[a-zA-Z0-9 ._()-]{1,90}',label):
                        print('Unrecognized layer label')
                        continue
                    rows=[x for x in files if x.get('parameters',[None])[0]==label]
                    first=rows[0]
                    region=first.get('region',{}).get('name')
                    print('Layer',label,'files',len(rows),'region',region if region in ('Europe','UK') else 'other',flush=True)
                    try:
                        data=frame_data(path+'/'+quote(first['fileId'],safe='')+'/data?includeLand=true&legend=true')
                        print('PNG size',int.from_bytes(data[16:20],'big'),int.from_bytes(data[20:24],'big'),len(data),flush=True)
                    except Exception as err:
                        print('Map request',type(err).__name__,getattr(err,'code',''))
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
            if rows:
                result[feed]={**result.get(feed,{}),'checked':STAMP,'runs':rows}
            print(feed,'available models',len(rows))
            orders=fetch(feed,'orders'+suffix)['orders']
            print(feed,'order count',len(orders))
            if feed=='MAP_IMAGES' and rows and orders:
                frames=maps(orders)
                if frames: result[feed]['frames']=frames
        except HTTPError as err:
            hints=err.read(1000).lower()
            tag=next((s for s in ('invalid api key','not subscribed','forbidden','quota','unauthorized','invalid subscription','invalid credentials') if s.encode() in hints),'')
            print('::warning::',feed, 'HTTP',err.code,tag)
        except Exception as err:
            print('::warning::',feed,type(err).__name__)
    if result:
        save('models',result)


if __name__=='__main__':
    try:
        if '--check' in sys.argv:
            check_orders()
        else:
            model_info()
            if '--models' not in sys.argv and read('status',{}).get('checked','')[:10]!=STAMP[:10]:
                collect()
    except Exception as err:
        print('::error::Met Office request failed',type(err).__name__,getattr(err,'code',''))
        sys.exit(1)
