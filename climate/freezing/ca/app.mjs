import {indexLocations,names,search,series,periods,nearest,provinces} from './model.mjs';

const $ = id => document.getElementById(id);
const sides = ['a','b'];
const places=new Map(), selected={}, values={}, cache=new Map();
const fmt=n=>n.toLocaleString('en-CA');
const days=n=>n===null ? '—' : n+(n===1?' day':' days');
const periodName=()=>periods[period]?.name ?? names[period-1];
const periodLabel=y=>period==='winter'?'Winter '+(y-1)+'–'+y:periodName()+' '+y;
const url=p=>'./data/'+p.id.slice(-2)+'.json';
const info=p=>p.available ? p.available+' complete months' : p.checked ? 'No complete months yet' : 'Queued';
const title=p=>selected.a.label===selected.b.label?p.label+' · '+p.id:p.label;
const coord=p=>p.lat.toFixed(4)+'° N, '+Math.abs(p.lon).toFixed(4)+'° W';
const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
const link=(label,href)=>{const e=node('a',label);e.href=href;return e;};
let locations, period, year, data, current=0;
function save() {
  const params=new URLSearchParams({a:selected.a.id,b:selected.b.id});
  if (periods[period]) params.set('period',period);
  else params.set('month',String(period).padStart(2,'0'));
  if ($('range').value!=='all') params.set('years',$('range').value);
  if (year) params.set('year',year);
  history.replaceState(null,'','#'+params);
  $('share').textContent='Copy link';
}
async function read(path) {
  const response=await fetch(path,{cache:'no-cache'});
  if (!response.ok) throw new Error('Unavailable');
  return response.json();
}
async function counts(place) {
  if (!place.available) return null;
  const path=url(place);
  if (!cache.has(path)) cache.set(path,read(path));
  try {
    const file=await cache.get(path);
    const row=file.rows[place.id];
    if (!file.attribution || !Array.isArray(row) || row.length!==683) throw new Error('Check file');
    return row;
  } catch (error) {
    cache.delete(path);
    throw error;
  }
}

function selectPlace(side,place) {
  const other=side==='a'?'b':'a';
  if (selected[other]===place) selected[other]=selected[side];
  selected[side]=place;
  year=null;
  refresh();
}

function browse() {
  const region=$('region'), panel=$('browse'), pageSize=9;
  const collator=new Intl.Collator('en-CA');
  const ready=locations.filter(p=>p.available).sort((a,b)=>collator.compare(a.label,b.label));
  const groups=new Map([['',ready]]);
  region.add(new Option('All of Canada ('+fmt(ready.length)+')',''));
  for(const [abbr,name] of Object.entries(provinces).sort((a,b)=>collator.compare(a[1],b[1]))) {
    const places=ready.filter(p=>p.prov===abbr);
    groups.set(abbr,places);
    region.add(new Option(name+' ('+fmt(places.length)+')',abbr));
  }
  let from=0;
  function render() {
    const group=groups.get(region.value);
    const page=group.slice(from,from+pageSize);
    $('progress').textContent=page.length?
      'Showing '+fmt(from+1)+'–'+fmt(from+page.length)+' of '+fmt(group.length)+' places with counts.':
      'No counts for this region yet.';
    $('ready-places').replaceChildren(...page.map(place=>{
      const button=node('button',place.label);
      button.append(node('small',info(place)+' · '+place.id));
      button.onclick=()=>{
        panel.open=false;
        panel.querySelector('summary').focus();
        selectPlace($('target').value,place);
      };
      return button;
    }));
    $('prev').disabled=from===0;
    $('next').disabled=from+pageSize>=group.length;
    $('prev').parentElement.hidden=group.length<=pageSize;
  }
  region.onchange=()=>{from=0;render();};
  $('next').onclick=()=>{from+=pageSize;render();};
  $('prev').onclick=()=>{from-=pageSize;render();};
  render();
  panel.hidden=false;
}

function picker(side) {
  const input=$(side), list=$('list-'+side);
  let results=[],active=-1;
  function focus(i) {
    active=i;
    Array.from(list.children).forEach((item,k)=>item.setAttribute('aria-selected',String(k===i)));
    if (i>=0) {
      input.setAttribute('aria-activedescendant',list.children[i].id);
      list.children[i].scrollIntoView({block:'nearest'});
    } else input.removeAttribute('aria-activedescendant');
  }
  function hide() {
    list.hidden=true;
    input.setAttribute('aria-expanded','false');
    input.value=selected[side].label;
    focus(-1);
  }
  function choose(place) {
    hide();
    selectPlace(side,place);
  }
  function open(text) {
    results=search(locations,text);
    list.replaceChildren(...results.map((p,i)=>{
      const item=node('li',p.label);
      item.setAttribute('role','option');
      item.id='choice-'+side+'-'+i;
      item.append(node('small',info(p)+' · '+p.id+' · '+coord(p)));
      item.onmousedown=e=>e.preventDefault();
      item.onclick=()=>choose(p);
      return item;
    }));
    if (!results.length) list.append(node('li','No matches. Try a shorter name or a province code.'));
    list.hidden=false;
    input.setAttribute('aria-expanded','true');
    focus(-1);
    list.scrollTop=0;
  }
  input.onfocus=()=>{input.select();open('');};
  input.onclick=()=>{if (list.hidden){input.select();open('');}};
  input.oninput=()=>open(input.value);
  input.onblur=hide;
  input.onkeydown=e=>{
    if (e.key==='Escape') {e.preventDefault();hide();return;}
    if (e.key==='Enter' && !list.hidden && results.length) {
      e.preventDefault();
      choose(results[Math.max(0,active)]);
    }
    if (['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      if (list.hidden) open('');
      if (results.length) focus(Math.max(0,Math.min(results.length-1,active+(e.key==='ArrowDown'?1:-1))));
    }
  };
  input.disabled=false;
}

function position(width) {
  const span=width-52, start=data.rows[0].year;
  return {x:y=>34+span*(y-start)/(data.rows.length-1),yearAt:px=>start+Math.round((px-34)/span*(data.rows.length-1))};
}
function plot() {
  const box=$('plot'), width=box.clientWidth;
  if (!width || !data) return;
  const {x}=position(width);
  const top=Math.max(1,...data.rows.map(r=>Math.max(r.x??0,r.y??0)));
  const step=[1,2,5,10,15,20,25,30,40,50,75,100].find(t=>t*4>=top);
  const y=n=>195-n*177/(4*step);
  const parts=[];
  for (const n of [0,step,2*step,3*step,4*step]) {
    parts.push(`<path d="M30 ${y(n)}H${width-14}" stroke="#d7e0e1"/><text x="26" y="${y(n)+4}" text-anchor="end">${n}</text>`);
  }
  const start=data.rows[0].year;
  const end=data.rows.at(-1).year;
  const stride=data.rows.length<=10?(width<590?3:1):(width<590?20:10);
  for (let i=start;i<end-stride/2;i+=stride) {
    parts.push(`<text x="${x(i)}" y="218" text-anchor="middle">${i}</text>`);
  }
  parts.push(`<text x="${x(end)}" y="218" text-anchor="middle">${end}</text>`);
  parts.push(`<path d="M${x(year)} 10V202" stroke="#344a59" stroke-width="2" stroke-dasharray="4 3"/>`);
  for (const [key,colour] of [['x','#007670'],['y','#ae3c39']]) {
    let line='',connected=false,marks='';
    for (const r of data.rows) {
      if (r[key]===null) {connected=false;continue;}
      const cx=x(r.year),cy=y(r[key]);
      line+=(connected?'L':'M')+cx+' '+cy;
      connected=true;
      const size=r.year===year?5:width>600?2.7:1.65;
      const shape=key==='x'?`circle cx="${cx}" cy="${cy}" r="${size+0.8}"`:
        `rect x="${cx-size}" y="${cy-size}" width="${size*2}" height="${size*2}"`;
      marks+=`<${shape} fill="${colour}" stroke="white" stroke-width="${r.year===year?1.5:.6}"/>`;
    }
    if (line) parts.push(`<path d="${line}" fill="none" stroke="${colour}" stroke-width="${width>600?2:1.4}"/>`,marks);
  }
  box.innerHTML=`<svg viewBox="0 0 ${width} 226">${parts.join('')}</svg>`;
}
function setYear(choice) {
  const row=data.rows.find(r=>r.year===choice) ?? data.paired.at(-1) ?? data.rows.findLast(r=>r.x!==null||r.y!==null) ?? data.rows.at(-1);
  year=row.year;
  $('year').value=year;
  $('year').setAttribute('aria-valuetext',periodLabel(year));
  const label=(title,number)=>{
    const cell=node('div',title);
    cell.append(node('strong',number));
    return cell;
  };
  const diff=Math.abs(row.x-row.y);
  $('values').replaceChildren(
    label(periodLabel(year),row.both?(diff?days(diff)+' apart':'Same count'):'No complete pair'),
    label(title(selected.a),days(row.x)),label(title(selected.b),days(row.y)));
  for (const tr of $('counts').rows) tr.classList.toggle('highlight',Number(tr.dataset.year)===year);
  plot();
  save();
}
function show() {
  data=series(values.a,values.b,period,$('range').value==='2016-2025');
  const group=periods[period];
  $('heading').textContent=group?(period==='annual'?'Annual totals':group.name+' totals'):periodName()+' days across the years';
  $('span').hidden=!group;
  $('span').textContent=group?group.span+'. Only complete '+(period==='annual'?'calendar years':'seasons')+' are shown.':'';
  for(const button of document.querySelectorAll('#periods button,#months button')) button.setAttribute('aria-pressed',String(button.value===String(period)));
  const n=data.paired.length;
  $('first').disabled=!n;
  $('summary').textContent=n ?
    'In '+n+' shared '+(n===1?'year':'years')+', '+title(selected.a)+' averaged '+data.x.toFixed(1)+' days '+(period==='annual'?'per year':'in '+(group?group.name.toLowerCase():periodName()))+' and '+title(selected.b)+' averaged '+data.y.toFixed(1)+'.' :
    'No shared complete counts. Try a different period or community.';
  for (const side of sides) {
    $('legend-'+side).textContent=title(selected[side]);
    $('col-'+side).textContent=title(selected[side]);
  }
  $('begin').textContent=$('year').min=data.rows[0].year;
  $('last').textContent=$('year').max=data.rows.at(-1).year;
  $('gap').disabled=$('latest').disabled=!n;
  $('show-table').textContent=group?'See totals by year':'See every '+periodName()+' in the table';
  $('counts').replaceChildren(...[...data.rows].reverse().map(r=>{
    const tr=node('tr'), th=node('th',r.year);
    th.scope='row';
    tr.dataset.year=r.year;
    tr.append(th,node('td',r.x??'—'),node('td',r.y??'—'));
    return tr;
  }));
  $('chart').hidden=false;
  setYear(year);
}
async function refresh() {
  const seq=++current;
  $('chart').hidden=true;
  $('share').disabled=false;
  $('status').textContent='Loading monthly counts…';
  $('sources').replaceChildren();
  for (const side of sides) {
    const p=selected[side];
    $(side).value=p.label;
    $('label-'+side).textContent=info(p)+' · '+p.id;
    const line=node('p');
    line.append(link(p.label+' · '+p.id,'https://geonames.nrcan.gc.ca/search-place-names/unique?id='+p.id),
       ' · '+coord(p)+' · '+p.available+' of '+p.checked+' checked months complete');
    if(p.available) line.append(' · ',link('Monthly counts (JSON)',url(p)));
    $('sources').append(line);
  }
  save();
  try {
    const [a,b]=await Promise.all(sides.map(s=>counts(selected[s])));
    if (seq!==current) return;
    const pending=sides.filter(s=>!selected[s].available);
    $('status').textContent=pending.length?
      pending.map(s=>title(selected[s])).join(' and ')+(pending.length===1?' has':' have')+' no complete months yet. New places are added in batches.':'';
    for (const side of pending) {
      const p=selected[side];
      const other=selected[side==='a'?'b':'a'];
      const best=nearest(locations,p,other.id);
      if (!best) continue;
      const distance=best.km<1 ? 'under 1' : 'about '+fmt(Math.round(best.km));
      const replace=node('button','Replace '+p.name+' with '+best.place.label+' ('+distance+' km away)');
      replace.onclick=()=>{selected[side]=best.place;year=null;refresh();};
      $('status').append(replace);
    }
    if (!a && !b) return;
    values.a=a;
    values.b=b;
    show();
  } catch {
    if (seq===current) $('status').textContent='The selected records could not load. Try another pair or reload the page.';
  }
}
function restore() {
  const p=new URLSearchParams(location.hash.slice(1));
  const lookup=k=>places.get(p.get(k)?.toUpperCase());
  selected.a=lookup('a') ?? places.get('CAPHL') ?? locations[0];
  selected.b=lookup('b') ?? places.get('JBRIK') ?? locations[1];
  if (selected.a===selected.b) selected.b=locations.find(l=>l!==selected.a && l.available);
  const month=+p.get('month');
  period=Object.hasOwn(periods,p.get('period'))?p.get('period'):
    (Number.isInteger(month)&&month>=1&&month<=12?month:3);
  $('range').value=p.get('years')==='2016-2025'?'2016-2025':'all';
  year=+p.get('year')||null;
  refresh();
}
async function boot() {
  const meta=await read('./index.json');
  locations=indexLocations(meta.locations);
  for (const p of locations) places.set(p.id,p);
  $('coverage').textContent=fmt(meta.ready)+' of '+fmt(meta.total)+' places have counts. '+fmt(meta.complete)+' checked over the full period, January 1970 to November 2026. Updated '+meta.updated+'. Search by name, province or place ID. Coverage varies by location.';
  for(const side of sides) picker(side);
  browse();
  $('range').onchange=()=>show();
  for(const [key,group] of Object.entries(periods)) {
    const button=node('button',group.name);
    button.value=key;
    button.onclick=()=>{period=key;show();};
    $('periods').append(button);
  }
  for(const [i,name] of names.entries()) {
    const button=node('button',name.slice(0,3));
    button.setAttribute('aria-label',name);
    button.value=i+1;
    button.onclick=()=>{period=i+1;show();};
    $('months').append(button);
  }
  for (const [a,b] of [['CAPHL','JBRIK'],['JAPSJ','JAGOL'],['OATRP','KAHFT'],['FEUZB','JBOBQ']]) {
    const left=places.get(a),right=places.get(b);
    if(!left?.available || !right?.available) continue;
    const earliest=a==='FEUZB';
    const button=node('button',left.name+' & '+right.name+(earliest?' · March 1970':''));
    button.onclick=()=>{
      selected.a=left;selected.b=right;year=earliest?1970:null;
      if (earliest) {period=3;$('range').value='all';}
      refresh();
    };
    $('examples').append(button);
  }
  $('first').onclick=()=>setYear(data.paired[0].year);
  $('gap').onclick=()=>setYear(data.biggest.year);
  $('latest').onclick=()=>setYear(data.paired.at(-1).year);
  $('year').oninput=e=>setYear(+e.target.value);
  $('plot').onclick=e=>{
    const box=$('plot').getBoundingClientRect();
    const y=position(box.width).yearAt(e.clientX-box.left);
    setYear(Math.max(data.rows[0].year,Math.min(data.rows.at(-1).year,y)));
  };
  $('share').onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);$('share').textContent='Copied';}
    catch{$('share').textContent='Copy the address bar';}
  };
  new ResizeObserver(plot).observe($('plot'));
  window.addEventListener('hashchange',restore);
  restore();
}
$('status').textContent='Opening the community directory…';
boot().catch(()=>{$('status').textContent='The directory is unavailable. Please reload the page.';});
