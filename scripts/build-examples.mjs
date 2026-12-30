import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {buildGroundhog} from './groundhog-pages.mjs';
import {renderStationPairs} from './station-pairs.mjs';
import {metrics,number,compareMetric,daysBetween,resource,statisticLabel} from '../model.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const site = 'https://coolcode.ca/weatherarchive/';
const guide = 'https://www.canada.ca/en/environment-climate-change/services/climate-change/canadian-centre-climate-services/display-download/technical-documentation-daily-data.html';
const licence = 'https://eccc-msc.github.io/open-data/licence/readme_en/';
const {retrieved,examples} = JSON.parse(await readFile(path.join(root,'data/station-examples.json'),'utf8'));
const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthLabel = new Intl.DateTimeFormat('en-CA',{month:'long',year:'numeric',timeZone:'UTC'});
const exampleUrl = slug => `${site}comparisons/${slug}/`;

async function emit(file,contents) {
  const destination = path.join(root,file);
  if (process.argv.includes('--check')) {
    if (await readFile(destination,'utf8') !== contents) throw new Error('Regenerate '+file);
  } else {
    await mkdir(path.dirname(destination),{recursive:true});
    await writeFile(destination,contents);
  }
}

async function build(example) {
  const {slug,title,stations,start,end,description,section} = example;
  const metric = metrics.find(item=>item.key===example.metric);
  const days = daysBetween(start,end);
  const results = stations.map(station=>({observed:new Map(station.days.map(([date,value,flag])=>[date,{[metric.key]:value,[metric.key+'_FLAG']:flag}]))}));
  const data = compareMetric(days,results,metric);
  if (!data.matched || stations.some(s=>s.days.some(([date])=>!days.includes(date)))) throw new Error('Check source observations for '+slug);
  const month = monthLabel.format(new Date(start));
  const query = new URLSearchParams({a:stations[0].id,b:stations[1].id,from:start,through:end,metric:metric.key});
  const editorialTitle = `${title} in ${month}`;
  const statement = `${statisticLabel[metric.operation]} ${metric.label.toLowerCase()} on those dates was ${number.format(data.statistic[0])} ${metric.unit} in ${stations[0].city} and ${number.format(data.statistic[1])} ${metric.unit} in ${stations[1].city}.`;
  const meta = `${editorialTitle}. ${data.matched} of ${days.length} dates had comparable numbers. ${statement}`;
  const stationNotes = stations.map(({id,name,region},i)=>{
    const {numeric,trace,missing,flagged} = data.coverage[i];
    return `<li>${escape(name)} (${escape(region)}, climate ID ${escape(id)}) · ${numeric} numeric, ${trace} trace, ${missing} missing${flagged ? `, ${flagged} other flagged` : ''}.</li>`;
  }).join('');
  const totals = stations.map((s,i) =>
    `<span>${escape(s.city)}<strong>${number.format(data.statistic[i])} ${escape(metric.unit)}</strong></span>`).join('');
  const table = data.rows.map(({date,samples,difference})=>`<tr><th scope="row"><a href="../../?example=${escape(slug)}&amp;day=${date}#archive-pairs">${date}</a></th>${samples.map(s=>`<td>${escape(s.text)}</td>`).join('')}<td>${difference===null ? '—' : number.format(difference)}</td></tr>`).join('\n');
  const sources = stations.map(({id,city}) => {
    const url = resource('climate-daily',{CLIMATE_IDENTIFIER:id,datetime:start+'/'+end,limit:'500',sortby:'LOCAL_DATE'});
    return `<a href="${escape(url)}">${escape(city)} daily source</a>`;
  }).join(' · ');
  const related = examples.filter(item=>item.slug !== slug).map(item=>`<li><a href="../${escape(item.slug)}/">${escape(item.title)}</a></li>`).join('');
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(editorialTitle)} · Weather Archive</title><meta name="description" content="${escape(meta)}"><link rel="canonical" href="${exampleUrl(slug)}"><link rel="icon" type="image/svg+xml" href="../../weather-loom/archive.svg"><link rel="stylesheet" href="../../style.css?v=station3"><script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head>
<body><header class="top record-mast"><h1>${escape(editorialTitle)}</h1></header><main class="article record"><header class="intro">
<p class="record-values">${totals}</p>
<p>${escape(statisticLabel[metric.operation])} on the ${data.matched} of ${days.length} days with numeric readings at both stations. ECCC · saved ${escape(retrieved)}.</p>
<a class="action-link" href="../../?${escape(query)}">Change stations or dates</a></header>
<details class="panel examples"><summary>Stations, coverage and flags</summary><h2>${escape(section)}</h2><p>${escape(description)}</p><ul>${stationNotes}</ul></details>
<section class="panel"><h2>Daily readings</h2><p>Choose a date to see it on the chart. A minus B subtracts ${escape(stations[1].city)} from ${escape(stations[0].city)}. A dash means unavailable.</p><div class="overflow" tabindex="0" aria-label="Daily station comparison"><table><thead><tr><th scope="col">Date</th>${stations.map(s=>`<th scope="col">${escape(s.city)} (${escape(metric.unit)})</th>`).join('')}<th scope="col">A minus B (${escape(metric.unit)})</th></tr></thead><tbody>${table}</tbody></table></div><p class="quiet">Trace means an amount below measurement precision. Numeric estimates [E] are included. Trace, missing and other flagged readings are excluded from totals, averages, extremes and differences on matched dates.</p></section>
<section class="panel"><h2>Station records</h2><p>Figures are derived from Environment and Climate Change Canada’s daily station records retrieved ${escape(retrieved)}. Each station represents its own site. Observation-day boundaries can vary by station and measurement.</p><p>${sources} · <a href="${guide}">Daily data documentation</a> · <a href="${licence}">Data licence</a></p></section>
<aside class="panel examples"><h2>More station comparisons</h2><ul>${related}</ul></aside></main><footer><a href="/">CoolCode</a> · <a href="../../">Compare other Canadian weather stations</a> · <a href="/report/?tool=weatherarchive">Report an issue</a></footer></body></html>\n`;
  await emit(`comparisons/${slug}/index.html`,page);
}
const home = await readFile(path.join(root,'index.html'),'utf8');
const pairs = /<!-- Saved station comparisons -->[\s\S]*?<!-- End station comparisons -->/;
if (!pairs.test(home)) throw new Error('Missing station comparison markers');
await emit('index.html', home.replace(pairs, () => renderStationPairs(examples,retrieved)));
for (const example of examples) await build(example);
const urls = [site,site+"yarn-weather/",site+"station-days/",site+"portugal/",site+"uk/",site+"rain/",site+"europe/",site+"climate/",site+"climate/cities/",site+"climate/matches/",site+"climate/history/",site+"climate/sap/",site+"climate/freezing/",site+"climate/freezing/ca/",site+"christmas/",site+"weather-loom/",...examples.map(e=>exampleUrl(e.slug)),...await buildGroundhog(emit)];
await emit('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>`  <url><loc>${url}</loc></url>`).join('\n')+'\n</urlset>\n');
