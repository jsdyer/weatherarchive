import {labels,descriptions,issueTimes,pairs,nearest,project,pinpoint} from './model.mjs';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const format=s=>new Date(s.replace(' ','T')+'Z').toLocaleString('en-GB',{
  day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'UTC'});
const modelTime=f=>labels[f.product]+' · '+format(f.run)+' UTC · +'+f.hours+' h';
let product='temperature', frames=[], steps=[], timer=0, request=0, running=false;
const controls=Object.keys(labels);
const locationOf=f=>'../uk/data/'+f.file;
const state=()=>[$('run').value,product,$('other').value];
const clock=()=>steps[+$('time').value]?.[0]?.valid;
function stop(){
  running=false;clearTimeout(timer);$('play').textContent='Play';
}
async function draw(i){
  const token=++request;
  const [a,b]=steps[i];
  $('time').value=$('valid').value=String(i);
  $('time').setAttribute('aria-valuetext',a.valid+' UTC');
  $('prev').disabled=i===0;$('next').disabled=i===steps.length-1;
  const q=new URLSearchParams({layer:product,issued:a.run,valid:a.valid});
  if(b)q.set('compare',$('other').value);
  $('share').href='?'+q;
  $('loading').textContent='Opening maps…';
  $('maps').setAttribute('aria-busy','true');
  const items=b?[a,b]:[a];
  try{
    const images=await Promise.all(items.map(async f=>{
      const img=new Image();
      img.src=locationOf(f);
      img.alt=labels[f.product]+' forecast for Europe, valid '+f.valid+' UTC. Model started '+f.run+' UTC.';
      await img.decode();
      return img;
    }));
    if(token!==request)return;
    $('comparison').hidden=!b;
    $('maps').classList.toggle('double',!!b);
    $('maps').hidden=false;
    $('caption').textContent=format(a.valid)+' UTC · '+(i+1)+' of '+steps.length;
    $('hint').textContent=$('other').value==='revision'?
      'Both maps forecast the same time. The selected model run is first. Only hours shared by the two runs are shown.':descriptions[product];
    items.forEach((f,index)=>{
      const node=$(index?'second':'first');
      $('zoom'+(index+1)).href=locationOf(f);
      images[index].id=index?'map2':'map1';
      node.replaceChildren(images[index]);
      $(index?'secondary':'primary').textContent=modelTime(f);
    });
    paintPin();
    $('loading').textContent='';
    if(running){
      if(i===steps.length-1)stop();
      else timer=setTimeout(()=>draw(i+1),1200);
    }
  }catch{
    if(token===request){
      stop();$('maps').hidden=true;$('caption').textContent='';
      $('loading').textContent='Map unavailable. If the latest run has replaced this one, reload to see it.';
    }
  }finally{
    if(token===request)$('maps').removeAttribute('aria-busy');
  }
}
function set(other,valid){
  stop();
  const run=$('run').value;
  const revisions=pairs(frames,run,product,'revision');
  const comparisons=[['','One map'],...Object.entries(labels).filter(([id])=>id!==product)];
  if(revisions.length)comparisons.push(['revision','Same hour, other run']);
  $('revision').disabled=!revisions.length;
  $('other').replaceChildren(...comparisons.map(([id,label])=>new Option(label,id)));
  if(comparisons.some(([id])=>id===other))$('other').value=other;
  for(const b of $('layers').children)b.setAttribute('aria-pressed',b.value===product?'true':'false');
  steps=pairs(frames,...state());
  $('valid').replaceChildren(...steps.map(([f],i)=>new Option(format(f.valid),i)));
  $('time').max=String(steps.length-1);
  $('play').disabled=steps.length<2;
  draw(valid?nearest(steps,valid):0);
}
function manual(i){
  stop();
  draw(Math.min(steps.length-1,Math.max(0,i)));
}
async function init(){
  const result=await fetch('../uk/data/models.json',{credentials:'omit'});
  if(!result.ok)throw Error();
  const data=(await result.json()).MAP_IMAGES;
  const mask=data.frames.find(f=>/^map-\d{10}-land-00\.png$/.test(f.file));
  if(mask){
    $('mask').href=locationOf(mask);
    $('mask').hidden=false;
  }
  frames=data.frames.filter(f=>f.region==='Europe' && controls.includes(f.product) && /^map-\d{10}-(temperature|rain|cloud|pressure)-\d{2}\.png$/.test(f.file));
  const runs=issueTimes(frames);
  if(!runs.length)throw Error();
  $('coverage').textContent=runs.length+' saved model runs · Checked '+format(data.checked.slice(0,16))+' UTC. Maps are three hours apart, from the start of each run through the next 24 hours.';
  const now=new Date().toISOString().slice(0,16).replace('T',' ');
  let message=now>frames.map(f=>f.valid).sort().at(-1)?'These archived forecasts have ended. ':'';
  $('run').replaceChildren(...runs.map(t=>new Option(format(t),t)));
  if(query.has('issued')){
    if(runs.includes(query.get('issued')))$('run').value=query.get('issued');
    else message+='The linked model run has rolled out of the archive. Showing the newest saved forecast.';
  }
  if(controls.includes(query.get('layer')))product=query.get('layer');
  $('status').textContent=message;
  for(const [id,name] of Object.entries(labels)){
    const b=document.createElement('button');
    b.value=id;b.textContent=name;
    b.onclick=()=>{
      const other=$('other').value;
      const old=product;
      product=id;
      set(id===other?old:other,clock());
    };
    $('layers').append(b);
  }
  $('viewer').hidden=false;
  $('run').onchange=$('other').onchange=()=>set($('other').value,clock());
  $('pair').onclick=()=>{product='cloud';set('rain',clock());$('layers').scrollIntoView();};
  $('revision').onclick=()=>{set('revision',clock());$('layers').scrollIntoView();};
  $('valid').onchange=()=>manual(+$('valid').value);
  $('time').oninput=()=>manual(+$('time').value);
  $('prev').onclick=()=>manual(+$('time').value-1);
  $('next').onclick=()=>manual(+$('time').value+1);
  $('play').onclick=()=>{
    if(running)return stop();
    running=true;$('play').textContent='Pause';
    draw((+$('time').value+1)%steps.length);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  if(query.has('lat')&&query.has('lon'))mark(+query.get('lat'),+query.get('lon'));
  set(query.get('compare'),runs.includes(query.get('issued'))?query.get('valid'):now);
}
let pin=null, catalogue;
function paintPin(){
  for(const field of document.querySelectorAll('.field')){
    const dot=field.querySelector('i'),img=field.querySelector('img');
    dot.hidden=!pin;
    if(!pin||!img.naturalHeight)continue;
    const [x,y]=project(pin.lat,pin.lon);
    dot.style.left=(x*100)+'%';
    dot.style.top=(y*100*img.naturalWidth/img.naturalHeight)+'%';
  }
  if(!$('share').hasAttribute('href'))return;
  const url=new URL($('share').href);
  if(pin){url.searchParams.set('lat',pin.lat);url.searchParams.set('lon',pin.lon);}
  else{url.searchParams.delete('lat');url.searchParams.delete('lon');}
  $('share').href=url;
}
function mark(lat,lon,label=''){
  if(!project(lat,lon))return;
  pin={lat,lon};
  $('chosen').hidden=false;
  $('place-label').textContent=(label?label+' · ':'')+lat+'°, '+lon+'°';
  $('history').href='../climate/?'+new URLSearchParams({layer:'latest',lat,lon})+'#layers';
  $('where').open=false;
  paintPin();
}
$('clear').onclick=()=>{pin=null;$('chosen').hidden=true;paintPin();};
for(const field of document.querySelectorAll('.field')){
  field.onclick=e=>{
    const bounds=field.querySelector('img').getBoundingClientRect();
    if(bounds.width)mark(...pinpoint((e.clientX-bounds.left)/bounds.width,(e.clientY-bounds.top)/bounds.width));
  };
}
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
function search(){
  if(!catalogue)return;
  const terms=fold($('search').value).split(/\s+/).filter(Boolean);
  const hits=terms.length?catalogue.filter(r=>terms.every(t=>r.key.includes(t))):[];
  const rank=r=>terms.reduce((count,t)=>count+(r.words.includes(t)?1:0),0);
  hits.sort((a,b)=>rank(b)-rank(a));
  $('matches').textContent=terms.length?hits.length.toLocaleString('en')+' matches · Select to pin this location.':'Search '+catalogue.length.toLocaleString('en')+' cities and station locations by name, country or ID. Some stations are historical.';
  const box=$('places');
  box.replaceChildren();
  box.scrollTop=0;
  let offset=0;
  function more(){
    for(const {s,label} of hits.slice(offset,offset+36)){
      const b=document.createElement('button');
      b.textContent=label+' · '+s[0];
      b.onclick=()=>mark(s[2],s[3],label);
      box.append(b);
    }
    offset+=36;
    if(hits.length>offset){
      const next=document.createElement('button');
      next.textContent='Show more';
      next.onclick=()=>{next.remove();more();box.children[offset-36]?.focus();};
      box.append(next);
    }
  }
  more();
}
$('search').oninput=search;
$('where').ontoggle=async()=>{
  if(!$('where').open||catalogue)return;
  $('matches').textContent='Loading the saved station directory…';
  try{
    const result=await fetch('places.json',{credentials:'omit'});
    if(!result.ok)throw Error();
    const rows=await result.json();
    catalogue=rows.filter(s=>project(s[2],s[3])).map(s=>{
      const label=s[1]+' · '+s[4];
      const key=fold(label+' '+s[0]);
      return {s,label,key,words:key.split(/[^\p{L}\p{N}]+/u)};
    });
    search();
  }catch{$('matches').textContent='Station search unavailable. Select a point on the map instead.';}
};
init().catch(()=>{$('status').textContent='The forecast maps are unavailable. Try the UK weather station archive or check back after the next update.';});
