"""Public NOAA GHCN-Daily directory and complete-month examples for Weather Archive."""
from collections import defaultdict
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.parse import urlencode
import calendar,datetime as dt,json,os,time,sys,math
ROOT=Path(__file__).resolve().parents[1]/'climate'
NOAA='https://www.ncei.noaa.gov/pub/data/ghcn/daily/'
CDO='https://www.ncei.noaa.gov/cdo-web/api/v2/data'
FIELDS=['TMAX','TMIN','PRCP']
STARTERS=['CAN01104570','CAN08202249','USW00024233','USW00094728','CAN01108395','ASN00066037']
def dump(path,value):
    payload=json.dumps(value,separators=(',',':'),ensure_ascii=False,allow_nan=False)+'\n'
    tmp=path.with_suffix('.tmp')
    tmp.write_text(payload)
    tmp.replace(path)
def fetch(url,token=None):
    headers={'User-Agent':'CoolCode.ca Weather Archive (+https://coolcode.ca/weatherarchive/)'}
    if token:headers['token']=token
    with urlopen(Request(url,headers=headers),timeout=60) as f:return f.read()
def directory(files=None):
    def get(key):
        raw=(Path(files)/(key+'.txt')).read_bytes() if files else fetch(NOAA+'ghcnd-'+key+'.txt')
        return raw.decode('latin1').splitlines()
    countries={r[:2]:r[3:].strip() for r in get('countries') if r.strip()}
    spans=defaultdict(lambda:[None]*6)
    for r in get('inventory'):
        if len(r)<45 or r[31:35] not in FIELDS:continue
        c=FIELDS.index(r[31:35])*2
        spans[r[:11]][c:c+2]=[int(r[36:40]),int(r[41:45])]
    rows=[]
    for r in get('stations'):
        sid=r[:11]
        if sid not in spans:continue
        lat=float(r[12:20]);lon=float(r[21:30])
        if abs(lat)>90 or abs(lon)>180:continue
        title=r[41:71].strip()
        state=r[38:40].strip()
        if state:title+=', '+state
        rows.append([sid,title,lat,lon,*spans[sid]])
    if len(rows)<100000 or len(countries)<190 or not set(STARTERS)<={r[0] for r in rows}:raise ValueError('Station catalogue is incomplete')
    return dict(countries=countries,rows=rows)
def raw_month(sid,month):
    rows={}
    for line in fetch(NOAA+'all/'+sid+'.dly').decode('ascii').splitlines():
        if line[:11]!=sid or line[11:17]!=month.replace('-','') or line[17:21] not in FIELDS:continue
        for i in range(calendar.monthrange(*map(int,month.split('-')))[1]):
            p=21+8*i
            if line[p+6]!=' ':continue
            v=int(line[p:p+5])
            if v!=-9999:rows.setdefault(str(i+1),[None]*3)[FIELDS.index(line[17:21])]=v/10
    return rows
def cdo_month(sid,month,token):
    query=dict(datasetid='GHCND',stationid='GHCND:'+sid,datatypeid=FIELDS,units='metric',limit=1000,startdate=month+'-01',enddate=month+'-%02d'%calendar.monthrange(*map(int,month.split('-')))[1])
    records=json.loads(fetch(CDO+'?'+urlencode(query,doseq=True),token)).get('results',[])
    rows={}
    for item in records:
        if item.get('station')!='GHCND:'+sid or item['date'][:7]!=month:raise ValueError('Unexpected NOAA record')
        flags=item.get('attributes','').split(',')
        if len(flags)>1 and flags[1]:continue
        v=item['value']
        if not math.isfinite(v) or not -110<=v<=3000:raise ValueError('Out-of-range reading')
        rows.setdefault(str(int(item['date'][8:10])),[None]*3)[FIELDS.index(item['datatype'])]=v
    return rows
def collect(files=None):
    today=dt.datetime.now(dt.timezone.utc).date()
    month=(today.replace(day=1)-dt.timedelta(days=1)).strftime('%Y-%m')
    token=os.getenv('NOAA_CDO_TOKEN','').strip()
    inv=directory(files)
    data={}
    for sid in STARTERS:
        name='GHCN-Daily'
        readings={}
        if token:
            try:
                readings=cdo_month(sid,month,token)
                if readings:name='Climate Data Online'
            except Exception as err:print('CDO unavailable',sid,getattr(err,'code',type(err).__name__))
            time.sleep(.35)
        if not readings:
            try:readings=raw_month(sid,month)
            except Exception as err:print('No bulk readings',sid,type(err).__name__)
        if readings:data[sid]={'via':name,'days':readings}
    if len(data)<2:raise ValueError('Too few valid examples. Retaining previous month.')
    dump(ROOT/'stations.json',inv)
    stamp=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    used=sum(x['via']=='Climate Data Online' for x in data.values())
    print('Stations:',len(inv['rows']),'month:',month,'examples:',len(data),'via CDO:',used,'key supplied:',bool(token))
    dump(ROOT/'month.json',dict(checked=stamp,stations=len(inv['rows']),month=month,examples=data))
if __name__=='__main__':collect(sys.argv[1] if len(sys.argv)>1 else None)
