import {station,stationPicker} from '../../stations.mjs';
import {collectDailyPages} from '../../model.mjs';
import {$,card,download,el,get,monthNames} from '../explore.mjs';
import {classes,summarize,daily,sharedWeather} from './model.mjs';

const params=new URLSearchParams(location.hash.slice(1));
const examples={'Sherbrooke':'7028123','Québec City':'701S001','Ottawa':'6106001','Fredericton':'8101505','Halifax':'8202251','Fort Langley':'1102912'};
const now=new Date(),latest=now.getUTCFullYear(),completed=latest-(now.getUTCMonth()<6?1:0);
const short=d=>monthNames[+d.slice(5,7)-1].slice(0,3)+' '+Number(d.slice(8));
const dates=()=>[$('from').value+'-01-01',$('to').value+'-05-31'];
const picker=stationPicker($('site'),dates,()=>{});
const other=stationPicker($('other'),dates,()=>{});
const robustYear=(date,fallback)=>date>=1800&&date<=latest&&Number.isInteger(+date)?+date:fallback;
let selected,peer,series,active,point,request,lookup=new Map();
function select(date){
  point=active.days.find(d=>d.date===date)||active.days.find(d=>d.kind==='cross')||active.days[0];
  for(const b of $('months').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.date===point.date));
  $('detail').textContent=dayLabel(point);
  const p=new URLSearchParams({id:selected.id,first:selected.first,last:selected.last,date:point.date,month:$('scope').value});
  if(peer)p.set('other',peer.id);
  $('link').href='#'+p;history.replaceState(null,'','#'+p);
}
function description(d){
  const span=d.kind==='missing'?'Low '+d.low+' / high '+d.high:'Low '+d.low+' °C / high '+d.high+' °C';
  return d.date+' · '+span+' · '+classes[d.kind][0];
}
function dayLabel(d){
  if(!peer)return description(d);
  const counterpart=active.byDate.get(d.date);
  return 'A · '+description(d)+' / B · '+description(counterpart).slice(13);
}
function show(date){
  active=series.find(s=>s.year===+$('year').value);
  const {days,longest,start,end,count,usable}=active;
  $('title').textContent=(peer?'A · '+selected.name+' / B · '+peer.name:selected.name)+' · '+active.year;
  $('shared').hidden=!peer;
  $('cards').replaceChildren(
    card('Freeze–thaw',usable?count+' days':'No readings',usable+' of '+days.length+' days usable'),
    card('Longest run',usable?longest+' days':'—',start?short(start)+(end===start?'':' – '+short(end)):'No observed run')
  );
  $('best').disabled=!longest;
  $('best').textContent=peer?'Longest run at A':'Longest run';
  if(peer){
    const {left,right,both,usable:n}=active.shared;
    const total=k=>k+(k===1?' freeze–thaw day':' freeze–thaw days');
    const run=s=>s.usable?'Longest run at this station · '+s.longest+(s.longest===1?' day':' days'):'No readings at this station';
    $('shared').textContent='Read each date from left (A) to right (B). Counts use '+n+' of '+days.length+' days with readings at both stations. Select a day for both temperatures.';
    $('cards').replaceChildren(
      card('A · '+selected.name,n?total(left):'No overlap',run(active)),
      card('B · '+peer.name,n?total(right):'No overlap',run(active.peer)),
      card('Both on the same date',n?both+' of '+n+' days':'No overlap',n?(left-both)+' only at A · '+(right-both)+' only at B':'Try another year or station')
    );
  }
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
    if(peer){
      btn.classList.add('split');
      btn.style.setProperty('--peer',classes[active.byDate.get(d.date).kind][1]);
      btn.replaceChildren(el('span',+d.date.slice(8)));
    }
    btn.dataset.date=d.date;btn.title=dayLabel(d);btn.setAttribute('aria-label',btn.title);
    btn.onclick=()=>select(d.date);month.append(btn);
  }
  for(const b of $('bars').children)b.setAttribute('aria-pressed',String(+b.dataset.year===active.year));
  select(date);
}
function compare(date){
  const scope=+$('scope').value;
  series=Array.from({length:selected.last-selected.first+1},(_,i)=>summarize(selected.data,selected.first+i,scope));
  $('bars').replaceChildren();
  if(peer)for(const s of series){
    s.peer=summarize(peer.data,s.year,scope);
    s.byDate=new Map(s.peer.days.map(d=>[d.date,d]));
    s.shared=sharedWeather(s,s.peer);
  }
  const max=Math.max(1,...series.map(s=>peer?Math.max(s.shared.left,s.shared.right):s.count));
  for(const s of series){
    const bar=el('button','');
    const track=el('div',''),inner=el('i','');inner.style.width=(100*s.count/max)+'%';track.append(inner);
    bar.dataset.year=s.year;
    if(peer){
      const {left,right,usable}=s.shared;
      track.className='pair-track';
      const b=el('i','');track.append(b);
      inner.style.width=100*left/max+'%';b.style.width=100*right/max+'%';
      const label=el('span',usable?'A '+left+' · B '+right+' / '+usable+(usable<s.days.length?' *':''):'No overlap');
      label.className='pair-stat';
      bar.append(el('strong',s.year),track,label);
      bar.setAttribute('aria-label',s.year+' · '+left+' at A and '+right+' at B across '+usable+' shared days');
    }else{
      const stats=s.usable?s.count+' of '+s.usable+' days':'No data';
      bar.append(el('strong',s.year),track,el('span',stats+(s.usable<s.days.length?' *':'')));
    }
    bar.onclick=()=>{$('year').value=s.year;show(s.start);$('calendar').scrollIntoView();};
    $('bars').append(bar);
  }
  $('overview').textContent=(scope?monthNames[scope-1]:'January–May')+' · Observed freeze–thaw days out of usable days. * Incomplete period. Select a year for its calendar.';
  if(peer)$('overview').textContent=(scope?monthNames[scope-1]:'January–May')+' · A (top) '+selected.name+' and B (bottom) '+peer.name+'. Each row shows freeze–thaw counts out of dates with usable readings at both stations. * Incomplete period. Select a year.';
  show(date);
}
async function observations(id,first,last,signal){
  const url=daily(id,first,last);
  let saved;
  if(Object.values(examples).includes(id)){
    try{
      const sample=await get(id+'.json','json',signal);
      if(sample.id===id&&sample.first<=first&&sample.last>=last)saved=sample;
    }catch{/* Custom periods can use the ECCC records. */}
  }
  signal.throwIfAborted();
  let days=saved?.days;
  if(!saved){
    const features=await collectDailyPages(url,u=>get(u,'json',signal),n=>{
      if(!signal.aborted)$('status').textContent=id+' · Read '+n.toLocaleString('en-CA')+' station records…';
    });
    signal.throwIfAborted();
    days=features.map(({properties:p})=>[p.LOCAL_DATE.slice(0,10),p.MIN_TEMPERATURE,p.MAX_TEMPERATURE,p.MIN_TEMPERATURE_FLAG,p.MAX_TEMPERATURE_FLAG]);
  }
  const ref=lookup.get(id),data=new Map(days.map(d=>[d[0],d]));
  if(data.size!==days.length)throw Error('Duplicate station date');
  const note='ECCC station '+id+' · '+(saved?'Saved observations retrieved '+saved.retrieved:'Live query completed '+new Date().toISOString().slice(0,10));
  return {id,first,last,data,name:ref?ref.name+', '+ref.province:id,note,url:saved?.url||url.href};
}
async function load(id,first,last,date,second=''){
  request?.abort();request=new AbortController();
  const signal=request.signal;
  $('out').hidden=true;$('status').textContent='Reading daily highs and lows…';
  const valid=value=>/^\d[A-Z0-9]{6}$/.test(value);
  if(!valid(id)||second!==''&&!valid(second)){$('status').textContent='Choose a Canadian station or enter a climate ID for each filled field.';return;}
  if(id===second){$('status').textContent='Choose two different station IDs or clear the second field.';return;}
  if(first>last||last-first>=30){$('status').textContent='Choose up to 30 consecutive years, earliest first.';return;}
  try{
    const pair=await Promise.all([observations(id,first,last,signal),second?observations(second,first,last,signal):null]);
    if(signal.aborted)return;
    [selected,peer]=pair;
    $('year').replaceChildren();
    for(let y=first;y<=last;y++)$('year').add(new Option(y,y));
    $('year').value=+date?.slice(0,4)>=first&&+date?.slice(0,4)<=last?date.slice(0,4):last;
    $('source').href=selected.url;
    $('other-source').hidden=!peer;
    if(peer)$('other-source').href=peer.url;
    $('note').textContent=selected.note+(peer?' / '+peer.note:'')+' · Select a date to inspect it. Values marked E are estimated.';
    compare(date);
    $('status').textContent=coverageWarning();
    $('out').hidden=false;
  }catch{
    if(!signal.aborted){
      request.abort();
      $('status').textContent='Could not retrieve a complete record. Try a shorter period or one of the saved examples above.';
    }
  }
}
function coverageWarning(){
  return series.some(s=>peer?s.shared.usable:s.usable)?'':'No usable dates in common. Choose another period or station.';
}
for(const [a,b] of [['Sherbrooke','Fort Langley'],['Ottawa','Québec City']]){
  const btn=el('button',a+' & '+b);btn.className='secondary';
  btn.onclick=()=>{
    picker.set(examples[a],a);other.set(examples[b],b);
    $('from').value=completed-11;$('to').value=completed;$('scope').value=3;
    load(examples[a],completed-11,completed,undefined,examples[b]);
  };
  $('pairs').append(btn);
}
for(const [label,id] of Object.entries(examples)){
  const b=el('button',label);b.className='secondary';
  b.onclick=()=>{
    picker.set(id,label);other.set('');$('scope').value=0;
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
$('scope').onchange=()=>{compare(point.date);$('status').textContent=coverageWarning();};
$('year').onchange=()=>show();
$('best').onclick=()=>{select(active.start);$('months').querySelector('[aria-pressed=true]').focus();};
$('save').onclick=()=>download('maple-weather-'+selected.id+'.csv',[
  ['Station','Date','Minimum C','Maximum C','Minimum flag','Maximum flag','Classification'],
  ...series.flatMap(s=>s.days.flatMap(d=>{
    const row=(site,v)=>[site.id,v.date,...[1,2,3,4].map(i=>v.raw[i]),classes[v.kind][0]];
    return peer?[row(selected,d),row(peer,s.byDate.get(d.date))]:[row(selected,d)];
  }))
]);
$('query').onsubmit=e=>{e.preventDefault();load(picker.resolve(),+$('from').value,+$('to').value,undefined,other.resolve());};
get('../../data/stations.json').then(data=>{
  const rows=data.stations.map(station);lookup=new Map(rows.map(r=>[r.id,r]));picker.load(rows);other.load(rows);
}).catch(()=>{}).finally(()=>{
  const id=/^\d[A-Z0-9]{6}$/.test(params.get('id'))?params.get('id'):examples.Sherbrooke;
  const second=/^\d[A-Z0-9]{6}$/.test(params.get('other'))?params.get('other'):'';
  picker.set(id);other.set(second);load(id,+$('from').value,+$('to').value,params.get('date'),second);
});
