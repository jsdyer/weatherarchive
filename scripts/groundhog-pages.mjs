import {readFile} from 'node:fs/promises';
import {daysBetween, distance, observation} from '../model.mjs';

export const measures = [
  {key:'MAX_TEMPERATURE', label:'Daytime high above 0 °C', heading:'High (°C)', test:n=>n>0},
  {key:'MEAN_TEMPERATURE', label:'Daily mean above 0 °C', heading:'Mean (°C)', test:n=>n>0},
  {key:'MIN_TEMPERATURE', label:'Overnight low below 0 °C', heading:'Low (°C)', test:n=>n<0},
  {key:'SNOW_ON_GROUND', label:'Snow depth above 0 cm', heading:'Snow depth (cm)', test:n=>n>0}
];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base='https://coolcode.ca/weatherarchive/groundhog/';
const predictions='https://data.novascotia.ca/Lands-Forests-and-Wildlife/Shubenacadie-Wildlife-Park-Groundhog-Day-Predictio/4y37-h2yu';
const notes='Trace, missing and other nonnumeric flags are shown in the daily table and excluded from the numeric denominator. An E flag is a numeric estimate and is included. The denominator for each measure can differ.';
const commitments='<p><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>';

export function summary(receipt,fields) {
  const dates=daysBetween(receipt.from,receipt.through);
  if(dates.length!==42||dates[0]!==receipt.year+'-02-03')throw Error('Expected the 42 days after February 2');
  const rows=new Map(receipt.days.map(([date,...v])=>[date,Object.fromEntries(fields.flatMap((key,i)=>[[key,v[i*2]],[key+'_FLAG',v[i*2+1]]]))]));
  if(rows.size!==receipt.days.length||[...rows.keys()].some(date=>!dates.includes(date)))throw Error('Unexpected station date');
  const days=dates.map(date=>[date,...measures.map(m=>observation(rows.get(date),m.key))]);
  const counts=measures.map((m,i)=>{
    const samples=days.map(r=>r[i+1]),usable=samples.filter(s=>s.kind==='numeric');
    return {hit:usable.filter(s=>m.test(s.value)).length,valid:usable.length};
  });
  return {days,counts};
}
function shell(path,title,description,content,depth) {
  const root=depth?'../../':'../';
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · Weather Archive</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${base+path}"><link rel="stylesheet" href="${root}style.css"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head><body><header class="top"><div><a href="/">CoolCode</a><a href="${root}">Weather Archive</a></div></header><main class="article">${content}</main><footer><a href="${root}">Compare Canadian weather stations</a> · <a href="/report/?tool=weatherarchive">Report an issue</a></footer></body></html>\n`;
}
function sourceAnchor(url,name){return '<a href="'+esc(url)+'">'+esc(name)+'</a>';}
export async function buildGroundhog(emit) {
  const data=JSON.parse(await readFile(new URL('../data/groundhog.json',import.meta.url),'utf8'));
  const all=[...data.windows].sort((a,b)=>b.year-a.year);
  const directory=[];
  for(const [i,r] of all.entries()) {
    const s=data.stations[r.station],km=distance(...data.park,s.coordinates[1],s.coordinates[0]).toFixed(1);
    const {days,counts}=summary(r,data.fields);
    const title=r.year+' Shubenacadie Sam prediction and the next 42 days';
    const desc=r.prediction+'. At Halifax Stanfield, daytime highs rose above freezing on '+counts[0].hit+' of '+counts[0].valid+' numeric days.';
    const src=sourceAnchor(data.predictions+'?year='+r.year,'Nova Scotia’s '+r.year+' prediction');
    const evidence=counts.map((c,index)=>'<tr><th scope="row">'+measures[index].label+'</th><td>'+c.hit+'</td><td>'+c.valid+' of 42</td><td>'+(42-c.valid)+'</td></tr>').join('');
    const table=days.map(([dt,...samples])=>'<tr><th scope="row">'+dt+'</th>'+samples.map(v=>'<td>'+esc(v.text)+'</td>').join('')+'</tr>').join('');
    const nav=[all[i+1],all[i-1]].filter(Boolean).map(x=>sourceAnchor('../'+x.year+'/',String(x.year))).join(' · ');
    const content=`<header class="intro"><a href="../">All 25 predictions</a><h1>${title}</h1><p>On February 2, the provincial record says <strong>${esc(r.prediction)}</strong>. The observation window runs from ${r.from} through ${r.through}, inclusive.</p>${commitments}</header><section class="panel"><h2>Six weeks at Halifax Stanfield</h2><p>${esc(s.name)} · climate ID ${r.station} · ${km} km straight-line from Shubenacadie Wildlife Park’s published GPS point. These observations describe the airport site.</p><div class="overflow" tabindex="0" aria-label="Comparison by measure"><table><thead><tr><th>Measure</th><th>Days meeting it</th><th>Days with a numeric reading</th><th>Other or missing</th></tr></thead><tbody>${evidence}</tbody></table></div><p>${notes}</p></section><section class="panel"><h2>All 42 local archive dates</h2><div class="overflow" tabindex="0" aria-label="Daily weather"><table><thead><tr><th>Date</th>${measures.map(m=>'<th>'+m.heading+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table></div></section><section class="panel"><h2>Original records</h2><p>${src} · ${sourceAnchor(r.source,'ECCC daily observations for this window')} · ${sourceAnchor(s.url,'ECCC station metadata')} · ${sourceAnchor(data.parkSource,'Wildlife park coordinates')}</p>${r.year===2023?'<p><a href="/field-notes/shubenacadie-sam-six-weeks-of-weather/">Read how the 2023 temperatures and snow-depth observations compare in the CoolCode field note.</a></p>':''}<p>Source receipt retrieved ${esc(data.retrieved)}. Browse adjacent years: ${nav}.</p></section>`;
    await emit('groundhog/'+r.year+'/index.html',shell(r.year+'/',title,desc,content,1));
    directory.push('<tr><th scope="row">'+sourceAnchor('./'+r.year+'/',String(r.year))+'</th><td>'+esc(r.prediction)+'</td>'+counts.map((c,j)=>'<td data-measure="'+j+'">'+c.hit+' / '+c.valid+'</td>').join('')+'</tr>');
  }
  const content=`<header class="intro"><h1>Shubenacadie Sam’s six weeks of weather</h1><p>Compare Nova Scotia’s 25 published Groundhog Day predictions from 1999 through 2023 with the next 42 days at Halifax Stanfield. A warm afternoon, an above-freezing daily mean and snow on the ground describe different parts of a winter day.</p>${commitments}</header><section class="panel"><h2>Choose a weather measure</h2><label for="groundhog-measure">Show columns</label> <select id="groundhog-measure"><option value="all">All measures</option>${measures.map((m,i)=>'<option value="'+i+'">'+m.label+'</option>').join('')}</select><p>Each cell shows <strong>days meeting the condition / days with numeric readings</strong>. Open a year for all 42 dates, flags, station distance and both original records.</p><div class="overflow" tabindex="0" aria-label="Groundhog predictions and weather"><table><thead><tr><th>Year</th><th>Provincial prediction</th>${measures.map((m,i)=>'<th data-measure="'+i+'">'+m.label+'</th>').join('')}</tr></thead><tbody>${directory.join('')}</tbody></table></div></section><section class="panel"><h2>Station and date choices</h2><p>February 2 is the prediction date. Counting starts on February 3 and includes 42 consecutive local archive dates, including February 29 in leap years. We use the Halifax Stanfield airport locality throughout. ECCC lists climate ID 8202250 for these windows through 2012 and 8202251 from 2013. Each year identifies its station coordinates through its source link.</p><p>${notes} Some days meet more than one measure. The provincial source gives no temperature or snow threshold for an early spring, so each measure is presented separately.</p><p>${sourceAnchor(predictions,'Nova Scotia groundhog prediction dataset')} · ${sourceAnchor('https://www.wildlifepark.novascotia.ca/shubenacadie-sam','Shubenacadie Wildlife Park tradition')} · ${sourceAnchor('https://api.weather.gc.ca/collections/climate-daily','ECCC daily archive')} · ${sourceAnchor('https://eccc-msc.github.io/open-data/licence/readme_en/','ECCC data licence')}</p></section><script type="module" src="./measure.mjs"></script>`;
  await emit('groundhog/index.html',shell('','Shubenacadie Sam predictions and six weeks of observed weather','Explore 25 Nova Scotia Groundhog Day predictions beside 42 days of actual station temperatures and snow depth per year.',content,0));
  return [base,...all.map(r=>base+r.year+'/')];
}
