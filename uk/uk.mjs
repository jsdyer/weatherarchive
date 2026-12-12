import {metrics,projection,ranking,value,nearest,matched,coordinates,scale} from './model.mjs';
const $=id=>document.getElementById(id);
function html(tag,text,props={}){
  const el=document.createElement(tag);
  if(text!==undefined) el.textContent=text;
  return Object.assign(el,props);
}
function svg(tag,attrs,content){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,v] of Object.entries(attrs)) el.setAttribute(key,v);
  if(content!==undefined) el.textContent=content;
  return el;
}
async function json(url) {
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
  if(!r.ok) throw Error('Unable to load data');
  return r.json();
}
const format=n=>n===null?'—':(n===0?0:n).toLocaleString('en-GB',{maximumFractionDigits:1});
const hour=n=>String(n).padStart(2,'0')+':00';
const calendar=d=>new Date(d+'T00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',day:'numeric',timeZone:'UTC'});
const controls=['metric','day','hour','a','b'];
const start=new URLSearchParams(location.search);
let status,stations,ids,places,coast,points={},timer,archive={},day,metric=0,windowIndex=0,
    observations={},pair=[],ranks=[],low,high,version=0,lookupVersion=0;
const line=n=>n===null?'No reading':format(n)+' '+metrics[metric][1];
const title=id=>stations[id][0]+' · '+id;
const stationLabels={},towns={};
const choose=(k,v)=>{if([...$(k).options].some(o=>o.value===v)) $(k).value=v;};
function setPair(a,b){
  if(a===b)b=ids.find(v=>v!==a);
  $('a').value=a;$('b').value=b;
}
function pick(id,k) {
  if(!ids.includes(id)) return;
  if($(k==='a'?'b':'a').value===id) $(k==='a'?'b':'a').value=pair[k==='a'?0:1];
  $(k).value=id;
  pair=[$('a').value,$('b').value];
  stop();
  draw();
}
function selectPoint(id) {
  const k=$('slot').value;
  pick(id,k);
  $('slot').value=k==='a'?'b':'a';
  hint(id);
}
function hint(id) {
  $('hover').textContent=title(id)+' · '+line(value(observations[id],metric))+' · '+stations[id][2].toFixed(2)+', '+stations[id][3].toFixed(2);
}
function makeMap(){
  const land=svg('path',{d:coast.map(poly=>'M'+poly.map(([x,y])=>projection(x,y).join(',')).join('L')+'Z').join(' '),fill:'#3c5364',stroke:'#7592a4','stroke-width':1});
  $('map').append(land);
  for(const id of ids) {
    const [,,lat,lon]=stations[id], [x,y]=projection(lon,lat);
    const dot=svg('circle',{cx:x,cy:y,r:5});
    const tooltip=svg('title',{},title(id));
    dot.append(tooltip);
    dot.onclick=()=>selectPoint(id);
    dot.onmouseenter=()=>hint(id);
    $('map').append(dot);
    points[id]={dot,tooltip,x,y};
  }
}
function showMap(){
  for(const el of $('map').querySelectorAll('text')) el.remove();
  for(const id of ids){
    const v=value(observations[id],metric);
    const {dot,tooltip}=points[id];
    dot.setAttribute('fill',scale(low,high,v));
    dot.setAttribute('r',pair.includes(id)?8:v===null?3.5:5.5);
    dot.setAttribute('class',pair[0]===id?'pickA':pair[1]===id?'pickB':'');
    tooltip.textContent=title(id)+' · '+line(v);
  }
  for (const [i,id] of pair.entries()) {
    const {dot,x,y}=points[id];
    $('map').append(dot,svg('text',{x:x+(i===0?-15:15),y:y+5,'text-anchor':'middle'},i?'B':'A'));
  }
  $('min').textContent=line(low);$('max').textContent=line(high);
  $('coverage').textContent=ranks.length+' of '+ids.length+' station locations have a reading at this hour. The colour range spans the whole day.';
  hint(pair[0]);
}
function showRanks(){
  const q=$('filter').value.trim().toLowerCase(), order=$('sort').value;
  const table=$('rankings'),head=html('thead'),tr=html('tr');
  tr.append(...['Area and code',metrics[metric][1],'Set station'].map(t=>html('th',t)));
  head.append(tr);
  const sorted=ranks.filter(([id])=>stationLabels[id].toLowerCase().includes(q));
  if(order==='name') sorted.sort(([a],[b])=>title(a).localeCompare(title(b)));
  if(order==='low') sorted.reverse();
  $('rank-info').textContent=sorted.length+' reporting stations · '+hour(windowIndex)+' UTC · '+metrics[metric][0];
  const body=html('tbody');
  for(const [id,n] of sorted){
    const row=html('tr'),area=html('td'),number=html('td',format(n)),actions=html('td');
    if(pair.includes(id)) row.dataset.station=id===pair[0]?'a':'b';
    area.append(html('b',stations[id][0]),html('small',stations[id][1]+' · '+id));
    if(towns[id])area.append(html('small','Nearest to '+towns[id].join(', ')));
    for(const k of ['a','b']){
      const btn=html('button',k.toUpperCase(),{className:k==='a'?'':'secondary'});
      btn.setAttribute('aria-label','Select '+title(id)+' as '+k.toUpperCase());
      btn.onclick=()=>{pick(id,k);$('compare').scrollIntoView({block:'start'});$(k).focus({preventScroll:true});};
      actions.append(btn);
    }
    row.append(area,number,actions);body.append(row);
  }
  table.replaceChildren(head,body);
}
const stamp=i=>day+'T'+hour(i).slice(0,2);
function showPair(){
  $('match').replaceChildren();
  for(const [i,id] of pair.entries()){
    const card=html('div'), r=observations[id], [,country,lat,lon]=stations[id];
    const wind=(metric===3||metric===4)&&r?.[6]?' from '+r[6]:'';
    card.append(html('span',(i?'B':'A')+' · '+stations[id][0]),html('strong',line(value(r,metric))+wind),
                html('small',country+' · '+lat.toFixed(2)+', '+lon.toFixed(2)));
    if(towns[id])card.append(html('small','Nearest to '+towns[id].join(', ')));
    $('match').append(card);
  }
  const data=Array.from({length:24},(_,i)=>[i,...pair.map(id=>value(archive[stamp(i)]?.[id],metric))]);
  const summary=matched(data);
  $('summary').textContent=summary?summary.count+' matching hours. Largest gap of '+line(summary.gap)+' at '+hour(summary.hour)+' UTC.':'No matching hours. Try another station, measure or date.';
  const yvals=data.flatMap(r=>r.slice(1)).filter(v=>v!==null);
  const chart=$('trend');
  chart.replaceChildren();
  $('trend-name').textContent=metrics[metric][0]+' · '+calendar(day)+' · UTC';
  if(yvals.length){
    const min=Math.min(...yvals),max=Math.max(...yvals);
    const x=i=>60+16*i,y=v=>max===min?95:150-127*(v-min)/(max-min);
    for(const v of new Set([min,max])) chart.append(svg('path',{d:'M55 '+y(v)+'H430',stroke:'#65788d'}),svg('text',{x:50,y:y(v)+5,'text-anchor':'end'},format(v)));
    for(const i of [0,4,8,12,16,20,23]) chart.append(svg('text',{x:x(i),y:177,'text-anchor':'middle'},i));
    for(const k of [1,2]){
      const color=k===1?'#9de1ce':'#f5bd8c';
      let path='',cont=false;
      for(const item of data){
        const v=item[k];if(v===null){cont=false;continue;}
        path+=(cont?'L':'M')+x(item[0])+' '+y(v);cont=true;
        chart.append(svg('circle',{cx:x(item[0]),cy:y(v),r:2.8,fill:color}));
      }
      chart.append(svg('path',{d:path,fill:'none',stroke:color,'stroke-width':2.5,'stroke-dasharray':k===2?'5 3':'none'}));
    }
    chart.append(svg('line',{x1:x(windowIndex),y1:11,x2:x(windowIndex),y2:156,stroke:'white','stroke-dasharray':'4 3'}));
  }
  const table=$('details');
  table.replaceChildren();
  const head=html('tr');
  head.append(...['UTC','A · '+metrics[metric][1],'B · '+metrics[metric][1],'Gap'].map(s=>html('th',s)));
  table.append(head);
  for (const [i,a,b] of data) {
    const row=html('tr');
    row.append(...[hour(i),format(a),format(b),a===null||b===null?'—':format(Math.round(Math.abs(a-b)*10)/10)].map(s=>html('td',s)));
    table.append(row);
  }
}
function draw(){
  observations=archive[stamp(windowIndex)]||{};
  ranks=ranking(stations,observations,metric);
  for(const el of [$('cursor'),$('plot-cursor')]){
    el.value=windowIndex;el.setAttribute('aria-valuetext',hour(windowIndex)+' UTC');
  }
  $('hour').value=windowIndex;
  $('instant').textContent=calendar(day)+' · '+hour(windowIndex)+' UTC';
  const extremes=[ranks[0],ranks.at(-1)];
  ['high','low'].forEach((k,i)=>{
    const r=extremes[i],btn=$(k);
    btn.textContent=(i?'Lowest':'Highest')+' · '+(r?line(r[1])+' · '+title(r[0]):'No readings');
    btn.disabled=!r;
    btn.onclick=()=>r&&pick(r[0],i?'b':'a');
  });
  $('opposites').disabled=ranks.length<2;
  showMap();showPair();showRanks();
  const params=new URLSearchParams(controls.map(k=>[k,$(k).value]));
  $('share').href='?'+params;
  history.replaceState(null,'','?'+params+location.hash);
}
function range(){
  metric=Number($('metric').value);
  const values=Object.values(archive).flatMap(row=>Object.values(row).map(obs=>value(obs,metric))).filter(n=>n!==null);
  low=values.length?Math.min(...values):null;
  high=values.length?Math.max(...values):null;
  draw();
}
function stop(){clearInterval(timer); timer=null;$('play').textContent='Play day';}
function step(i){windowIndex=(i+24)%24;draw();}
async function openDay(initial=false){
  const d=$('day').value, rev=++version;
  stop();
  $('progress').textContent='Opening '+calendar(d)+'…';
  try{
    const response=await json('./data/'+d+'.json');
    if(rev!==version) return;
    archive=response;day=d;
    const available=Object.keys(archive).sort();
    windowIndex=Number(available.at(-1).slice(-2));
    if(initial&&start.has('hour')&&/^(?:[0-9]|1[0-9]|2[0-3])$/.test(start.get('hour'))) windowIndex=Number(start.get('hour'));
    $('dashboard').hidden=false;
    $('progress').textContent='';
    range();
  }catch(err){
    if(rev!==version) return;
    if(day)$('day').value=day;
    $('progress').textContent='Could not load that date. Refresh or try a different date.';
  }
}
function closest(lat,lon,name) {
  const match=nearest(stations,lat,lon);
  const results=$('results');
  if(!match) { results.textContent='Check the coordinates.';return; }
  const {id,km}=match;
  results.replaceChildren(html('p',name+' · '+title(id)+' is about '+km+' km away.'+(km>60?' This is a distant station.':'')));
  const actions=html('div',undefined,{className:'actions'});
  for(const k of ['a','b']) {
    const btn=html('button','Use as '+k.toUpperCase(),{className:'secondary'});
    btn.onclick=()=>pick(id,k);actions.append(btn);
  }
  results.append(actions);
}
async function remote(q,rev){
  const results=$('results');
  results.textContent='Looking up UK places…';
  try {
    const {results:list=[]}=await json('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams({name:q,count:15,countryCode:'GB',language:'en'}));
    if(rev!==lookupVersion)return;
    const options=list.filter(r=>r.country_code==='GB'&&Number.isFinite(r.latitude)&&Number.isFinite(r.longitude));
    if(!options.length) { results.textContent='No UK places found. Try a nearby town or coordinates.'; return; }
    results.replaceChildren(html('p','Pick a place to see the nearest station.'));
    for(const loc of options){
      const name=[loc.name,loc.admin2,loc.admin1].filter(Boolean).join(', ');
      const btn=html('button',name,{className:'secondary'});
      btn.onclick=()=>closest(loc.latitude,loc.longitude,name);
      results.append(btn,document.createTextNode(' '));
    }
  } catch(err) { if(rev===lookupVersion)results.textContent='Place search is unavailable. Enter coordinates or use the station lists.'; }
}
function nearby() {
  const rev=++lookupVersion,q=$('town').value.trim();
  const loc=coordinates(q);
  if(loc) return closest(...loc,q);
  const area=q.toLowerCase();
  const prefix=places.filter(([name])=>name.toLowerCase().startsWith(area));
  const match=places.find(([name])=>name.toLowerCase()===area)||(q.length>=3&&prefix.length===1?prefix[0]:null);
  if(match) return closest(match[1],match[2],match[0]);
  const options=ids.filter(id=>stationLabels[id].toLowerCase().includes(area));
  const results=$('results');
  if(!q||/[\d,]/.test(q)&&!options.length) { results.textContent='Enter a town or coordinates in the form 51.51, -0.13.'; return; }
  results.replaceChildren(html('p',options.length?'Select a station location.':'No local place match. Try another spelling, coordinates or an online lookup.'));
  for(const id of options) {
    const btn=html('button',title(id),{className:'secondary'});
    btn.onclick=()=>closest(stations[id][2],stations[id][3],stations[id][0]);
    results.append(btn,document.createTextNode(' '));
  }
  if(q.length>=2&&!/[\d,]/.test(q)){
    const btn=html('button','Search Open-Meteo for “'+q+'”');
    btn.onclick=()=>remote(q,rev);
    results.append(html('p','This sends only the place name to Open-Meteo.'),btn);
  }
}
function capital(first='London'){
  setPair(...[first,'Edinburgh'].map(place=>nearest(stations,...places.find(r=>r[0]===place).slice(1)).id));
}
function setStations(){
  pair=[$('a').value,$('b').value];stop();draw();
}
function events(){
  $('scotland').onclick=()=>{capital('Glasgow');setStations();};
  $('town').oninput=()=>{lookupVersion++;$('results').replaceChildren();};
  $('lookup').onsubmit=e=>{e.preventDefault();nearby();};
  $('day').onchange=()=>openDay();
  $('metric').onchange=()=>{stop();range();};
  for(const k of ['a','b']) $(k).onchange=()=>pick($(k).value,k);
  for(const id of ['hour','cursor','plot-cursor']) $(id).oninput=()=>{stop();step(Number($(id).value));};
  $('back').onclick=()=>{stop();step(windowIndex-1);};
  $('next').onclick=()=>{stop();step(windowIndex+1);};
  $('filter').oninput=showRanks;$('sort').onchange=showRanks;
  $('capital').onclick=()=>{capital();setStations();};
  $('opposites').onclick=()=>{setPair(ranks[0][0],ranks.at(-1)[0]);setStations();};
  $('surprise').onclick=()=>{
    const pool=ranks.length>1?ranks.map(v=>v[0]):[...ids];
    const a=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
    setPair(a,pool[Math.floor(Math.random()*pool.length)]);setStations();
  };
  $('play').onclick=()=>{
    if(timer)return stop();
    const hours=Object.keys(archive).sort().map(t=>+t.slice(-2));
    let i=0;
    const advance=()=>{step(hours[i++]);if(i===hours.length)stop();};
    $('play').textContent='Pause';
    timer=setInterval(advance,950);
    advance();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}
async function forecasts() {
  const models=await json('data/models.json');
  const names={
    'mo-global':'Global forecast', 'mo-uk':'UK forecast',
    'mo-uk-latlon':'UK latitude and longitude grid',
    'mo-mogrepsg':'Global ensemble · MOGREPS-G',
    'mo-mogrepsuk':'UK ensemble · MOGREPS-UK',
    'mo-uk-mimg':'UK and Europe map images'
  };
  const format=d=>new Date(d).toISOString().slice(0,16).replace('T',' ');
  const rows=[];
  for(const kind of ['MODELS','MAP_IMAGES']){
    const feed=models[kind];
    for(const [id,dates] of Object.entries(feed?.runs||{})){
      if(!dates.length)continue;
      const starts=dates.map(format).sort().reverse();
      rows.push({id,name:names[id]||id,starts,kind});
    }
  }
  if(!rows.length)return;
  const times=[...new Set(rows.flatMap(m=>m.starts))].sort().reverse();
  const select=$('model-hour');
  select.replaceChildren(...times.map(t=>new Option(t,t)));
  const shared=times.find(t=>rows.every(m=>m.starts.includes(t)));
  $('common').disabled=!shared;
  function display(){
    const selected=select.value;
    const count=rows.filter(m=>m.starts.includes(selected)).length;
    $('model-status').textContent=count+' of '+rows.length+' products had a completed run starting at '+selected+' UTC.';
    const cards=rows.map(m=>{
      const card=html('div'),found=m.starts.includes(selected);
      card.append(html('strong',m.name),html('span',found?'✓ Run available':'—'),
                  html('small','Latest start '+m.starts[0]+' UTC · '+m.starts.length+' saved'));
      if(m.kind==='MAP_IMAGES'&&found&&models.MAP_IMAGES.frames?.some(f=>f.run===selected)){
        card.append(html('a','Open this forecast',{href:'../europe/?issued='+encodeURIComponent(selected)}));
      }
      return card;
    });
    $('model-list').replaceChildren(...cards);
  }
  select.onchange=display;
  $('common').onclick=()=>{select.value=shared;display();};
  const count=rows.filter(m=>m.kind==='MODELS').length;
  $('runs').querySelector('summary').textContent='Met Office start times · '+count+' atmospheric models and map images';
  $('model-checked').textContent=['MODELS','MAP_IMAGES'].filter(k=>models[k]?.checked)
    .map(k=>(k==='MODELS'?'Models':'Map images')+' checked '+format(models[k].checked)+' UTC').join(' · ');
  $('runs').hidden=false;
  display();
  if(location.hash==='#runs'){$('runs').open=true;$('runs').scrollIntoView();}
}
async function init(){
  [status,stations,coast,places]=await Promise.all(['data/status','data/stations','coast','places'].map(p=>json(p+'.json')));
  ids=Object.keys(stations).sort((a,b)=>title(a).localeCompare(title(b)));
  for(const id of ids) stationLabels[id]=title(id)+' · '+stations[id][1];
  for(const [place,lat,lon] of places){
    const {id,km}=nearest(stations,lat,lon);
    if(km<=40&&!stations[id][0].toLowerCase().includes(place.toLowerCase())){
      (towns[id]??=[]).push(place+' ('+km+' km)');
    }
  }
  for(const [id,locations] of Object.entries(towns))stationLabels[id]+=' · nearest to '+locations.join(', ');
  $('cities').replaceChildren(...places.map(([name])=>new Option(name,name)));
  for(const k of ['a','b']) $(k).replaceChildren(...ids.map(id=>new Option(stationLabels[id],id)));
  $('metric').replaceChildren(...metrics.map(([name,u],i)=>new Option(name+' · '+u,i)));
  $('day').replaceChildren(...[...status.dates].reverse().map(d=>new Option(calendar(d),d)));
  $('hour').replaceChildren(...Array.from({length:24},(_,i)=>new Option(hour(i),i)));
  $('plot-cursor').max='23';
  const first=status.dates[0];
  $('fresh').textContent='Saved dates begin on '+calendar(first)+'. We check daily for the previous 48 hours across the UK and nearby islands and coasts. Last check '+status.checked.slice(0,16).replace('T',' ')+' UTC. '+status.count+' locations returned data. The first and last dates may be partial. Early or late reports can change on the next check.';
  capital();
  for (const k of ['day','metric','a','b']) choose(k,start.get(k));
  setPair($('a').value,$('b').value);
  pair=[$('a').value,$('b').value];
  makeMap();events();await openDay(true);
  forecasts().catch(()=>{});
}
init().catch(()=>{$('progress').textContent='Could not load the station archive. Please refresh.';});
