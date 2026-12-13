import {station,stationPicker} from '../../stations.mjs';
import {collectDailyPages} from '../../model.mjs';
import {$,card,download,el,get,monthNames} from '../explore.mjs';
import {classes,summarize,daily} from './model.mjs';

const params=new URLSearchParams(location.hash.slice(1));
const examples={'Sherbrooke':'7028123','Québec City':'701S001','Ottawa':'6106001','Fredericton':'8101505','Halifax':'8202251','Fort Langley':'1102912'};
const now=new Date(),latest=now.getUTCFullYear(),completed=latest-(now.getUTCMonth()<6?1:0);
const short=d=>monthNames[+d.slice(5,7)-1].slice(0,3)+' '+Number(d.slice(8));
const dates=()=>[$('from').value+'-01-01',$('to').value+'-05-31'];
const picker=stationPicker($('site'),dates,()=>{});
const robustYear=(date,fallback)=>date>=1800&&date<=latest&&Number.isInteger(+date)?+date:fallback;
let selected,series,active,point,request,lookup=new Map();
function select(date){
  point=active.days.find(d=>d.date===date)||active.days.find(d=>d.kind==='cross')||active.days[0];
  for(const b of $('months').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.date===point.date));
  $('detail').textContent=description(point);
  const p=new URLSearchParams({id:selected.id,first:selected.first,last:selected.last,date:point.date,month:$('scope').value});
  $('link').href='#'+p;history.replaceState(null,'','#'+p);
}
function description(d){
  const span=d.kind==='missing'?'Low '+d.low+' / high '+d.high:'Low '+d.low+' °C / high '+d.high+' °C';
  return d.date+' · '+span+' · '+classes[d.kind][0];
}
function show(date){
  active=series.find(s=>s.year===+$('year').value);
  const {days,longest,start,end,count,usable}=active;
  $('title').textContent=selected.name+' · '+active.year;
  $('cards').replaceChildren(
    card('Freeze–thaw',usable?count+' days':'No readings',usable+' of '+days.length+' days usable'),
    card('Longest run',usable?longest+' days':'—',start?short(start)+(end===start?'':' – '+short(end)):'No observed run')
  );
  $('best').disabled=!longest;
  $('months').replaceChildren();
  let month;
  for(const d of days){
    if(d.date.endsWith('-01')){
      month=el('div','');month.append(el('b',monthNames[+d.date.slice(5,7)-1]));
      for(const weekday of ['Mo','Tu','We','Th','Fr','Sa','Su'])month.append(el('small',weekday));
      $('months').append(month);
    }
    const btn=el('button',+d.date.slice(8));
    if(d.date.endsWith('-01'))btn.style.gridColumnStart=1+(new Date(d.date).getUTCDay()+6)%7;
    btn.style.setProperty('--key',classes[d.kind][1]);btn.className=d.kind;
    btn.dataset.date=d.date;btn.title=description(d);btn.setAttribute('aria-label',btn.title);
    btn.onclick=()=>select(d.date);month.append(btn);
  }
  for(const b of $('bars').children)b.setAttribute('aria-pressed',String(+b.dataset.year===active.year));
  select(date);
}
function compare(date){
  const scope=+$('scope').value;
  series=Array.from({length:selected.last-selected.first+1},(_,i)=>summarize(selected.data,selected.first+i,scope));
  $('bars').replaceChildren();
  const max=Math.max(1,...series.map(s=>s.count));
  for(const s of series){
    const bar=el('button','');
    const track=el('div',''),inner=el('i','');inner.style.width=(100*s.count/max)+'%';track.append(inner);
    bar.dataset.year=s.year;
    const stats=s.usable?s.count+' of '+s.usable+' days':'No data';
    bar.append(el('strong',s.year),track,el('span',stats+(s.usable<s.days.length?' *':'')));
    bar.onclick=()=>{$('year').value=s.year;show(s.start);$('calendar').scrollIntoView();};
    $('bars').append(bar);
  }
  $('overview').textContent=(scope?monthNames[scope-1]:'January–May')+' · Observed freeze–thaw days out of usable days. * Incomplete period. Select a year for its calendar.';
  show(date);
}
async function load(id,first,last,date){
  request?.abort();request=new AbortController();
  const signal=request.signal;
  $('out').hidden=true;$('status').textContent='Reading daily highs and lows…';
  if(!id||!/^\d[A-Z0-9]{6}$/.test(id)){$('status').textContent='Choose a Canadian station or enter a climate ID.';return;}
  if(first>last||last-first>=30){$('status').textContent='Choose up to 30 consecutive years, earliest first.';return;}
  const url=daily(id,first,last);
  let saved;
  if(Object.values(examples).includes(id)){
    try{
      const sample=await get(id+'.json','json',signal);
      if(sample.id===id&&sample.first<=first&&sample.last>=last)saved=sample;
    }catch{/* Query ECCC when a snapshot is unavailable. */}
  }
  if(signal.aborted)return;
  try{
    let days=saved?.days;
    if(!saved){
      const features=await collectDailyPages(url,u=>get(u,'json',signal),n=>{$('status').textContent='Read '+n.toLocaleString('en-CA')+' station records…';});
      if(signal.aborted)return;
      days=features.map(({properties:p})=>[p.LOCAL_DATE.slice(0,10),p.MIN_TEMPERATURE,p.MAX_TEMPERATURE,p.MIN_TEMPERATURE_FLAG,p.MAX_TEMPERATURE_FLAG]);
    }
    const station=lookup.get(id),data=new Map(days.map(d=>[d[0],d]));
    if(data.size!==days.length)throw Error('Duplicate station date');
    selected={id,first,last,data,name:station?station.name+', '+station.province:id};
    $('year').replaceChildren();
    for(let y=first;y<=last;y++)$('year').add(new Option(y,y));
    $('year').value=+date?.slice(0,4)>=first&&+date?.slice(0,4)<=last?date.slice(0,4):last;
    $('source').href=saved?.url||url.href;
    $('note').textContent='ECCC station '+id+' · '+(saved?'Saved observations retrieved '+saved.retrieved:'Live query completed '+new Date().toISOString().slice(0,10))+' · Select a date to inspect it. Values marked E are estimated.';
    compare(date);
    $('status').textContent=series.some(s=>s.usable)?'':'No usable daily pairs for these years and months. Choose another period or station.';
    $('out').hidden=false;
  }catch{
    if(!signal.aborted)$('status').textContent='Could not retrieve a complete record. Try a shorter period or one of the saved examples above.';
  }
}
for(const [label,id] of Object.entries(examples)){
  const b=el('button',label);b.className='secondary';
  b.onclick=()=>{
    picker.set(id,label);$('scope').value=0;
    $('from').value=completed-11;$('to').value=completed;
    load(id,completed-11,completed);
  };$('places').append(b);
}
for(const [name,color] of Object.values(classes)){
  const s=el('span',name);s.style.setProperty('--key',color);$('key').append(s);
}
monthNames.slice(0,5).forEach((m,i)=>$('scope').add(new Option(m,i+1)));
$('from').max=$('to').max=latest;
$('from').value=robustYear(params.get('first'),completed-11);
$('to').value=robustYear(params.get('last'),completed);
if(/^[0-5]$/.test(params.get('month')))$('scope').value=params.get('month');
$('scope').onchange=()=>{compare(point.date);$('status').textContent=series.some(s=>s.usable)?'':'No usable readings for this period.';};
$('year').onchange=()=>show();
$('best').onclick=()=>{select(active.start);$('months').querySelector('[aria-pressed=true]').focus();};
$('save').onclick=()=>download('maple-weather-'+selected.id+'.csv',[
  ['Station','Date','Minimum C','Maximum C','Minimum flag','Maximum flag','Classification'],
  ...series.flatMap(s=>s.days.map(d=>[selected.id,d.date,...[1,2,3,4].map(i=>d.raw[i]),classes[d.kind][0]]))
]);
$('query').onsubmit=e=>{e.preventDefault();load(picker.resolve(),+$('from').value,+$('to').value);};
get('../../data/stations.json').then(data=>{
  const rows=data.stations.map(station);lookup=new Map(rows.map(r=>[r.id,r]));picker.load(rows);
}).catch(()=>{}).finally(()=>{
  const id=/^\d[A-Z0-9]{6}$/.test(params.get('id'))?params.get('id'):examples.Sherbrooke;
  picker.set(id);load(id,+$('from').value,+$('to').value,params.get('date'));
});
