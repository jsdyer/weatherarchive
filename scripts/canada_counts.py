"""Fixed, monthly-only Canadian community study. No daily data or query URLs on disk."""
import calendar
from datetime import date
import json
import math
import os
from pathlib import Path
import re
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener

from freezing import NoRedirect, VC, monthly, SOURCES, DEFINITION

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/'climate/freezing/ca'
FIRST = 1970
END = date(2026,11,30)
PERIODS = [(2016,2026),(1970,1975),(1976,1985),(1986,1995),(1996,2005),(2006,2015)]
CREDIT, URL = SOURCES['visualcrossing']
NOTICE = ('Monthly summaries are estimates for education. Source readings may be missing, '
          'interpolated, delayed or inaccurate. No warranty. Use official sources for warnings, '
          'safety decisions and emergency instructions.')
PLACES = 'Natural Resources Canada, Canadian Geographical Names Database'
PILOT = 'CAPHL JBRIK JAPSJ JAGOL JBOBQ IACMP HAIMP GBEIN FEUZB EHTWR DAFMJ BAARG ABEFS KAHFT LBAMG OATRP FEVNT EHHUN IAKID'.split()
STOP = date(2027,3,20)

class Stop(Exception):
    """No retry after a provider refusal or exhausted limit."""

class Unavailable(Exception):
    """Leave no server details in logs."""

def metadata():
    return dict(attribution=CREDIT, url=URL, definition=DEFINITION, notice=NOTICE,
                places=PLACES, start='1970-01', end='2026-11')

def limits(period):
    start, end = period
    return date(start,1,1), min(date(end,12,31),END)

def size(period):
    a,b=limits(period)
    return (b-a).days+1

def summarize(data, place, period):
    a,b=limits(period)
    _,_,_,lat,lon = place
    if not (abs(data['latitude']-lat) <= .01 and abs(data['longitude']-lon) <= .01):
        raise ValueError('Unexpected coordinates')
    groups = {y:[] for y in range(a.year,b.year+1)}
    for item in data['days']:
        day=date.fromisoformat(item['datetime'])
        if not a <= day <= b:
            raise ValueError('Unexpected date')
        groups[day.year].append((day,item.get('tempmin'),item.get('tempmax')))
    if not data['days']:
        raise ValueError('No history returned')
    values=[]
    for y,group in groups.items():
        values.extend(v for k,v in monthly(group,y).items() if k<=b.isoformat()[:7])
    return values

def query(place, period, budget):
    if date.today()>=STOP:
        raise Stop('Collection period has ended')
    if not os.getenv('VISUAL_CROSSING_API_KEY','').strip():
        raise Stop('Credential missing')
    _,_,_,lat,lon=place
    a,b=limits(period)
    if not (40<lat<85 and -142<lon<-51):
        raise ValueError('Invalid coordinates')
    fields=urlencode(dict(unitGroup='metric',include='days',elements='datetime,tempmin,tempmax',
                          contentType='json',key=os.environ['VISUAL_CROSSING_API_KEY']))
    if budget['used']+size(period)>budget['limit'] or time.monotonic()>=budget['until']:
        raise Stop('Batch limit reached')
    budget['used']+=size(period)
    try:
        with build_opener(NoRedirect).open(f'{VC}{lat},{lon}/{a}/{b}?{fields}',timeout=100) as r:
            if r.status!=200:
                raise Unavailable
            data=json.load(r)
        cost=data.get('queryCost')
        if cost is not None and (type(cost) not in (float,int) or not math.isfinite(cost) or not 0<=cost<=size(period)):
            raise Stop('Review query cost')
        return summarize(data,place,period)
    except Stop:
        raise
    except HTTPError as e:
        if e.code in (408,500,502,503,504):
            raise Unavailable('Temporary HTTP failure') from None
        raise Stop(f'Provider HTTP {e.code}') from None
    except Exception as e:
        raise Unavailable(type(e).__name__) from None

def check_block(values,period):
    a,b=limits(period)
    bounds=[calendar.monthrange(y,m)[1] for y in range(a.year,b.year+1)
            for m in range(1,13) if (y,m)<=(b.year,b.month)]
    if not isinstance(values,list) or len(values)!=len(bounds) or any(
            v is not None and (type(v)!=int or not 0<=v<=n) for v,n in zip(values,bounds)):
        raise ValueError('Bad monthly count')

def pilot():
    path=ROOT/'scripts/canada-pilot.json'
    places=json.loads(path.read_text())
    if [p[0] for p in places]!=PILOT:
        raise SystemExit('Review pilot coordinates')
    budget=dict(limit=400000,used=0,until=time.monotonic()+1400)
    report=dict(**metadata(),collected=date.today().isoformat(),rows={})
    for period in PERIODS:
        for place in places:
            try:
                values=query(place,period,budget)
                check_block(values,period)
            except (Stop,Unavailable) as e:
                print(place[0],period[0],str(e),flush=True)
                if isinstance(e,Stop):
                    return
                continue
            report['rows'].setdefault(place[0],{})[str(period[0])]=values
            Path('monthly-pilot.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
            print(place[0],period[0],sum(v is not None for v in values),'complete months',flush=True)
    print('Daily rows requested',budget['used'])

if __name__=='__main__':
    pilot()
