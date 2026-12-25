import {readSnapshot} from './compact.mjs';
import {measures,units,daysIn,searchKey,range,stationMonth,values,compare,distance,gridded,eraDays} from './model.mjs';
import {indexCities,findCities} from './cities/model.mjs';
const $=id=>document.getElementById(id), say=(id,text)=>$(id).textContent=text;
const opt=(v,label)=>new Option(label,v);
const world=$('world'), ctx=world.getContext('2d');
const colour=['#9de1ce','#f5bd8c'];
const selected=[], local=new Map(), daysCache=new Map();
const p=new URLSearchParams(location.search);
let rows=[],countries={},matches=[],coasts=[],sample,point=null,grid=null,offset=0,view=null,version=0,layerRequest=0;
const n=v=>Number.isFinite(v)?v.toFixed(1):'—';
const get=async(url,type='json')=>{
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error('Source unavailable');
 return r[type]();
};
const metric=()=>$('metric').selectedIndex;
const country=s=>countries[s[0].slice(0,2)]||s[0].slice(0,2);
const title=s=>s[0]?s[1]+' · '+country(s):s[1];
const month=i=>$(i?'mb':'ma');
function validMonth(m){return /^\d{4}-(0[1-9]|1[0-2])$/.test(m)&&m<=(new Date()).toISOString().slice(0,7);}
function markChanged(){
 version++;view=null;$('output').hidden=true;say('status','Choose Compare months to load these selections.');
}
function labels(){
 selected.forEach((s,i)=>{
   say(i?'b':'a',(i?'B · ':'A · ')+title(s));
   say(i?'sb':'sa',s[0]?s[0]+' · '+measures[metric()]+' · '+range(s,metric()):'Grid estimate · UTC days');
 });
}
function choose(s){
 const i=Number($('dest').value);
 selected[i]=s;
 if(s[0]&&s[5+metric()*2]&&s[5+metric()*2]<+month(i).value.slice(0,4))
   month(i).value=s[5+metric()*2]+month(i).value.slice(4);
 $('dest').value=String(1-i);
 markChanged();labels();paint();
 say('where','Set '+(i?'B':'A')+' to '+title(s)+'. The next pick sets '+(i?'A':'B')+'.');
}
function list(){
 $('list').replaceChildren();$('prev').disabled=!offset;$('next').disabled=offset+25>=matches.length;
 say('matches',matches.length?(offset+1)+'–'+Math.min(offset+25,matches.length)+' of '+matches.length.toLocaleString('en-CA')+' · '+measures[metric()]+(point?' by distance':' stations'):'No matches. Change the measure or search a shorter name.');
 for(const r of matches.slice(offset,offset+25)){
   const s=r.s,b=document.createElement('button'),detail=document.createElement('small');
   b.textContent=title(s);
   detail.textContent=(point?Math.round(r.km)+' km · ':'')+s[0]+' · '+range(s,metric());
   b.append(detail);b.onclick=()=>choose(s);$('list').append(b);
 }
 $('list').scrollTop=0;
}
let cityRows,cityRequest;
function citySeries(city){return ['',city.place,city.lat,city.lon,'city-'+city.id];}
async function loadCities(){
 if(!cityRequest)cityRequest=get('cities/places.json').then(indexCities).catch(()=>[]);
 cityRows=await cityRequest;
}
function cityResults(){
 const out=$('city-hits'),term=$('query').value.trim();
 out.replaceChildren();
 if(term.length<2)return;
 if(!cityRows){loadCities().then(cityResults);return;}
 const current=$('country').value;
 const region=new Intl.DisplayNames(['en'],{type:'region'});
 const hits=findCities(cityRows,term).filter(c=>!current||region.of(c.cc)===countries[current]);
 let offset=0;
 function more(){
   for(const city of hits.slice(offset,offset+8)){
     const button=document.createElement('button');
     button.textContent=city.place+' · ERA5 grid';
     button.onclick=()=>choose(citySeries(city));
     out.append(button);
   }
   offset+=8;
   if(offset<hits.length){
     const button=document.createElement('button');button.textContent='More cities';
     button.onclick=()=>{button.remove();const i=offset;more();out.children[i].focus();};
     out.append(button);
   }
 }
 more();
}
function filter(){
 cityResults();
 offset=0;
 const words=searchKey($('query').value).split(/\s+/).filter(Boolean);
 matches=rows.filter(r=>(!$('country').value||r.s[0].slice(0,2)===$('country').value)&&r.s[4+metric()*2]&&words.every(word=>r.key.includes(word)));
 if(point){
  for(const r of matches)r.km=distance(point,[r.s[2],r.s[3]]);
  matches.sort((a,b)=>a.km-b.km);
 }
 list();paint();
}
function rgb(v){
 const scale=reference?[[38,91,191],[167,215,245],[250,247,240],[250,173,125],[177,34,51]]:[[46,75,186],[153,234,247],[255,219,110],[190,37,53]];
 const pos=reference?Math.min(3.9999,Math.max(0,(v+10)/5)):Math.min(2.9999,Math.max(0,(v+40)*3/80)),i=Math.floor(pos);
 return 'rgb('+scale[i].map((a,j)=>Math.round(a+(scale[i+1][j]-a)*(pos-i))).join(',')+')';
}
function paint(){
 ctx.fillStyle='#091829';ctx.fillRect(0,0,1080,540);
 if(grid){
   for(let y=0;y<181;y++)for(let x=0;x<360;x++){
     ctx.fillStyle=rgb((grid[y*360+x]-(reference?.[y*360+x]||0))/10);ctx.fillRect(x*3-1,y*3-1,3,3);
     if(!x)ctx.fillRect(1079,y*3-1,1,3);
   }
 }else{
   ctx.fillStyle='#63cbbb99';const size=matches.length>600?1.6:5;
   for(const {s} of matches)ctx.fillRect((180+s[3])*3-size/2,(90-s[2])*3-size/2,size,size);
 }
 ctx.lineWidth=1.5;ctx.strokeStyle=grid?'#122945':'#a1b3c5';ctx.beginPath();
 for(const path of coasts)path.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo']((x+180)*3,(90-y)*3));
 ctx.stroke();
 function dot(lat,lon,fill,label){
    const x=(180+lon)*3,y=(90-lat)*3;
    ctx.fillStyle=fill;ctx.strokeStyle='#081627';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.fill();ctx.stroke();
    ctx.font='bold 25px system-ui';ctx.strokeText(label,x+10,y-5);ctx.fillText(label,x+10,y-5);
 }
 selected.forEach((s,i)=>dot(s[2],s[3],colour[i],i?'B':'A'));
 if(point)dot(...point,'white','');
}
function coords(){
 if(!['lat','lon'].every(id=>$(id).value!==''&&$(id).reportValidity())){say('where','Enter a latitude from −90 to 90 and a longitude from −180 to 180.');return;}
 return [+$('lat').value,+$('lon').value];
}
function locate(){
 const v=coords();if(!v)return;point=v;$('query').value='';$('country').value='';
 filter();
 showPoint();
}
world.onclick=e=>{
 const r=world.getBoundingClientRect();
 $('lat').value=(90-180*(e.clientY-r.top)/r.height).toFixed(2);
 $('lon').value=(360*(e.clientX-r.left)/r.width-180).toFixed(2);locate();
};
$('near').onclick=locate;
$('grid').onclick=()=>{const v=coords();if(v){point=v;choose(['','ERA5 · '+v.join(', '),...v]);}};
$('prev').onclick=()=>{offset=Math.max(0,offset-25);list();};
$('next').onclick=()=>{offset+=25;list();};
let typing;
$('query').oninput=()=>{clearTimeout(typing);typing=setTimeout(filter,110);};
$('country').onchange=filter;
$('reset').onclick=()=>{point=null;$('country').value=$('query').value='';showPoint();filter();};
const layers=[], fields=new Map();
let playing=false,playStep,reference=null;
function stopMonths(){
  playing=false;clearTimeout(playStep);say('play-months','Play months');
}
function previousYear(m){return String(+m.slice(0,4)-1)+m.slice(4);}
async function field(m){
  if(!fields.has(m)){
    const bytes=await get('grids/'+m+'.bin','arrayBuffer');
    if(bytes.byteLength!==360*181*2)throw Error('Incomplete grid');
    fields.set(m,new Int16Array(bytes));
  }
  return fields.get(m);
}
function showPoint(){
  const m=$('layer').value;
  const query=new URLSearchParams({layer:m});
  if(reference)query.set('change','1');
  if(point){
    query.set('lat',point[0]);query.set('lon',point[1]);
    if(grid){
      const current=gridded(grid,...point);
      const text=reference?' · '+previousYear(m)+' '+n(gridded(reference,...point))+' °C · change '+n(current-gridded(reference,...point))+' °C':'';
      say('where','Nearest grid point to '+point.join(', ')+' · '+m+' mean '+n(current)+' °C'+text+'.');
    }else say('where','Nearest stations to '+point.join(', ')+'.');
  }else say('where',grid?'Choose a point for its temperature and nearby stations.':'Choose a point for nearby stations.');
  $('map-link').href='?'+query.toString()+'#layers';
}
async function changeMonth(m){
  const seq=++layerRequest;
  $('layer').value=m;
  $('map-tools').hidden=!m;
  $('map-time').value=Math.max(0,layers.indexOf(m));
  $('map-time').setAttribute('aria-valuetext',m);
  const compare=layers.includes(previousYear(m));
  $('change').disabled=!compare;
  $('change').checked=compare&&$('change').checked;
  if(!m){
    grid=reference=null;
    say('scale','');paint();showPoint();return;
  }
  say('scale','Opening '+m+'…');
  try{
    const delta=$('change').checked;
    const [now,before]=await Promise.all([field(m),delta?field(previousYear(m)):null]);
    if(seq!==layerRequest)return;
    grid=now;reference=before;
    $('scale').classList.toggle('delta',delta);
    say('scale',delta?'−10 to +10 °C · '+m+' minus '+previousYear(m)+'. Blue is cooler, red is warmer.':'−40 to +40 °C · monthly mean air temperature at 2 m · 1° grid.');
    paint();showPoint();
    if(playing){
      const next=layers[layers.indexOf(m)+1];
      if(next)playStep=setTimeout(()=>changeMonth(next),950);
      else stopMonths();
    }
  }catch{
    if(seq!==layerRequest)return;
    stopMonths();grid=reference=null;paint();
    $('layer').value='';$('map-tools').hidden=true;
    say('scale','');say('where','Temperature layer unavailable. Showing station coverage.');
  }
}
$('layer').onchange=()=>{stopMonths();changeMonth($('layer').value);};
$('open-layers').onclick=()=>{stopMonths();changeMonth(layers.at(-1));};
$('change').onchange=$('layer').onchange;
$('map-time').oninput=()=>{stopMonths();changeMonth(layers[+$('map-time').value]);};
$('play-months').onclick=()=>{
  if(playing){stopMonths();return;}
  const selected=layers.indexOf($('layer').value);
  const first=$('change').checked?layers.findIndex(m=>layers.includes(previousYear(m))):0;
  playing=true;say('play-months','Pause');
  changeMonth(layers[selected===layers.length-1?first:selected+1]);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMonths();});
async function reading(s,m){
 if(!validMonth(m))throw Error('Choose a valid month in the past or present.');
 const [id,,lat,lon]=s;
 if(!id){
   if(+m.slice(0,4)<1940)throw Error('ERA5 starts in 1940. Select a later date.');
   const end=[m+'-'+daysIn(m),new Date(Date.now()-6*86400000).toISOString().slice(0,10)].sort()[0];
   if(end<m+'-01')throw Error('ERA5 has a delay of several days. Try an earlier month.');
   const q=new URLSearchParams({latitude:lat,longitude:lon,start_date:m+'-01',end_date:end,models:'era5',daily:'temperature_2m_max,temperature_2m_min,precipitation_sum',cell_selection:'nearest',elevation:'nan',timezone:'GMT'});
   const data=await get('https://archive-api.open-meteo.com/v1/archive?'+q);
   return {days:eraDays(data,m),month:m,via:'ERA5 via Open-Meteo · '+data.latitude+', '+data.longitude+' · UTC'};
 }
 if(m===sample.month&&sample.examples[id])return {...sample.examples[id],month:m};
 if(!daysCache.has(id)){
    const text=await get('https://www.ncei.noaa.gov/pub/data/ghcn/daily/all/'+id+'.dly','text');
    if(!text.startsWith(id))throw Error('NOAA file did not match the selected station.');
    if(daysCache.size>=6)daysCache.delete(daysCache.keys().next().value);
    daysCache.set(id,text);
 }
 return {days:stationMonth(id,m,daysCache.get(id)),month:m,via:'NOAA GHCN-Daily · '+id};
}
function inspect(i){
 const {a,b,unit}=view;
 $('day').value=i+1;
 $('cursor').setAttribute('x1',x(i));$('cursor').setAttribute('x2',x(i));
 const results=[a,b].map((s,j)=>(j?'B ':'A ')+month(j).value+'-'+String(i+1).padStart(2,'0')+' · '+n(s[i])+(s[i]!=null?' '+unit:''));
 say('reading',results.map((v,j)=>i<daysIn(month(j).value)?v:'No day '+(i+1)+' in '+month(j).value).join('   /   '));
}
const x=i=>60+(i+.5)*830/view.N;
function svg(tag,attrs,label){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,v] of Object.entries(attrs))node.setAttribute(key,v);
 if(label)node.textContent=label;
 $('chart').append(node);
}
function draw(){
 const {a,b,unit,N,k}=view;
 const all=[...a,...b].filter(Number.isFinite);
 const hi=Math.max(...all,0)+1,lo=Math.min(...all,0)-1;
 const y=v=>16+(hi-v)/(hi-lo)*214;
 $('chart').replaceChildren();$('day').max=N;
 for(const v of [...new Set([Math.floor(hi),0,Math.ceil(lo)])]){
    svg('line',{x1:57,x2:898,y1:y(v),y2:y(v),stroke:'#718293'});
    svg('text',{x:53,y:y(v)+6,fill:'#dbe6ee','text-anchor':'end','font-size':21},String(v));
 }
 for(let i=0;i<N;i++){
    if(!i||(i+1)%5===0)svg('text',{x:x(i),y:264,fill:'#dbe6ee','text-anchor':'middle','font-size':22},String(i+1));
    for(const [j,v] of [a[i],b[i]].entries())if(Number.isFinite(v))
      svg('rect',{x:x(i)+(j?1:-11),y:Math.min(y(v),y(0)),width:10,height:Math.max(2,Math.abs(y(0)-y(v))),fill:colour[j]});
 }
 svg('line',{id:'cursor',x1:0,x2:0,y1:1,y2:239,stroke:'white','stroke-width':2,'stroke-dasharray':'6 5'});
 const stats=compare(a,b,k);
 const diff=stats.delta;
 const delta=diff===null?'No days have both readings.':Math.abs(diff)<.05?'The two '+(k===2?'totals':'averages')+' match to one decimal place.':
   'A '+(k===2?'recorded ':'averaged ')+n(Math.abs(diff))+' '+unit+' '+(k===2?(diff>0?'more':'less'):(diff>0?'warmer':'cooler'))+' than B';
 say('story',delta);say('context',selected.map((s,i)=>s[1]+' ('+month(i).value+')').join(' / ')+' · '+measures[k]+' · '+stats.n+' matched day numbers out of '+N+' · '+(k===2?'Totals for those days only.':'Average difference for those days only.')+' A dash marks a gap.');
 $('records').replaceChildren();say('headA','A · '+unit);say('headB','B · '+unit);
 for(let i=0;i<N;i++){
    const tr=document.createElement('tr');
    for(const label of [String(i+1),n(a[i]),n(b[i])]){const td=document.createElement('td');td.textContent=label;tr.append(td);}
    $('records').append(tr);
 }
 $('extreme').disabled=!stats.n;
 $('extreme').onclick=()=>{
    const vals=a.map((v,i)=>v!=null&&b[i]!=null?Math.abs(v-b[i]):-1);
    inspect(vals.indexOf(Math.max(...vals)));
 };
 $('day').oninput=()=>inspect(+$('day').value-1);
 $('chart').onclick=e=>{
   const r=$('chart').getBoundingClientRect();
   inspect(Math.max(0,Math.min(N-1,Math.floor(((e.clientX-r.left)/r.width*900-60)*N/830))));
 };
 $('output').hidden=false;inspect(0);
}
async function run(){
 markChanged();
 const seq=version;
 say('status','Checking both months…');
 const result=await Promise.allSettled(selected.map((s,i)=>reading(s,month(i).value)));
 if(seq!==version)return;
 const data=result.map((r,i)=>r.status==='fulfilled'?r.value:{month:month(i).value,days:{},via:'Unavailable'});
 const k=metric(),[a,b]=data.map(r=>validMonth(r.month)?values(r,k):[]);
 const alerts=[];
 result.forEach((r,i)=>{
   const letter=i?'B':'A',s=selected[i];
   if(r.status==='rejected')alerts.push(letter+' · '+(r.reason?.message?.startsWith('ERA5')?r.reason.message:'Could not load this month. Check dates or try again.'));
   else if(![a,b][i].some(Number.isFinite))alerts.push(letter+' · No usable '+measures[k].toLowerCase()+' readings. '+(s[0]?'Station coverage: '+range(s,k)+'.':''));
 });
 say('status',alerts.join(' '));
 if(![...a,...b].some(Number.isFinite))return;
 view={a,b,k,N:Math.max(a.length,b.length),unit:units[k]};
 say('source',data.map((d,i)=>(i?'B · ':'A · ')+d.via).join(' / '));
 const key=s=>s[0]||s[4];
 $('link').hidden=selected.some(s=>!key(s));
 const q=new URLSearchParams({a:key(selected[0]),b:key(selected[1]),ma:month(0).value,mb:month(1).value,k});
 $('link').href='?'+q+'#comparison';
 draw();
}
$('csv').onclick=()=>{
 const {N,a,b,k,unit}=view;
 const lines=[['day','A station or grid','A month','B station or grid','B month','A '+measures[k]+' '+unit,'B '+measures[k]+' '+unit]];
 for(let i=0;i<N;i++) lines.push([i+1,selected[0][0]||selected[0][1],month(0).value,selected[1][0]||selected[1][1],month(1).value,a[i]??'',b[i]??'']);
 const body=lines.map(line=>line.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob([body],{type:'text/csv'}));
 const link=document.createElement('a');link.href=url;link.download='weather-comparison.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
};
$('run').onclick=run;
$('same').onclick=()=>{month(1).value=month(0).value;markChanged();};
$('past').onclick=()=>{
 if(!validMonth(month(0).value))return;
 selected[1]=selected[0];month(1).value=(Number(month(0).value.slice(0,4))-1)+month(0).value.slice(4);
 labels();paint();markChanged();
};
$('random').onclick=()=>{
 const valid=rows.filter(({s})=>s[4+metric()*2]&&s[5+metric()*2]>=2020&&s[4+metric()*2]<=2020);
 if(!valid.length)return;
 for(let i=0;i<2;i++){selected[i]=valid[Math.floor(Math.random()*valid.length)].s;month(i).value='2020-07';}
 labels();paint();markChanged();
};
$('metric').onchange=()=>{labels();filter();markChanged();};
for(const id of ['ma','mb'])$(id).oninput=markChanged;
function start(useLink){
 $('metric').selectedIndex=useLink&&['0','1','2'].includes(p.get('k'))?Number(p.get('k')):0;
 ['a','b'].forEach((key,i)=>{
   const entry=useLink&&local.get(p.get(key));
   selected[i]=entry||local.get(i?'CAN08202249':'CAN01104570')||local.get(Object.keys(sample.examples)[i]);
   month(i).value=entry&&validMonth(p.get('m'+key)||'')?p.get('m'+key):sample.month;
   month(i).max=new Date().toISOString().slice(0,7);
 });
 labels();paint();filter();
 if(!useLink||selected.every((s,i)=>sample.examples[s[0]]&&month(i).value===sample.month))run();
 else{markChanged();say('status','Pair restored. Choose Compare months to load daily values from the sources above.');}
}
async function init(){
 for(const b of document.querySelectorAll('main button,main input,main select'))b.disabled=true;
 const [catalogue,outline,monthData]=await Promise.all([readSnapshot('stations.json',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)}),get('coasts.json'),get('month.json')]);
 sample=monthData;coasts=outline;countries=catalogue.countries;
 rows=catalogue.rows.map(s=>{local.set(s[0],s);return {s,key:searchKey(s[0]+' '+title(s))};});
 for(const [code,name] of Object.entries(countries).sort((a,b)=>a[1].localeCompare(b[1])))$('country').add(opt(code,name));
 say('checked',rows.length.toLocaleString('en-CA')+' NOAA stations with a high, low or precipitation series · Directory checked '+sample.checked.slice(0,10)+'. The map shows stations with the selected measure at any time in the archive.');
 for(const b of document.querySelectorAll('main button,main input,main select'))b.disabled=false;
 $('examples').onclick=()=>start(false);
 const cityKeys=[p.get('a'),p.get('b')].filter(key=>/^city-\d+$/.test(key));
 if(cityKeys.length){
   await loadCities();
   for(const c of cityRows)if(cityKeys.includes('city-'+c.id))local.set('city-'+c.id,citySeries(c));
 }
 start(p.has('a')&&p.has('b'));
 if(cityKeys.length&&location.hash==='#comparison')$('comparison').scrollIntoView();
 const maps=await get('layers.json').catch(()=>({months:[]}));
 for(const m of maps.months.filter(d=>/^\d{4}-\d{2}$/.test(d)))$('layer').add(opt(m,m+' · ERA5 mean'));
 layers.push(...maps.months.filter(validMonth).sort());
 $('layers').hidden=!layers.length;
 if(maps.checked)say('map-checked',layers.length+' monthly grids · ERA5 checked '+maps.checked.slice(0,10));
 $('map-time').max=String(Math.max(0,layers.length-1));
 if(layers.length&&p.has('layer')){
   if(p.has('lat')&&p.has('lon')&&Math.abs(+p.get('lat'))<=90&&Math.abs(+p.get('lon'))<=180){
     $('lat').value=p.get('lat');$('lon').value=p.get('lon');locate();
   }
   $('change').checked=p.get('change')==='1';
   await changeMonth(layers.includes(p.get('layer'))?p.get('layer'):layers.at(-1));
   if(location.hash==='#layers')$('layers').scrollIntoView();
 }
}
init().catch(()=>say('matches','Station directory unavailable. Please reload or try Canadian stations.'));
