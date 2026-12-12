import {presets,indexCities,findCities,cell,readSeries,compareSeries} from './model.mjs';

const $=id=>document.getElementById(id);
const text=(id,s)=>$(id).textContent=s;
const make=(tag,label)=>{const el=document.createElement(tag);el.textContent=label;return el;};
const url=new URLSearchParams(location.search);
const shortDate=m=>new Date(m+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'numeric',timeZone:'UTC'});
const temp=v=>v.toFixed(1)+' °C';
const bands=new Map();
let directory,byId,months,version,seq=0,view,chosen=0;
async function get(path,as='json'){
 const response=await fetch(path,{credentials:'omit',signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Saved file unavailable');
 return response[as]();
}
async function load(city){
 const {start}=cell(city);
 if(!bands.has(start)){
   if(bands.size>=6)bands.delete(bands.keys().next().value);
   bands.set(start,get('bands/'+start+'.bin?v='+encodeURIComponent(version),'arrayBuffer')
      .catch(e=>{bands.delete(start);throw e;}));
 }
 return readSeries(await bands.get(start),city,months.length);
}
function input(side,index){
 const field=$('q'+side),results=$('r'+side);
 let timer;
 function search(){
   const q=field.value.trim();results.replaceChildren();
   if(q.length<2)return;
   const matches=findCities(directory,q);
   if(!matches.length){results.append(make('p','No match. Try a nearby city or use the world map below.'));return;}
   let next=0;
   function more(){
     for(const city of matches.slice(next,next+20)){
       const button=make('button',city.place);
       button.onclick=()=>{
         const pair=view.cities.slice();pair[index]=city;
         show(pair);field.focus();
       };
       results.append(button);
     }
     next+=20;
     if(matches.length>next){
       const button=make('button','Show more matches');
       button.onclick=()=>{button.remove();const at=next;more();results.children[at]?.focus();};
       results.append(button);
     }
   }
   more();
 }
 field.oninput=()=>{clearTimeout(timer);timer=setTimeout(search,110);};
 field.onkeydown=e=>{
   if(e.key==='Enter'){clearTimeout(timer);search();results.querySelector('button')?.click();}
   if(e.key==='Escape'){field.value='';results.replaceChildren();}
 };
 field.disabled=false;
}
function graph(){
 if($('output').hidden)return;
 const {series}=view,svg=$('plot');
 const w=svg.clientWidth,h=svg.clientHeight,left=37,right=w-24;
 const all=series.flat(),lo=Math.floor(Math.min(...all)/5)*5,hi=Math.max(lo+5,Math.ceil(Math.max(...all)/5)*5);
 const x=i=>left+(right-left)*i/Math.max(1,months.length-1);
 const y=v=>14+(h-48)*(hi-v)/(hi-lo);
 const node=(tag,attr,value)=>{
   const s=document.createElementNS('http://www.w3.org/2000/svg',tag);
   for(const [k,v] of Object.entries(attr))s.setAttribute(k,v);
   if(value!==undefined)s.textContent=value;svg.append(s);return s;
 };
 svg.replaceChildren();svg.setAttribute('viewBox','0 0 '+w+' '+h);
 const type={fill:'#dae6f1','font-size':12};
 for(let t=lo;t<=hi;t+=Math.ceil((hi-lo)/30)*5){
   node('line',{x1:left,x2:right,y1:y(t),y2:y(t),stroke:t===0?'#c1d7ea':'#45647d'});
   node('text',{...type,x:left-5,y:y(t)+4,'text-anchor':'end'},t+'°');
 }
 const count=Math.max(2,Math.min(months.length,Math.floor((right-left)/95)+1));
 for(let n=0;n<count;n++){
   const i=Math.round((months.length-1)*n/(count-1));
   node('text',{...type,x:x(i),y:h-8,'text-anchor':'middle'},shortDate(months[i]).replace(' 20',' ’'));
 }
 node('line',{x1:x(chosen),x2:x(chosen),y1:10,y2:h-30,stroke:'#fff','stroke-dasharray':'3 3'});
 series.forEach((line,i)=>{
   const colour=i?'#ffc25e':'#88ddff';
   node('polyline',{points:line.map((v,j)=>x(j)+','+y(v)).join(' '),stroke:colour,'stroke-width':2.6,fill:'none','stroke-dasharray':i?'7 4':'none'});
   line.forEach((v,j)=>node('circle',{cx:x(j),cy:y(v),r:j===chosen?5:2,fill:colour,stroke:j===chosen?'#fff':'none'}));
 });
 svg.onclick=e=>{
   const i=Math.round((e.clientX-svg.getBoundingClientRect().left-left)*(months.length-1)/(right-left));
   inspect(Math.max(0,Math.min(months.length-1,i)));
 };
}
function inspect(i){
 chosen=i;
 const {cities:[a,b],series:[x,y],delta}=view;
 const [first,second]=delta[i]>0?[a,b]:[b,a],m=months[i];
 $('month').value=i;$('month').setAttribute('aria-valuetext',shortDate(m));
 text('reading',shortDate(m)+' · '+a.name+' '+temp(x[i])+' · '+b.name+' '+temp(y[i])+' · '+
   (delta[i]?first.name+' was '+temp(Math.abs(delta[i]))+' warmer than '+second.name+'.':'The temperatures matched.'));
 $('rows').querySelector('.current')?.classList.remove('current');
 $('rows').children[i].classList.add('current');
 const pair=new URLSearchParams({a:a.id,b:b.id,month:m});
 $('share').href='?'+pair;history.replaceState(null,'','?'+pair);
 $('daily').href='../?'+new URLSearchParams({a:'city-'+a.id,b:'city-'+b.id,ma:m,mb:m})+'#comparison';
 for(const [id,c] of [['gridA',a],['gridB',b]]){
   const {lat,lon}=cell(c);
   text(id,c.name+' · '+lat+'°, '+lon+'°');
   $(id).href='../?'+new URLSearchParams({layer:m,lat,lon})+'#layers';
 }
 graph();
}
async function show(cities){
 const active=++seq;
 $('output').hidden=true;
 view={cities};text('status','Fetching monthly temperatures…');
 ['a','b'].forEach((id,j)=>{
   text(id,cities[j].place);
   $('q'+id).value='';$('r'+id).replaceChildren();
 });
 try{
   const [x,y]=await Promise.all(cities.map(load));
   if(active!==seq)return;
   const {delta,pos,neg,ties,peak}=compareSeries(x,y);
   view={cities,series:[x,y],delta,peak};
   const [a,b]=cities;
   const same=cell(a).offset===cell(b).offset&&cell(a).start===cell(b).start;
   text('status',same?'These places share the same 1° grid point. Try cities farther apart to see differences.':'');
   const names=cities.map(c=>a.name===b.name?c.place:c.name);
   text('summary',same?'Both places have the same temperature series':names[0]+' was warmer in '+pos+' of '+months.length+' months');
   text('context',shortDate(months[0])+' – '+shortDate(months.at(-1))+' · '+names[1]+' was warmer in '+neg+' · '+ties+' tied · Solid line for '+names[0]+', dashed for '+names[1]+'.');
   text('ha',names[0]);text('hb',names[1]);$('rows').replaceChildren();
   months.forEach((m,i)=>{
     const tr=document.createElement('tr');
     for(const value of [shortDate(m),temp(x[i]),temp(y[i]),temp(delta[i])])tr.append(make('td',value));
     $('rows').append(tr);
   });
   $('output').hidden=false;$('peak').disabled=same;inspect(chosen);
 }catch{
   if(active===seq)text('status','Could not read both grids. Try the pair again or reload the page.');
 }
}
$('csv').onclick=()=>{
 const {cities,series:[a,b],delta}=view;
 const lines=[['month',...cities.map(c=>'ERA5 mean °C near '+c.place),'first minus second °C'],...months.map((m,i)=>[m,a[i],b[i],delta[i]])];
 const file=lines.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
 const address=URL.createObjectURL(new Blob([file],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=address;link.download='monthly-temperatures.csv';link.click();
 setTimeout(()=>URL.revokeObjectURL(address),5000);
};
async function init(){
 const [rows,layers]=await Promise.all([get('places.json'),get('../layers.json')]);
 directory=indexCities(rows);byId=new Map(directory.map(c=>[c.id,c]));
 months=layers.months.slice().sort();version=layers.checked;
 const start=months.indexOf(url.get('month'));chosen=start<0?months.length-1:start;
 $('month').max=months.length-1;$('month').oninput=e=>inspect(+e.target.value);
 $('peak').onclick=()=>inspect(view.peak);
 text('info',rows.length.toLocaleString('en')+' places · Search names, regions or countries. Monthly data checked '+version.slice(0,10)+'.');
 input('a',0);input('b',1);
 $('presets').hidden=false;
 const examples=presets.map(id=>byId.get(id));
 $('glasgow').onclick=()=>show(examples.slice(0,2));
 $('edinburgh').onclick=()=>show([examples[0],examples[2]]);
 $('swap').onclick=()=>show(view.cities.slice().reverse());
 $('shuffle').onclick=()=>show(Array.from({length:2},()=>directory[Math.floor(Math.random()*directory.length)]));
 new ResizeObserver(graph).observe($('plot'));
 await show(['a','b'].map((key,i)=>byId.get(+url.get(key))||examples[i]));
}
init().catch(()=>text('status','The city archive could not open. Reload or try Global climate.'));
