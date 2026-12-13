import {$,card,download,el,get,monthNames} from '../explore.mjs';
import {indexCities,findCities,presets} from '../cities/model.mjs';
import {coordinates,grid,readBand,years,extreme} from './model.mjs';

const params=new URLSearchParams(location.hash.slice(1));
const fmt=v=>v===null?'No estimate':(v>0?'+':'')+v.toFixed(2)+' °C';
const rgb=(v,max)=>{
  if(v===null)return '#455c6d';
  const factor=Math.sqrt(Math.abs(v)/max);
  return 'rgb('+(v<0?[34,125,219]:[214,52,27]).map(c=>Math.round(248+(c-248)*factor)).join(',')+')';
};
const cache=new Map();
let meta,places,pair,both,samples,sequence=0,maxYear,first,last,month,scale;
function configure(i){
  const field=$('q'+i), box=$('hits'+i);
  function search(){
    const q=field.value.trim();
    box.replaceChildren();
    if(q.length<2)return;
    const point=coordinates(q),matches=point?[point]:findCities(places,q);
    if(!matches.length)box.append(el('p','Try a nearby city or two decimal coordinates.'));
    let next=0;
    function page(){
      for(const place of matches.slice(next,next+12)){
        const b=el('button',place.place);
        b.onclick=()=>{const p=pair.slice();p[i]=place;choose(p);field.focus();};
        box.append(b);
      }
      next+=12;
      if(matches.length>next){
        const b=el('button','Show more');
        b.onclick=()=>{b.remove();const start=next;page();box.children[start].focus();};
        box.append(b);
      }
    }
    page();
  }
  field.oninput=search;
  field.onkeydown=e=>{
    if(e.key==='Enter')box.querySelector('button')?.click();
    if(e.key==='Escape'){field.value='';box.replaceChildren();}
  };
}

async function load(loc){
  const {row}=grid(loc);
  if(!cache.has(row)){
    if(cache.size>=6)cache.delete(cache.keys().next().value);
    cache.set(row,get('bands/'+row+'.bin?v='+meta.sha256.slice(0,12),'arrayBuffer')
      .catch(err=>{cache.delete(row);throw err;}));
  }
  return readBand(await cache.get(row),loc,meta.months);
}

async function choose(destinations){
  const ticket=++sequence;
  pair=destinations; samples=null;
  $('status').textContent='Loading regional records…';$('plot').hidden=true;
  pair.forEach((p,i)=>{
    $('q'+i).value='';$('hits'+i).replaceChildren();
    $('name'+i).textContent=p.place+' · Grid '+grid(p).centre;
  });
  try{
    const values=await Promise.all(pair.map(load));
    if(ticket!==sequence)return;
    both=values;
    $('status').textContent=grid(pair[0]).centre===grid(pair[1]).centre?'These places share a cell, so their records are the same.':'';
    $('plot').hidden=false;
    refresh();
  }catch(err){
    if(ticket===sequence)$('status').textContent='Unable to read the saved temperature history. Try a different pair or reload the page.';
  }
}

function refresh(){
  if($('plot').hidden)return;
  month=+$('month').value;first=+$('from').value;last=+$('to').value;
  samples=both.map(list=>years(list,first,last,month));
  scale=Math.max(1,Math.ceil(Math.max(...samples.flat().map(Math.abs))));
  $('year').min=first;$('year').max=last;
  const legend=$('legend');legend.replaceChildren();
  for(const n of [-scale,0,scale,null]){
    const label=el('span',n===null?'Missing':fmt(n));
    label.style.setProperty('--key',rgb(n,scale));legend.append(label);
  }
  const firstValid=samples[0].some(Number.isFinite);
  $('warm').disabled=$('cold').disabled=!firstValid;
  const shared=samples[0].filter((v,i)=>v!==null&&samples[1][i]!==null).length;
  $('range').textContent=shared+' of '+(last-first+1)+' years have estimates for both regions. Each stripe is one year. Select a stripe or move the slider.';
  show();
}

function show(){
  if(!samples)return;
  const year=+$('year').value,i=year-first;
  $('yearValue').textContent=(month?monthNames[month-1]+' ':'')+year;
  $('year').setAttribute('aria-valuetext',$('yearValue').textContent);
  $('cards').replaceChildren(...samples.map((values,n)=>{
    const high=extreme(values),low=extreme(values,-1);
    const note=high<0?'No data in range':'Warmest '+(first+high)+' ('+fmt(values[high])+') · Coolest '+(first+low)+' ('+fmt(values[low])+')';
    return card(pair[n].name,fmt(values[i]),note);
  }));
  const [a,b]=samples.map(s=>s[i]);
  $('story').textContent=[a,b].includes(null)?'Choose another year for a comparison with both estimates.':
    Math.abs(a-b)<.005?'The regions had the same departure from their usual temperatures to the nearest hundredth of a degree.':
    'The departure from average in '+pair[a>b?0:1].name+' was '+Math.abs(a-b).toFixed(2)+' °C higher than in '+pair[a>b?1:0].name+'. This compares changes relative to each place’s own baseline.';
  const p=new URLSearchParams({a:pair[0].id,b:pair[1].id,first,last,month,year});
  $('link').href='#'+p;
  history.replaceState(null,'','#'+p);
  draw();
}

function draw(){
  if(!samples)return;
  const box=$('strips'),width=box.clientWidth;
  if(width<100)return;
  box.replaceChildren();
  samples.forEach((values,i)=>{
    const c=document.createElement('canvas'),step=width/values.length;
    c.className='histogram';c.width=width*2;c.height=156;
    c.setAttribute('aria-label','Annual departures for '+pair[i].name+'. Use year slider for values.');c.setAttribute('role','img');
    const ctx=c.getContext('2d');ctx.scale(2,2);
    values.forEach((v,n)=>{
      ctx.fillStyle=rgb(v,scale);ctx.fillRect(Math.round(n*step),3,Math.round((n+1)*step)-Math.round(n*step),49);
    });
    ctx.fillStyle='#c1d4dd';ctx.font='13px system-ui';
    const labels=Math.min(values.length,Math.max(2,Math.floor(width/95)));
    for(let n=0;n<labels;n++){
      const k=Math.round((values.length-1)*n/Math.max(1,labels-1));
      ctx.textAlign=n===0?'left':n===labels-1?'right':'center';
      ctx.fillText(first+k,n===0?0:n===labels-1?width:step*(k+.5),69);
    }
    ctx.strokeStyle='#0f2232';ctx.lineWidth=3;
    const x=(+$('year').value-first)*step;
    ctx.strokeRect(x,2,step,51);ctx.strokeStyle='white';ctx.lineWidth=1;ctx.strokeRect(x,2,step,51);
    c.onclick=e=>{const r=c.getBoundingClientRect();$('year').value=first+Math.floor((e.clientX-r.left)*values.length/r.width);show();};
    box.append(el('strong',pair[i].name),c);
  });
}
function save(){
  const rows=[['Place','Latitude','Longitude','Grid centre','Year','Month','Departure C','Base','Source','Retrieved']];
  both.forEach((series,n)=>series.forEach((v,i)=>{
    const y=1880+Math.floor(i/12);
    if(y>=first&&y<=last)rows.push([pair[n].place,pair[n].lat,pair[n].lon,grid(pair[n]).centre,y,i%12+1,v,'1951–1980','NASA GISTEMP v4',meta.accessed]);
  }));
  download('regional-temperature-history.csv',rows);
}
async function start(){
  const [index,rows]=await Promise.all([get('index.json'),get('../cities/places.json')]);
  meta=index;places=indexCities(rows);
  maxYear=+meta.through.slice(0,4);
  $('source').textContent='Monthly estimates from January 1880 through '+meta.through+' · Retrieved '+meta.accessed+'.';
  const find=id=>places.find(p=>p.id===+id);
  const getPlace=(id,n)=>coordinates(params.get(id)||'')||find(params.get(id))||find(presets[n]);
  [0,1].forEach(configure);
  $('pair').onclick=()=>choose(presets.slice(0,2).map(find));
  $('arctic').onclick=()=>choose([6077243,1850147].map(find));
  $('swap').onclick=()=>choose(pair.slice().reverse());
  $('random').onclick=()=>choose([pair[0],places[Math.floor(Math.random()*places.length)]]);
  monthNames.forEach((m,i)=>$('month').add(new Option(m,i+1)));
  for(let y=1880;y<=maxYear;y++)for(const k of ['from','to'])$(k).add(new Option(y,y));
  const init=(id,name,def)=>{$(id).value=params.get(name)||def;if(!$(id).value)$(id).value=def;};
  init('month','month',0);init('from','first',1880);init('to','last',maxYear);
  if(+$('to').value<+$('from').value)$('to').value=maxYear;
  $('year').min=1880;$('year').max=maxYear;
  $('year').value=params.get('year')||maxYear-(meta.months%12&&+$('month').value===0?1:0);
  $('year').oninput=show;
  $('from').onchange=()=>{if(+$('from').value>+$('to').value)$('to').value=$('from').value;refresh();};
  $('to').onchange=()=>{if(+$('to').value<+$('from').value)$('from').value=$('to').value;refresh();};
  $('all').onclick=()=>{$('from').value=1880;$('to').value=maxYear;refresh();};
  $('month').onchange=refresh;
  $('warm').onclick=()=>{$('year').value=first+extreme(samples[0]);show();};
  $('cold').onclick=()=>{$('year').value=first+extreme(samples[0],-1);show();};
  $('save').onclick=save;
  window.addEventListener('resize',draw);
  $('tool').hidden=false;choose([getPlace('a',0),getPlace('b',1)]);
}
start().catch(()=>{$('status').textContent='Could not open the historical grid. Reload this page or use the NASA data below.';});
