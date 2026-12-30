import {readFile} from 'node:fs/promises';
import {distance} from '../model.mjs';
import {measures, summary} from '../groundhog/model.mjs';
export {measures, summary};

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base='https://coolcode.ca/weatherarchive/groundhog/';
const predictions='https://data.novascotia.ca/Lands-Forests-and-Wildlife/Shubenacadie-Wildlife-Park-Groundhog-Day-Predictio/4y37-h2yu';
const notes='Trace, missing and other nonnumeric flags are shown in the daily table and excluded from the numeric denominator. An E flag is a numeric estimate and is included. The denominator for each measure can differ.';
const commitments='<p><small>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></small></p>';

function shell(path,title,description,heading,content,depth) {
  const root=depth?'../../':'../';
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · Weather Archive</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${base+path}"><link rel="icon" type="image/svg+xml" href="${root}weather-loom/archive.svg"><link rel="stylesheet" href="${root}style.css?v=station3"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head><body><header class="top record-mast"><h1>${esc(heading)}</h1></header><main class="article record">${content}</main><footer><a href="/">CoolCode</a> · <a href="${root}">Compare Canadian weather stations</a> · <a href="/report/?tool=weatherarchive">Report an issue</a></footer></body></html>\n`;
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
    const table=days.map(([dt,...samples])=>'<tr><th scope="row">'+sourceAnchor('../../weather-loom/?date='+dt+'&metric=mean',dt)+'</th>'+samples.map(v=>'<td>'+esc(v.text)+'</td>').join('')+'</tr>').join('');
    const nav=[all[i+1],all[i-1]].filter(Boolean).map(x=>sourceAnchor('../'+x.year+'/',String(x.year))).join(' · ');
    const content=`<header class="intro">
<p>February 2 prediction · <strong>${esc(r.prediction)}</strong></p>
<p class="record-values"><span>High above 0 °C<strong>${counts[0].hit} / ${counts[0].valid} days</strong></span><span>Snow on ground<strong>${counts[3].hit} / ${counts[3].valid} days</strong></span></p>
<p>Halifax Stanfield · ${r.from} to ${r.through}. Only days with numeric readings count for each measure.</p>
<nav class="record-nav"><a href="../">All 25 predictions</a> · <a href="../../weather-loom/?date=${r.from}&amp;metric=mean">See this winter in Weather Loom</a></nav></header>
<section class="panel"><h2>Six weeks at Halifax Stanfield</h2><p>${esc(s.name)} · climate ID ${r.station} · ${km} km straight-line from Shubenacadie Wildlife Park’s published GPS point. These observations describe the airport site.</p><div class="overflow" tabindex="0" aria-label="Comparison by measure"><table><thead><tr><th>Measure</th><th>Days meeting it</th><th>Days with a numeric reading</th><th>Other or missing</th></tr></thead><tbody>${evidence}</tbody></table></div><p>${notes}</p></section><section class="panel"><h2>All 42 local archive dates</h2><p>Choose a date to open the daily mean in Weather Loom.</p><div class="overflow" tabindex="0" aria-label="Daily weather"><table><thead><tr><th>Date</th>${measures.map(m=>'<th>'+m.heading+'</th>').join('')}</tr></thead><tbody>${table}</tbody></table></div></section><section class="panel"><h2>Original records</h2><p>${src} · ${sourceAnchor(r.source,'ECCC daily observations for this window')} · ${sourceAnchor(s.url,'ECCC station metadata')} · ${sourceAnchor(data.parkSource,'Wildlife park coordinates')}</p>${r.year===2023?'<p><a href="/field-notes/shubenacadie-sam-six-weeks-of-weather/">Read how the 2023 temperatures and snow-depth observations compare in the CoolCode field note.</a></p>':''}<p>Source receipt retrieved ${esc(data.retrieved)}. Browse adjacent years · ${nav}.</p>${commitments}</section>`;
    await emit('groundhog/'+r.year+'/index.html',shell(r.year+'/',title,desc,'Shubenacadie Sam · '+r.year,content,1));
    directory.push('<tr><th scope="row">'+sourceAnchor('./'+r.year+'/',String(r.year))+'</th><td>'+esc(r.prediction)+'</td>'+counts.map((c,j)=>'<td data-measure="'+j+'">'+c.hit+' / '+c.valid+'</td>').join('')+'</tr>');
  }
  const content=`<header class="intro"><p>Choose a year to see the prediction and the next 42 days at Halifax Stanfield.</p><p><a class="action-link" href="../weather-loom/">Explore all 25 winters in Weather Loom</a></p></header><section class="panel"><h2>Choose a weather measure</h2><label for="groundhog-measure">Show columns</label> <select id="groundhog-measure"><option value="all">All measures</option>${measures.map((m,i)=>'<option value="'+i+'">'+m.label+'</option>').join('')}</select><p>Each cell shows <strong>days meeting the condition / days with numeric readings</strong>. Open a year for all 42 dates, flags, station distance and both original records.</p><div class="overflow" tabindex="0" aria-label="Groundhog predictions and weather"><table><thead><tr><th>Year</th><th>Provincial prediction</th>${measures.map((m,i)=>'<th data-measure="'+i+'">'+m.label+'</th>').join('')}</tr></thead><tbody>${directory.join('')}</tbody></table></div></section><section class="panel"><h2>Station and date choices</h2><p>February 2 is the prediction date. Counting starts on February 3 and includes 42 consecutive local archive dates, including February 29 in leap years. We use the Halifax Stanfield airport locality throughout. ECCC lists climate ID 8202250 for these windows through 2012 and 8202251 from 2013. Each year identifies its station coordinates through its source link.</p><p>${notes} Some days meet more than one measure. The provincial source gives no temperature or snow threshold for an early spring, so each measure is presented separately.</p><p>${sourceAnchor(predictions,'Nova Scotia groundhog prediction dataset')} · ${sourceAnchor('https://www.wildlifepark.novascotia.ca/shubenacadie-sam','Shubenacadie Wildlife Park tradition')} · ${sourceAnchor('https://api.weather.gc.ca/collections/climate-daily','ECCC daily archive')} · ${sourceAnchor('https://eccc-msc.github.io/open-data/licence/readme_en/','ECCC data licence')}</p>${commitments}</section><script type="module" src="./measure.mjs"></script>`;
  await emit('groundhog/index.html',shell('','Shubenacadie Sam predictions and six weeks of observed weather','Explore 25 Nova Scotia Groundhog Day predictions beside 42 days of actual station temperatures and snow depth per year.','Shubenacadie Sam’s six weeks of weather',content,0));
  return [base,...all.map(r=>base+r.year+'/')];
}
