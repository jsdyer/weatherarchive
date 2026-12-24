"""Build the fixed Canadian comparison in bounded, resumable batches."""
import argparse
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import time
import canada_counts as vc

# One request at a time. Charge attempted days, including incomplete responses.
# Keep margin for the original pilot and original station study, before this ledger.
WINDOW = 8_500_000
BATCH = 4_200_000
RUNTIME = 4*3600+40*60
LEDGER = vc.ROOT/'scripts/canada-progress.json'
LENGTH = (vc.END.year-vc.FIRST)*12+vc.END.month
CODES = {str(a):(a,b) for a,b in vc.PERIODS}
DIRECTORY = 'dea807cfece33b671acfee76096e26660064739292f394864ba8e859e9470f1d'
GEOGRAPHY = {
    'source': 'https://app.geo.ca/en-ca/map-browser/record/e27c6eba-3c5d-4051-9db2-082dc6411c2c',
    'licence': 'Contains information licensed under the Open Government Licence – Canada',
    'terms': 'https://open.canada.ca/en/open-government-licence-canada',
    'ordering': 'GeoNames cities500 via Nightfinder (https://www.geonames.org/), CC BY 4.0 https://creativecommons.org/licenses/by/4.0/'
}

def load(path):
    return json.loads(path.read_text(encoding='utf-8'))

def write(path, obj, array_key=None):
    def encode(x):
        return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    if array_key:
        row=obj[array_key]
        base={k:v for k,v in obj.items() if k!=array_key}
        lines=encode(base)[:-1]+',"'+array_key+'":'
        if isinstance(row,list):
            lines+='[\n'+',\n'.join(map(encode,row))+'\n]}'
        else:
            lines+='{\n'+',\n'.join(encode(k)+':'+encode(row[k]) for k in sorted(row))+'\n}}'
    else:
        lines=encode(obj)
    path.parent.mkdir(exist_ok=True,parents=True)
    tmp=path.with_suffix('.tmp')
    tmp.write_text(lines+'\n',encoding='utf-8')
    tmp.replace(path)

def interval(period):
    a,b=vc.limits(period)
    return slice((a.year-vc.FIRST)*12,(b.year-vc.FIRST)*12+b.month)

def coverage(periods):
    return sum(interval(CODES[p]).stop-interval(CODES[p]).start for p in periods)

def locations(root):
    path=root/'locations.json'
    if sha256(path.read_bytes()).hexdigest()!=DIRECTORY:
        raise ValueError('Review the directory and remap any changed coordinates')
    return load(path)

class Archive:
    def __init__(self,root=vc.DATA):
        self.root=root
        self.places={row[0]:row for row in locations(root)}
        self.blocks={}
        self.rows={}
        self.changed=set()
        for path in sorted((root/'data').glob('*.json')):
            raw=load(path)
            if {k:v for k,v in raw.items() if k not in ('rows','blocks')}!={**vc.metadata(),**GEOGRAPHY}:
                raise ValueError('Check shard metadata')
            if raw['rows'].keys()!=raw['blocks'].keys():
                raise ValueError('Check history coverage')
            for key,values in raw['rows'].items():
                if key not in self.places or key[-2:]!=path.stem or len(values)!=LENGTH:
                    raise ValueError('Unexpected community result')
                stamps=raw['blocks'][key]
                if not stamps or not stamps.keys()<=CODES.keys():
                    raise ValueError('Unknown period')
                for code,period in CODES.items():
                    block=values[interval(period)]
                    if code in stamps:
                        date.fromisoformat(stamps[code])
                        vc.check_block(block,period)
                    elif any(v is not None for v in block):
                        raise ValueError('Data outside the collection window')
                self.rows[key]=values
                self.blocks[key]=stamps

    def add(self,key,code,values,stamp):
        if key not in self.places or code in self.blocks.get(key,{}):
            raise ValueError('Unknown ID or repeated period')
        vc.check_block(values,CODES[code])
        date.fromisoformat(stamp)
        self.rows.setdefault(key,[None]*LENGTH)[interval(CODES[code])]=values
        self.blocks.setdefault(key,{})[code]=stamp
        self.changed.add(key[-2:])

    def index(self):
        info=[]
        for key,place in self.places.items():
            measured=sum(n is not None for n in self.rows.get(key,[]))
            info.append(place+[measured,coverage(self.blocks.get(key,{}))])
        return dict(**vc.metadata(),**GEOGRAPHY,
            updated=max(v for codes in self.blocks.values() for v in codes.values()),
            total=len(info),ready=sum(p[-2]>0 for p in info),complete=sum(p[-1]==LENGTH for p in info),
            observed=sum(p[-2] for p in info),checked=sum(p[-1] for p in info),locations=info)

    def save(self):
        if not self.changed:
            return
        grouped={}
        for key in sorted(self.rows):
            if key[-2:] in self.changed:
                grouped.setdefault(key[-2:],[]).append(key)
        for suffix,keys in grouped.items():
            shard=dict(**vc.metadata(),**GEOGRAPHY,blocks={k:self.blocks[k] for k in keys},
                       rows={k:self.rows[k] for k in keys})
            write(self.root/'data'/(suffix+'.json'),shard,'rows')
        write(self.root/'index.json',self.index(),'locations')
        self.changed.clear()

    def todo(self,failed):
        # Give every community a recent comparison before filling earlier ranges.
        for code in ('2016','2006','1996','1986','1976','1970'):
            for key,place in self.places.items():
                if code not in self.blocks.get(key,{}) and failed.get(key+code,0)<3:
                    yield place,code

def seed(archive,path):
    data=load(path)
    if {k:v for k,v in data.items() if k not in ('collected','rows')}!=vc.metadata():
        raise ValueError('Unexpected pilot metadata')
    if not data['rows'].keys()<=set(vc.PILOT):
        raise ValueError('Unexpected pilot point')
    for key,periods in data['rows'].items():
        for code,values in periods.items():
            archive.add(key,code,values,data['collected'])
    archive.save()

def reserve(state,now,token,requested=BATCH):
    # A hard stop or cancellation holds the entire allocation until expiry.
    state['charges']=[c for c in state['charges'] if c['until']>now]
    if state.get('blocked') or state.get('resume',0)>now or datetime.fromtimestamp(now,timezone.utc).date()>=vc.STOP:
        return 0
    if any(c['run']==token for c in state['charges']):
        return 0
    remaining=WINDOW-sum(c['days'] for c in state['charges'])
    amount=min(BATCH,requested,remaining)
    if amount<max(map(vc.size,vc.PERIODS)):
        return 0
    state['charges'].append(dict(run=token,days=amount,until=now+86400+6*3600))
    return amount

def station_reservation(state,now,token,config):
    # The manual station reader allows up to three attempts at each year.
    first,last=config['first'],config['last']
    days=(date(last+1,1,1)-date(first,1,1)).days
    amount=3*days*len(config['cities'])
    if amount<=0 or reserve(state,now,token,amount)!=amount:
        raise SystemExit('No room for the full station run. Review the plan and available allowance.')

def collect(archive,state,token):
    charge=next(c for c in state['charges'] if c['run']==token)
    # Never use a stale or already finalized reservation.
    if charge.get('closed') or charge['until']-86400 < time.time()+RUNTIME+150:
        raise ValueError('Expired reservation')
    budget={'limit':charge['days'],'used':0,'until':time.monotonic()+RUNTIME}
    failures=state['failed']
    streak=done=0
    for place,code in archive.todo(failures):
        key=place[0]
        if time.monotonic()>=budget['until'] or budget['used']+vc.size(CODES[code])>budget['limit']:
            break
        try:
            result=vc.query(place,CODES[code],budget)
        except vc.Stop as e:
            print(str(e),flush=True)
            if '429' in str(e):
                state['resume']=int(time.time())+86400
            elif 'period has ended' not in str(e):
                state['blocked']=True
            break
        except vc.Unavailable:
            streak+=1
            failures[key+code]=failures.get(key+code,0)+1
            if streak>=3:
                state['resume']=int(time.time())+4*3600
                break
            time.sleep(5)
            continue
        failures.pop(key+code,None)
        archive.add(key,code,result,datetime.now(timezone.utc).date().isoformat())
        done+=1
        streak=0
        if done%25==0:
            print('Completed blocks:',done,'requested days:',budget['used'],flush=True)
    archive.save()
    charge.update(closed=True,days=budget['used'],until=int(time.time())+86400)
    print('Accepted blocks:',done,'attempted days:',budget['used'],flush=True)
    return done

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=('seed','validate','reserve','collect','stations'))
    parser.add_argument('--pilot',type=Path)
    parser.add_argument('--run')
    parser.add_argument('--small',action='store_true')
    args=parser.parse_args()
    archive=Archive()
    if args.action=='seed':
        seed(archive,args.pilot)
    elif args.action=='validate':
        if load(vc.DATA/'index.json')!=archive.index():
            raise ValueError('Rebuild community index')
    else:
        if not args.run or not re.fullmatch(r'[0-9]+-[0-9]+',args.run):
            raise ValueError('Expected run and attempt')
        state=load(LEDGER)
        if args.action=='stations':
            station_reservation(state,int(time.time()),args.run,load(LEDGER.with_name('freezing-locations.json')))
        elif args.action=='reserve':
            if not next(archive.todo(state['failed']),None):
                print('Queue exhausted')
                return
            amount=reserve(state,int(time.time()),args.run,160000 if args.small else BATCH)
            if not amount:
                print('No collection slot available')
                return
            print('Reserved daily rows:',amount)
        else:
            collect(archive,state,args.run)
        write(LEDGER,state)
    summary=archive.index()
    print('Ready',summary['ready'],'of',summary['total'],'fully checked',summary['complete'])

if __name__=='__main__':
    main()
