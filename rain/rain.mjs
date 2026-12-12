import {town,label,search,stats,valid,closestIndex,mapPoint,band} from './model.mjs';
const $=id=>document.getElementById(id);
function element(type,text,props={}){
  const el=document.createElement(type);
  if(text!==undefined)el.textContent=text;
  return Object.assign(el,props);
}
function svg(type,attrs,text){
  const el=document.createElementNS('http://www.w3.org/2000/svg',type);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(text!==undefined)el.textContent=text;
  return el;
}
const format=(date,year=false)=>new Date(date).toLocaleString('en-GB',{
  day:'numeric',month:'short',year:year?'numeric':undefined,hour:'2-digit',minute:'2-digit',timeZone:'UTC'
});
const number=v=>Number.isFinite(v)?v.toFixed(2):'—';
const rate=v=>Number.isFinite(v)?number(v)+' mm/h':'No estimate';
const param=new URLSearchParams(location.search);
const slots=['A','B'];
const palette=['--dry','--drizzle','--rain','--heavy','--storm'];
const when=i=>format(valid(doc.run,doc.hours[i]));
let doc,towns,pair,index,timer;
const dots=new Map();

function pick(town,k){
  if(pair[1-k]===town)pair[1-k]=pair[k];
  pair[k]=town;
  compare();
}
function input(k){
  const form=element('form'),id='town'+k;
  const field=element('input',undefined,{type:'search',id,placeholder:'Town or lat, lon',autocomplete:'off',maxLength:100});
  const options=element('ul',undefined,{hidden:true,id:'options'+k});
  field.setAttribute('role','combobox');
  field.setAttribute('aria-autocomplete','list');
  field.setAttribute('aria-controls',options.id);
  field.setAttribute('aria-expanded','false');
  field.setAttribute('aria-describedby','choices');
  options.setAttribute('role','listbox');
  let choices=[],pos=-1;
  function suggest(){
    pos=-1;
    field.removeAttribute('aria-activedescendant');
    choices=search(towns,field.value).slice(0,12);
    options.replaceChildren();
    field.setAttribute('aria-expanded','true');
    options.hidden=false;
    if(!choices.length)options.append(element('li','No match. Try another name or coordinates within 100 km of a listed place.'));
    choices.forEach(({place,km},i)=>{
      const item=element('li',label(place)+' · '+(km===undefined?
        place.lat.toFixed(2)+', '+place.lon.toFixed(2):km.toFixed(1)+' km away'),{id:id+'-'+i});
      item.setAttribute('role','option');
      item.onmousedown=e=>e.preventDefault();
      item.onclick=()=>select(i);
      options.append(item);
    });
  }
  function close(){
    options.hidden=true;
    field.value=pair[k].name;
    field.setAttribute('aria-expanded','false');
    field.removeAttribute('aria-activedescendant');
  }
  function select(i){
    if(!choices[i])return;
    pick(choices[i].place,k);
    close();
  }
  field.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();close();return;}
    if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();
    if(options.hidden)suggest();
    if(!choices.length)return;
    pos=e.key==='ArrowDown'?Math.min(pos+1,choices.length-1):pos<0?choices.length-1:Math.max(pos-1,0);
    for(const [i,el] of [...options.children].entries())el.setAttribute('aria-selected',i===pos);
    options.children[pos].scrollIntoView({block:'nearest'});
    field.setAttribute('aria-activedescendant',options.children[pos].id);
  };
  field.onfocus=()=>field.select();
  field.oninput=suggest;
  field.onblur=close;
  form.onsubmit=e=>{e.preventDefault();if(options.hidden)suggest();select(Math.max(0,pos));};
  form.append(element('label','Place '+slots[k],{htmlFor:id}),field,options);
  $('searches').append(form);
}

function buildMap(coast){
  const path=coast.map(poly=>'M'+poly.map(([lon,lat])=>mapPoint({lat,lon}).join(',')).join('L')+'Z').join(' ');
  $('map').append(svg('path',{d:path,fill:'#294960',stroke:'#6688a3'}));
  for(const place of towns){
    const [cx,cy]=mapPoint(place);
    const point=svg('circle',{cx,cy,r:3});
    point.onmouseenter=()=>{$('tip').textContent=place.name+' · '+rate(place.rates[index]);};
    point.onclick=()=>mapPick(place);
    dots.set(place,point);
    $('map').append(point);
  }
}
function mapPick(place){
  const k=+$('pick').value;
  pick(place,k);
  $('pick').value=1-k;
  $('tip').textContent=slots[k]+' · '+place.name+' · '+rate(place.rates[index]);
}
function renderMap(){
  $('mapTitle').textContent=when(index)+' UTC';
  let highest;
  for(const [place,point] of dots){
    const v=place.rates[index],level=band(v);
    if(level>=0&&(!highest||v>highest.rates[index]))highest=place;
    point.setAttribute('fill',level<0?'none':'var('+palette[level]+')');
    point.setAttribute('r',level<=0?2.3:3.6);
  }
  for(const old of $('map').querySelectorAll('g'))old.remove();
  pair.forEach((p,k)=>{
    const [cx,cy]=mapPoint(p),marker=svg('g',{'pointer-events':'none'});
    marker.append(svg('circle',{cx,cy,r:8,fill:'none',style:'stroke:var(--'+slots[k].toLowerCase()+');stroke-width:3'}),
                  svg('text',{x:cx+(k?12:-12),y:cy-6,'text-anchor':k?'start':'end'},slots[k]));
    $('map').append(dots.get(p),marker);
  });
  $('highest').disabled=!highest;
  $('highest').onclick=()=>mapPick(highest);
  $('tip').textContent=highest?'Highest · '+highest.name+' · '+rate(highest.rates[index]):'No estimates for this time.';
}

function buildChart(){
  const chart=$('chart'),max=Math.max(...pair.flatMap(p=>p.rates).filter(Number.isFinite),.01);
  const top=max<=.1?.1:max<=.5?.5:max<=1?1:Math.ceil(max);
  chart.replaceChildren();
  for(const fraction of [0,.5,1]){
    const tick=element('div',undefined,{className:'axis'});
    tick.style.bottom=fraction*100+'%';
    tick.append(element('span',String(fraction*top)));
    chart.append(tick);
  }
  const cols=element('tr');
  cols.append(...['UTC',...pair.map(p=>p.name+' · mm/h')].map(name=>element('th',name,{scope:'col'})));
  $('columns').replaceChildren(cols);
  $('series').replaceChildren();
  doc.hours.forEach((h,i)=>{
    const desc=when(i)+' UTC · '+pair.map(p=>p.name+' '+rate(p.rates[i])).join(' · ');
    const button=element('button',undefined,{type:'button',title:desc});
    button.setAttribute('aria-label',desc);
    button.onclick=()=>change(i);
    button.onkeydown=e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();change(index+(e.key==='ArrowRight'?1:-1));
        chart.querySelector('[aria-pressed=true]').focus();
      }
    };
    const row=element('tr'),cell=element('td');
    cell.append(element('button',when(i),{className:'secondary',onclick:()=>change(i)}));
    row.append(cell);
    for(const place of pair){
      const value=place.rates[i],bar=element('i');
      if(value===null)bar.className='gap';
      else bar.style.height=100*value/top+'%';
      button.append(bar);
      row.append(element('td',number(value)));
    }
    if(h%12===0)button.append(element('time',h%24?'12:00':when(i).split(',')[0],{dateTime:valid(doc.run,h)}));
    chart.append(button);
    $('series').append(row);
  });
}
function compare(){
  stop();
  $('places').replaceChildren();
  $('rates').replaceChildren();
  pair.forEach((p,k)=>{
    $('town'+k).value=p.name;
    const card=element('div'),point=element('p'),{peak,wet,count}=stats(p.rates);
    card.append(element('b',slots[k]+' · '+p.name),element('strong',undefined,{id:'value'+k}),
                element('p',wet+' of '+count+' times above zero'));
    if(peak?.rate>0){
      const jump=element('button','Peak '+number(peak.rate)+' · '+when(peak.i),{onclick:()=>change(peak.i)});
      card.append(jump);
    }
    $('rates').append(card);
    point.append(slots[k]+' · ',p.id?element('a',label(p),{href:'https://www.geonames.org/'+p.id+'/'}):label(p),
                 ' · '+p.lat+', '+p.lon);
    $('places').append(point);
  });
  buildChart();
  draw();
}
function draw(){
  $('prev').disabled=index===0;
  $('next').disabled=index===doc.hours.length-1;
  $('time').value=$('hour').value=String(index);
  $('time').setAttribute('aria-valuetext',when(index)+' UTC');
  const values=pair.map(p=>p.rates[index]);
  values.forEach((v,k)=>{
    const el=$('value'+k);
    el.textContent=number(v);
    if(v!==null)el.append(element('span',' mm/h'));
  });
  const gap=values[0]-values[1];
  $('difference').textContent=values.includes(null)?'No matching pair for this hour.':
    gap===0?'The rounded rates match at this time.':
    pair[gap>0?0:1].name+' has the higher rate by '+rate(Math.abs(gap))+'.';
  $('caption').textContent='mm/h · '+when(index)+' UTC';
  $('chart').querySelectorAll('button').forEach((b,i)=>{
    b.setAttribute('aria-pressed',i===index);
    b.tabIndex=i===index?0:-1;
    const row=$('series').children[i];
    if(i===index)row.setAttribute('aria-current','time');
    else row.removeAttribute('aria-current');
  });
  renderMap();
  const query=new URLSearchParams({a:pair[0].key,b:pair[1].key,run:doc.run.slice(0,10),lead:doc.hours[index]});
  $('share').href='?'+query;
  history.replaceState(null,'','?'+query+location.hash);
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='Play';}
function change(i){stop();index=Math.max(0,Math.min(i,doc.hours.length-1));draw();}
function events(){
  slots.forEach((_,k)=>input(k));
  for(const names of [['Glasgow','Edinburgh'],['Dublin','Belfast'],['London','Cardiff']]){
    const picks=names.map(name=>towns.find(t=>t.name===name));
    if(picks.every(Boolean))$('examples').append(element('button',names.join(' & '),{
      className:'secondary',onclick:()=>{pair=[...picks];compare();}
    }));
  }
  $('time').max=doc.hours.length-1;
  doc.hours.forEach((h,i)=>$('hour').append(new Option(when(i)+' UTC · +'+h+' h',i)));
  for(const name of ['time','hour'])$(name).oninput=()=>change(+$(name).value);
  $('prev').onclick=()=>change(index-1);
  $('next').onclick=()=>change(index+1);
  $('play').onclick=()=>{
    if(timer)return stop();
    $('play').textContent='Pause';
    const play=()=>{index=(index+1)%doc.hours.length;draw();if(index===doc.hours.length-1)stop();};
    timer=setInterval(play,1100);play();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  $('numbers').onclick=()=>{$('rows').open=true;};
}
async function get(file){
  const r=await fetch('../uk/'+file+'.json',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Weather data unavailable');
  return r.json();
}
async function init(){
  const [data,coast]=await Promise.all([get('data/rain'),get('coast')]);
  doc=data;towns=data.places.map(town);
  pair=['Glasgow','Edinburgh'].map((name,k)=>towns.find(t=>t.key===param.get(k?'b':'a'))||towns.find(t=>t.name===name)||towns[k]);
  if(pair[0]===pair[1])pair[1]=towns.find(t=>t!==pair[0]);
  index=param.has('lead')?doc.hours.indexOf(Number(param.get('lead'))):-1;
  if(index<0)index=closestIndex(doc.run,doc.hours,Date.now());
  const messages=[];
  if(param.has('run')&&param.get('run')!==doc.run.slice(0,10))messages.push('The linked run has been replaced. Showing the latest saved forecast.');
  if(Date.now()>Date.parse(valid(doc.run,doc.hours.at(-1))))messages.push('These forecast times have all passed.');
  $('status').textContent=messages.join(' ');
  $('edition').textContent='Model start '+format(doc.run,true)+' UTC · '+doc.hours.length+' forecasts through +'+doc.hours.at(-1)+' h';
  $('choices').textContent='Search '+towns.length.toLocaleString('en-GB')+' places by name or coordinates, such as 53.33, -6.25. Searches stay in this tab.';
  $('details').textContent='Model start '+format(doc.run,true)+' UTC · Checked '+format(doc.checked,true)+' UTC · Three-hour samples';
  buildMap(coast);events();compare();
  $('forecast').hidden=false;
  if(location.hash==='#rows'){$('rows').open=true;$('rows').scrollIntoView();}
}
init().catch(()=>{$('status').textContent='Unable to open the saved forecast. Try the Europe maps or UK weather tabs.';});
