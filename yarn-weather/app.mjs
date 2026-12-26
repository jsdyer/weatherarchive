import {collectDailyPages} from '../model.mjs';
import {station,stationPicker} from '../stations.mjs';
import {sample,source,calendar,yearDates,fit,patternCsv} from './planner.mjs';

const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat('en-CA',{maximumFractionDigits:2});
const monthFmt=new Intl.DateTimeFormat('en-CA',{month:'short',timeZone:'UTC'});
const labelFmt=new Intl.DateTimeFormat('en-CA',{month:'long',day:'numeric',timeZone:'UTC'});
const label=d=>labelFmt.format(new Date(d));
const letter=i=>String.fromCharCode(65+i);
const config=new URLSearchParams(location.search);
const examples=fetch('./1995.json').then(response=>response.json()).catch(()=>({}));
const picker=stationPicker($('location'),()=>[$('year').value+'-01-01',$('year').value+'-12-31'],()=>{});
examples.then(records=>{
  for(const [id,entry] of Object.entries(records).sort((a,b)=>a[1].name.localeCompare(b[1].name))){
    const gaps=entry.highs.filter(v=>v===null).length;
    const note=gaps?' · '+gaps+' missing':'';
    $('saved').add(new Option(entry.name+' · '+entry.province+note,id));
  }
  $('saved').parentElement.hidden=$('saved').length===1;
});
$('saved').onchange=()=>{
  const id=$('saved').value;
  if(id)load(id,1995);
  $('saved').value='';
};
const latest=new Date().getFullYear()-1;
$('year').max=latest;
fetch('../data/stations.json').then(response=>response.json())
  .then(d=>picker.load(d.stations.map(station))).catch(()=>picker.load([]));
let series,result,colours,assignment,mode='fitted',sequence=0;
let cuts=[0,10,20,30];

function node(tag,txt,className) {
  const el=document.createElement(tag);
  if(txt!==undefined)el.textContent=txt;
  if(className)el.className=className;
  return el;
}
function msg(text){$('message').textContent=text;}
function showLookup(open){
  $('lookup').hidden=!open;
  $('searchToggle').setAttribute('aria-expanded',String(open));
}
$('searchToggle').onclick=()=>showLookup($('lookup').hidden);
$('lookup').onsubmit=e=>{
  e.preventDefault();
  const id=picker.resolve();
  if(!id){msg('Choose a station from the matching records or enter its climate ID.');return;}
  load(id,Number($('year').value));
};
for(const b of document.querySelectorAll('.quick button'))b.onclick=()=>load(b.dataset.id,1995);

async function load(id,year){
  const request=++sequence;
  msg('Checking '+id+' for '+year+'…');
  try {
    const local=year===1995?(await examples)[id]:null;
    const url=source(id,year);
    const dates=yearDates(year);
    let highs,name;
    if(local){
      name=local.name;
      highs=local.highs;
      if(highs.length!==dates.length||highs.some(v=>v!==null&&!Number.isFinite(v)))
        throw new Error('The saved year could not be checked.');
    }else{
      const signal=AbortSignal.timeout(35000);
      const features=await collectDailyPages(url,async page=>{
        const response=await fetch(page,{signal,referrerPolicy:'no-referrer',credentials:'omit'});
        if(!response.ok)throw new Error('No usable response from ECCC.');
        const payload=await response.json();
        if(!Array.isArray(payload.features))throw new Error('Unexpected observations response.');
        return payload;
      });
      highs=calendar(features,id,year);
      const found=features.find(f=>f.properties?.CLIMATE_IDENTIFIER===id);
      if(!found)throw new Error('No daily records. Check this station’s years or select another record.');
      name=found.properties.STATION_NAME||id;
    }
    if(request!==sequence)return;
    series={year,id,highs,name,dates,local};
    $('place').textContent=name+' · '+year;
    $('evidence').textContent=id+' · '+(local?
      'Saved daily highs from the December 18, 2026 edition of Decade Box. The examples include 17 Canadian stations in 1995.':
      'Daily highs retrieved on demand from ECCC GeoMet. New observations or later corrections can change the pattern.');
    $('yearSource').href=url.href;
    $('archive').href='../?'+new URLSearchParams({a:id,from:dates[0],through:dates.at(-1),metric:'MAX_TEMPERATURE'});
    $('desk').hidden=!local;
    $('year').value=year;
    picker.set(id,name);
    for(const b of document.querySelectorAll('.quick button'))b.setAttribute('aria-pressed',String(year===1995&&b.dataset.id===id));
    $('day').max=dates.length;
    $('day').value=1;
    $('months').replaceChildren();
    dates.forEach((d,i)=>{
      if(!d.endsWith('-01'))return;
      const el=node('span',monthFmt.format(new Date(d)).slice(0,3));
      el.style.top=((i+14)/dates.length*100)+'%';
      $('months').append(el);
    });
    mode='fitted';
    const gap=highs.indexOf(null);
    $('useGap').checked=false;
    $('gaps').hidden=gap<0||highs.every(t=>t===null);
    if(gap>=0)$('day').value=gap+1;
    showLookup(false);
    msg('');
    update(true);
    if(location.search||!local||id!=='6158350')history.replaceState(null,'','?station='+id+'&year='+year);
  } catch(e){
    if(request!==sequence)return;
    if(!series&&id!=='6158350'){
      await load('6158350',1995);
      if(request+1!==sequence)return;
    }
    showLookup(true);
    msg((e.message.startsWith('No daily')||e.message.startsWith('Repeated')?e.message:'Could not load the requested weather. Try one of the saved 1995 examples or retry later.')+
      (series?' Still showing '+series.name+' '+series.year+'.':''));
  }
}

function field(type,title,value) {
  const el=node('input');
  el.type=type;
  el.setAttribute('aria-label',title);
  if(type==='text')el.maxLength=22;
  if(type==='number'){el.step='any';el.inputMode='decimal';}
  el.value=value;
  return el;
}
function addColour([name,tint,g],cut){
  const i=$('colours').children.length;
  const el=node('div',undefined,'row');
  const key='Colour '+letter(i);
  el.append(field('color',key+' swatch',tint),field('text',key+' name',name),field('number',key+' grams',g),
    i?field('number',key+' original starting temperature in °C',cut):node('span','Coldest','first'));
  $('colours').append(el);
}
function reset(){
  $('colours').replaceChildren();
  sample.forEach((c,i)=>addColour(c,[0,10,20,30][i-1]));
  $('weight').value=2;
  $('useGap').checked=false;
  for(const id of ['gapGrams','gapName','gapTint'])$(id).value=$(id).defaultValue;
  mode='fitted';
  update(true);
}
$('add').onclick=()=>{
  const number=$('colours').children.length;
  const next=Number.isFinite(cuts.at(-1))?cuts.at(-1)+5:35;
  addColour(['Colour '+letter(number),['#51336c','#99416b','#753425','#242120'][number-5]||sample[number][1],100],next);
  update();
};
$('less').onclick=()=>{$('colours').lastElementChild.remove();update();};
$('reset').onclick=reset;
$('gaps').oninput=$('colours').oninput=$('weight').oninput=()=>update();
$('initial').onclick=()=>{mode='original';draw();};
$('fitted').onclick=()=>{mode='fitted';draw();};
function update(jump=false){
  const rows=Array.from($('colours').children);
  $('add').disabled=rows.length>=9;
  $('less').disabled=rows.length<=2;
  colours=rows.map(({children:c},i)=>[c[1].value.trim()||'Colour '+letter(i),c[0].value,c[2].valueAsNumber]);
  cuts=rows.slice(1).map(r=>r.children[3].valueAsNumber);
  if(!series)return;
  const weight=$('weight').valueAsNumber;
  const gap=$('useGap').checked;
  $('gapYarn').hidden=!gap;
  const grams=$('gapGrams').valueAsNumber;
  result=fit(series.highs,colours.map(c=>c[2]),weight,cuts,gap?grams:undefined);
  if(result.gapReady)colours.push([$('gapName').value.trim()||'Gap yarn',$('gapTint').value,grams]);
  $('gapNeed').textContent=result.missing?
    'X marks '+result.missing+' missing or flagged '+(result.missing===1?'high':'highs')+'. Set aside '+fmt.format(weight*result.missing)+' g for these rows. No temperatures are inferred.':'';
  const {shortage,original,fitted,error,changes}=result;
  const short=shortage>=0&&(!result.missing||result.gapReady)?colours[original[shortage]][0]+' runs short on '+label(series.dates[shortage])+' with the original bands. ':'';
  $('summary').classList.toggle('warning',!!error);
  $('verdict').textContent=error?'Check the pattern':changes?'All '+fitted.length+' rows fit.':'Your original bands fit.';
  $('explain').textContent=short+(error||(
    changes?'Move '+changes+' '+(changes===1?'row':'rows')+' to other colours by adjusting the temperature breaks. Switch between Original and Fitted to compare.':
    'You have enough of each colour for this year without changing any temperature breaks.'));
  if(jump&&shortage>=0&&fitted)$('day').value=shortage+1;
  draw();
}

function swatch(i){
  const el=node('i',undefined,'dot');
  el.style.setProperty('--colour',colours[i][1]);
  return el;
}
function contrast(hex){
  const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return (.2126*r+.7152*g+.0722*b)>.179?'black':'white';
}
function draw(){
  if(!result)return;
  const fitted=mode==='fitted'&&!!result.fitted;
  assignment=fitted?result.fitted:result.original;
  $('initial').setAttribute('aria-pressed',String(!fitted));
  $('fitted').setAttribute('aria-pressed',String(fitted));
  $('fitted').disabled=!result.fitted;
  $('initial').disabled=!assignment;
  const incomplete=result.missing&&!result.gapReady;
  const canExport=!!assignment&&!incomplete;
  for(const id of ['print','csv','image'])$(id).disabled=!canExport;
  $('pattern').hidden=!canExport;
  $('bands').replaceChildren();
  $('checklist').replaceChildren();
  $('margin').textContent='';
  $('count').textContent=series.dates.length+' rows';
  $('caution').textContent='';
  $('totalsTitle').textContent=assignment?(fitted?'Fitted pattern':incomplete?'Incomplete year':'Original pattern'):'Pattern unavailable';
  $('totals').hidden=!assignment;
  const canvas=$('art');
  canvas.hidden=!assignment;
  canvas.closest('.preview').hidden=!assignment;
  $('record').hidden=!assignment;
  $('mark').hidden=!assignment;
  $('day').disabled=!assignment;
  if(!assignment){
    $('info').textContent='Update the yarn details to see the pattern.';
    $('prev').disabled=$('next').disabled=true;
    return;
  }
  const starts=fitted?result.starts:cuts;
  const counts=fitted?result.counts:result.used;
  const weight=$('weight').valueAsNumber;
  const total=colours.reduce((a,c)=>a+c[2],0);
  $('margin').textContent=fmt.format(weight)+' g per row · '+fmt.format(total)+' g available';
  colours.forEach(([name,hex,amount],i)=>{
    const tr=node('tr');
    const heading=node('th');
    heading.scope='row';
    const gap=i>starts.length;
    heading.append(swatch(i),(gap?'X':letter(i))+' · '+name);
    const band=gap?'Missing or flagged':i===0?'Below '+starts[0]+'°C':i===starts.length?'≥ '+starts[i-1]+'°C':starts[i-1]+' to < '+starts[i]+'°C';
    const used=weight*counts[i];
    tr.append(heading,node('td',band),node('td',counts[i]),node('td',fmt.format(used)),node('td',fmt.format(Math.round((amount-used)*100)/100)));
    if(used>amount+1e-9)tr.className='deficit';
    $('bands').append(tr);
  });
  $('caution').textContent=(incomplete?'Grey gaps are excluded from the totals. ':!fitted&&result.shortage>=0?'Shortfall in the original pattern. Check negative amounts before buying or starting. ':'')+
   'Bands include the lower temperature. '+series.name+' · '+series.id+' · '+series.year+' · ECCC daily highs.';
  if(canExport&&$('pattern').open)checklist();
  paint();
  inspect();
}

function checklist(){
  if(!assignment||$('pattern').hidden||$('checklist').childElementCount)return;
  const sheet=document.createDocumentFragment();
  assignment.forEach((c,i)=>{
    const d=series.dates[i];
    if(d.endsWith('-01'))sheet.append(node('b',monthFmt.format(new Date(d))+' · row '+(i+1)));
    const cell=node('span');
    cell.append(+d.slice(-2),node('br'),series.highs[i]===null?'X':letter(c));
    cell.style.setProperty('--colour',colours[c][1]);
    cell.style.setProperty('--fg',contrast(colours[c][1]));
    cell.title=d+' · '+(series.highs[i]===null?'Missing or flagged':series.highs[i]+'°C')+' · '+colours[c][0];
    sheet.append(cell);
  });
  $('checklist').append(sheet);
}
$('pattern').ontoggle=()=>{if($('pattern').open)checklist();};

// Each source date occupies exactly four canvas pixels and each knit stitch
// tilts into its neighbour. A selected day stays outside the exported fabric.
function paint(){
  const canvas=$('art');
  canvas.height=4*assignment.length;
  const ctx=canvas.getContext('2d');
  assignment.forEach((c,i)=>{
    ctx.fillStyle=c===null?'#b8b8ba':colours[c][1];
    ctx.fillRect(0,4*i,canvas.width,4);
    if(result.gapReady&&series.highs[i]===null){
      ctx.fillStyle=contrast(colours[c][1]);
      for(let x=0;x<canvas.width;x+=32)ctx.fillRect(x,4*i,12,4);
    }
  });
  const tile=document.createElement('canvas');
  tile.width=8;tile.height=4;
  const stitch=tile.getContext('2d');
  stitch.beginPath();stitch.moveTo(0,0);stitch.lineTo(4,4);stitch.lineTo(8,0);
  stitch.strokeStyle='#140b1545';stitch.lineWidth=1.8;stitch.stroke();
  stitch.translate(0,-1.25);stitch.beginPath();stitch.moveTo(0,0);stitch.lineTo(4,4);stitch.lineTo(8,0);
  stitch.strokeStyle='#fff7e957';stitch.lineWidth=1.3;stitch.stroke();
  ctx.fillStyle=ctx.createPattern(tile,'repeat');
  ctx.fillRect(0,0,canvas.width,canvas.height);
}
function inspect(){
  if(!assignment)return;
  const row=+$('day').value,i=row-1, c=assignment[i],d=series.dates[i];
  const text=label(d)+' · row '+row+' · '+(c===null?'Missing or flagged':(series.highs[i]===null?'Missing or flagged · X':series.highs[i]+'°C · '+letter(c))+' '+colours[c][0]);
  $('record').hidden=series.highs[i]===null;
  $('day').setAttribute('aria-valuetext',text);
  $('info').textContent=text;
  if(c!==null)$('info').prepend(swatch(c));
  $('mark').style.top=(i+.5)*100/assignment.length+'%';
  $('prev').disabled=i===0;
  $('next').disabled=row===assignment.length;
  $('record').href='https://api.weather.gc.ca/collections/climate-daily/items/'+series.id+'.'+d.split('-').map(Number).join('.')+'?f=json';
  $('desk').href='/decadebox/#date='+d+'&station='+series.id;
}
$('day').oninput=inspect;
$('prev').onclick=()=>{$('day').stepDown();inspect();};
$('next').onclick=()=>{$('day').stepUp();inspect();};
$('art').onclick=e=>{
  const box=$('art').getBoundingClientRect();
  $('day').value=1+Math.floor((e.clientY-box.top)/box.height*assignment.length);
  inspect();
};

function download(type,blob){
  if(!blob){msg('Could not prepare this file. Try the print view.');return;}
  const a=node('a');
  a.href=URL.createObjectURL(blob);
  a.download='Yarn-Weather-'+series.id+'-'+series.year+'-'+(assignment===result.fitted?'fitted':'original')+'.'+type;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('csv').onclick=()=>download('csv',new Blob([patternCsv(series.id,series.dates,series.highs,colours,assignment,$('weight').valueAsNumber)],{type:'text/csv;charset=utf-8'}));
$('image').onclick=()=>$('art').toBlob(file=>download('png',file));
let wasOpen;
function preparePrint(){
  if(wasOpen===undefined)wasOpen=$('pattern').open;
  checklist();
  $('pattern').open=true;
}
$('print').onclick=()=>{preparePrint();window.print();};
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',()=>{$('pattern').open=!!wasOpen;wasOpen=undefined;});
reset();
const stationId=config.get('station')||'6158350';
const year=Number(config.get('year')||1995);
if(/^[0-9][A-Z0-9]{6}$/.test(stationId)&&Number.isInteger(year)&&year>=1800&&year<=latest)load(stationId,year);
else load('6158350',1995);
