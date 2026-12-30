import {stopReplay} from './comparisons/pair-picker.mjs?v=archive2';
import {dayControls,extremes,showTally} from './comparisons/day-gaps.mjs?v=archive2';
import {station,stationPicker,stationOverlap,shortcutRange} from './stations.mjs?v=archive2';
import {savedForecastDays,aggregate,csvFor,comparisonCsv,daysBetween,distance,fields,metrics,compareMetric,observation,number,statisticLabel,reading,resource,stationId,rangeProblem,collectDailyPages,previousMonth,alternatives} from './model.mjs?v=receipts1';

const $ = id => document.getElementById(id);
const make = (tag,text,cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const link = (text,url) => Object.assign(make('a',text),{href:url,target:'_blank',rel:'noopener'});
const num = new Intl.NumberFormat('en-CA',{maximumFractionDigits:1});
const format = value => value === null ? '—' : num.format(value);
const dateLabel = value => value?.slice(0,10) || 'Unknown';
const monthLabel = month => new Intl.DateTimeFormat('en-CA',{month:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2000,month-1,1)));
const viewMenu = document.querySelector('.archive-menu');
viewMenu.hidden = false;
viewMenu.onclick = () => viewMenu.setAttribute('aria-expanded',String(viewMenu.getAttribute('aria-expanded')!=='true'));

$('all-views').onclick = ()=>viewMenu.setAttribute('aria-expanded','false');
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && viewMenu.getAttribute('aria-expanded')==='true') {
    viewMenu.setAttribute('aria-expanded','false');
    viewMenu.focus();
  }
});

let queryController;
let nearbyController;
let visible = {days:[],results:[]};
let comparison;
const selectedMetric = () => metrics.find(metric => metric.key === $('metric').value) || metrics[0];
$('metric').replaceChildren(...metrics.map(metric => new Option(`${metric.label} (${metric.unit})`,metric.key)));

function saveMetric() {
  const url = new URL(location.href);
  if (!url.searchParams.has('a') && visible.results.length) {
    url.searchParams.set('a',visible.results[0].id);
    if (visible.results[1]) url.searchParams.set('b',visible.results[1].id);
    url.searchParams.set('from',visible.days[0]);
    url.searchParams.set('through',visible.days.at(-1));
  }
  url.searchParams.set('metric',selectedMetric().key);
  history.replaceState(null,'',url);
}


async function fetchItems(url, signal) {
  const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)]),credentials:'omit',referrerPolicy:'no-referrer'});
  if (!response.ok) throw new Error(response.status === 429 ? 'ECCC is limiting requests. Try again shortly.' : 'ECCC returned HTTP '+response.status+'.');
  const payload = await response.json();
  if (!Array.isArray(payload.features)) throw new Error('ECCC returned an unfamiliar data format.');
  return payload;
}

async function stationResult(id,from,through,signal,progress) {
  const sources = {
    station: resource('climate-stations',{CLIMATE_IDENTIFIER:id}),
    daily: resource('climate-daily',{CLIMATE_IDENTIFIER:id,datetime:from+'/'+through,limit:'500',sortby:'LOCAL_DATE'}),
    normal: resource('climate-normals',{CLIMATE_IDENTIFIER:id,NORMAL_ID:'1',limit:'100'}),
  };
  const [station,daily,normal] = await Promise.allSettled([
    fetchItems(sources.station,signal),
    collectDailyPages(sources.daily,url=>fetchItems(url,signal),progress),
    fetchItems(sources.normal,signal),
  ]);
  const observed = new Map();
  for (const {properties:row} of daily.value || []) {
    const date = dateLabel(row.LOCAL_DATE);
    if (row.CLIMATE_IDENTIFIER === id && date >= from && date <= through) observed.set(date,row);
  }
  const metadata = station.value?.features[0]?.properties;
  const name = metadata?.STATION_NAME || observed.values().next().value?.STATION_NAME || id;
  const normals = new Map();
  for (const {properties:row} of normal.value?.features || []) {
    if (row.CLIMATE_IDENTIFIER === id && row.PERIOD === 'NORM' && row.PERIOD_BEGIN === 1981 &&
        row.PERIOD_END === 2010 && reading(row.VALUE) !== null && row.MONTH >= 1 && row.MONTH <= 12) {
      normals.set(row.MONTH,row);
    }
  }
  return {id,name,metadata,observed,normals,sources,
    error: daily.status === 'rejected' ? 'Daily download failed. '+(daily.reason?.message || 'Please try again.') : null, normalError:normal.status === 'rejected'};
}

let receiptIndex;
async function addForecast(tile,result,days) {
  // The first archived forecast is from November 2026. One shared public
  // index is requested for both stations, without coordinates or referrer.
  if (days.at(-1)<'2026-11-01') return;
  try {
    receiptIndex ??= fetch('/forecastreceipt/data/station-days.json',{
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)
    }).then(r=>{if(!r.ok)throw Error();return r.json();});
    const matches=savedForecastDays(await receiptIndex,result.id,days).reverse();
    if (!matches.length || !tile.isConnected) return;
    const box=make('section',undefined,'receipt-day');
    const go=make('a'),note=make('p',undefined,'quiet');
    go.referrerPolicy='no-referrer';
    const select=make('select');
    for (const item of matches) select.append(new Option(item.day,item.day));
    box.append(make('h4','How close was the temperature forecast?'));
    if (matches.length>1) {
      const label=make('label','Date with a saved forecast ');
      label.append(select);
      box.append(label);
    }
    function update() {
      const item=matches[select.selectedIndex];
      go.href=item.url;
      go.textContent='Check '+item.day+' at '+item.clock+' in Forecast Receipt →';
      note.textContent=(result.observed.has(item.day)?'':'No daily record loaded for this date. ')+
        'Compare saved NOAA predictions with one hourly temperature at station '+result.id+'. The daily high and low cover a different interval.';
    }
    select.onchange=update;
    update();
    box.append(go,note);tile.append(box);
  } catch {receiptIndex=null;} // The ECCC comparison works independently.
}

function renderSummary(result,days,index) {
  const tile = make('article',undefined,'panel summary'+(index?' alt':''));
  tile.append(make('h3',result.name),make('p',result.id+' · Daily archive '+dateLabel(result.metadata?.DLY_FIRST_DATE)+' to '+dateLabel(result.metadata?.DLY_LAST_DATE),'quiet'));
  const rows = days.map(day=>result.observed.get(day));
  const sum = (total,value)=>total+value;
  const mean = aggregate(rows,'MEAN_TEMPERATURE',sum,0);
  const rain = rows.map(row => observation(row,'TOTAL_PRECIPITATION')).filter(sample => sample.value !== null);
  const peak = aggregate(rows,'MAX_TEMPERATURE',Math.max,-Infinity);
  const lowest = aggregate(rows,'MIN_TEMPERATURE',Math.min,Infinity);
  const dl = make('dl');
  for (const [title,value] of [
    ['Mean observed temperature',mean.count ? format(mean.value/mean.count)+' °C ('+mean.count+' days)' : '—'],
    ['Observed high / low',format(peak.value)+' / '+format(lowest.value)+' °C'],
    ['Measurable precipitation',rain.length ? format(rain.reduce((total,sample)=>total+sample.value,0))+' mm ('+rain.length+'/'+days.length+' days)' : '—'],
  ]) dl.append(make('dt',title),make('dd',value));
  tile.append(dl);
  const months = [...new Set(days.map(day=>Number(day.slice(5,7))))];
  const baseline = [];
  for (const month of months) {
    const normal = result.normals.get(month);
    if (normal) baseline.push(monthLabel(month)+' '+format(normal.VALUE)+' °C'+(Number.isInteger(normal.YEAR_COUNT_NORMAL_PERIOD)?' ('+normal.YEAR_COUNT_NORMAL_PERIOD+' years)':''));
  }
  if (result.error) tile.append(make('p',result.error,'quiet'));
  tile.append(make('p',result.normalError ? 'The ECCC normals service was unavailable.' : baseline.length
    ? '1981–2010 monthly mean · '+baseline.join(' · ')
    : 'ECCC returned no 1981–2010 monthly mean for the selected months at this station.','quiet'));
  const sources = make('p',undefined,'quiet sources');
  sources.append(link('Station record ↗',result.sources.station),link('Daily data ↗',result.sources.daily),link('Monthly baseline ↗',result.sources.normal));
  if (['8202250','8202251'].includes(result.id)) {
    const study = make('a','Compare 25 winters at Halifax Stanfield');
    study.href = './weather-loom/';
    sources.append(study);
  }
  tile.append(sources);
  addForecast(tile,result,days);
  return tile;
}

function renderSelectedMetric() {
  const {days,results} = visible;
  const metric = selectedMetric();
  comparison = compareMetric(days,results,metric);
  const both = results.length === 2;
  $('coverage').textContent = results.some(result => result.error) ? 'A daily download failed. Retry to calculate the comparison.' : `${comparison.matched} of ${days.length} dates have numeric readings ${both ? 'at both stations' : 'at this station'}.`;
  const stats = results.map((result,index) => {
    const box = make('div');
    const {numeric,trace,flagged,missing,unavailable} = comparison.coverage[index];
    const value = comparison.statistic[index];
    const stat = make('span',`${statisticLabel[metric.operation]} on ${both ? 'matched' : 'numeric'} dates · `);
    stat.append(make('b',value === null ? '—' : number.format(value)+' '+metric.unit));
    box.append(make('strong',`${index ? 'B' : 'A'} · ${result.name}`),stat,
      make('small',unavailable ? 'Daily download unavailable' : `${numeric} numeric · ${trace} trace · ${missing} missing${flagged ? ' · '+flagged+' other flagged' : ''}`));
    return box;
  });
  $('matched-stats').replaceChildren(...stats);
  $('share-status').replaceChildren();
  renderRange();
  const choices = $('alternatives');
  choices.replaceChildren();
  const available = comparison.matched ? [] : alternatives(days,results,metric.key);
  choices.hidden = !available.length;
  if (available.length) {
    choices.append(make('p',both ? 'Try a measurement both stations reported on the same dates.' : 'Try a measurement available at this station.','quiet'));
    if (available.some(item=>item.key==='TOTAL_PRECIPITATION')) {
      choices.append(make('p','Total precipitation includes rain and the water equivalent of snow.','quiet'));
    }
    const actions = make('div',undefined,'actions');
    for (const item of available) {
      const button = make('button',item.label+' · '+item.count+(item.count===1?' day':' days'),'secondary');
      button.type = 'button';
      button.addEventListener('click',()=>{
        $('metric').value = item.key;
        saveMetric();
        renderSelectedMetric();
        $('metric').focus();
      });
      actions.append(button);
    }
    choices.append(actions);
  }
  renderPairedTable();
  updateChart();
}

function renderRange() {
  const box = $('range-inspector');
  box.replaceChildren();
  box.hidden = visible.results.length!==2 || !comparison.matched;
  if (box.hidden) return;
  const tally = make('div','','tally');
  showTally(tally,comparison.rows,visible.results.map(r=>r.name));
  box.append(make('h4','Across the full date range'),tally);
  if ($('pair-month').options.length<2) return;

  const metric = selectedMetric();
  const shortcuts = make('div','','actions');
  const groups = extremes(comparison.rows);
  for (const {label,gap,indices} of groups) {
    const unit = metric.differenceUnit || metric.unit;
    const repeat = indices.length>1 ? ' · '+indices.length+' days' : '';
    const button = make('button',label+' in range · '+number.format(gap)+' '+unit+repeat,'secondary');
    button.type = 'button';
    button.onclick = ()=>{
      const current = new URL(location.href);
      const day = current.searchParams.get('day');
      const next = (indices.findIndex(i=>comparison.rows[i].date===day)+1)%indices.length;
      const {date} = comparison.rows[indices[next]];
      $('pair-month').value=$('daily-month').value=date.slice(0,7);
      current.searchParams.set('day',date);
      current.hash='day-comparison';
      history.replaceState(null,'',current);
      renderTable();
      renderPairedTable();
      const answer = $('day-comparison');
      answer.tabIndex=-1;
      answer.focus({preventScroll:true});
      answer.scrollIntoView({block:'nearest'});
    };
    shortcuts.append(button);
  }
  box.append(shortcuts);
  if (groups.some(group=>group.indices.length>1)) box.append(make('p','Choose a tied result again to see its next date.','quiet'));
}

function renderPairedTable() {
  const {results} = visible;
  const metric = selectedMetric();
  const columns = ['Date',...results.map((r,i) => `${i ? 'B' : 'A'} · ${r.name} (${metric.unit})`)];
  if (results.length === 2) columns.push(`A minus B (${metric.differenceUnit || metric.unit})`);
  const thead = make('thead');
  const head = make('tr');
  columns.forEach(label => head.append(Object.assign(make('th',label),{scope:'col'})));
  thead.append(head);
  const body = make('tbody');
  const month = $('pair-month').value;
  const monthRows = comparison.rows.filter(row=>row.date.startsWith(month));
  for (const {date,samples,difference} of monthRows) {
    const row = make('tr');
    row.append(Object.assign(make('th',date),{scope:'row'}));
    samples.forEach(sample => row.append(make('td',sample.text)));
    if (results.length === 2) row.append(make('td',difference === null ? '—' : number.format(difference)));
    body.append(row);
  }
  $('paired').replaceChildren(thead,body);
  const panel = $('day-comparison');
  const url = new URL(location.href);
  const day = url.searchParams.get('day');
  const wanted = monthRows.findIndex(row=>row.date===day);
  const matched = monthRows.filter(row=>row.difference!==null).length;
  panel.hidden = results.length!==2 || !matched;
  panel.replaceChildren();
  if (day && (wanted<0 || panel.hidden)) {
    url.searchParams.delete('day');
    if (panel.hidden) url.hash='';
    history.replaceState(null,'',url);
  }
  if (panel.hidden) return;

  const readout = make('p',undefined,'pair-readout');
  readout.setAttribute('aria-live','polite');
  const controls = make('div',undefined,'day-gaps');
  panel.append(make('p',month+' · '+metric.label+' · '+matched+' of '+monthRows.length+' days compared','quiet'),readout,controls);
  const show = dayControls(controls,{
    rows:monthRows, ids:results.map(r=>r.id), names:results.map(r=>r.name),metric,choose
  });
  function choose(i,save=true) {
    const {date,samples} = monthRows[i];
    const values = samples.map((sample,k)=>results[k].name+' '+sample.text+(sample.value===null ? '' : ' '+metric.unit));
    readout.replaceChildren(make('strong',date),' · '+values.join(' · '));
    for (const row of body.rows) row.classList.toggle('selected-day',row.rowIndex===i+1);
    show(i,save);
  }
  [...body.rows].forEach((row,i)=>{
    const button = make('button',monthRows[i].date,'date-choice');
    button.type = 'button';
    button.onclick = ()=>{choose(i);panel.scrollIntoView({block:'nearest'});};
    row.cells[0].replaceChildren(button);
  });
  choose(wanted<0 ? monthRows.findIndex(row=>row.difference!==null) : wanted,false);
}

function updateChart() {
  const chart = $('chart');
  if ($('results').hidden || !comparison) return;
  const {days,results} = visible;
  const metric = selectedMetric();
  const values = comparison.rows.flatMap(row => row.samples.map(sample => sample.value)).filter(value=>value !== null);
  chart.hidden = values.length === 0;
  chart.setAttribute('aria-label',`${metric.label} in ${metric.unit} by station. Daily values are in the comparison table.`);
  $('chart-detail').textContent = values.length
    ? `${metric.label} (${metric.unit}) · `+results.map((result,index)=>(index?'Orange · ':'Mint · ')+result.name).join(' / ')+'. Gaps mark days without numeric readings.'
    : `No numeric ${metric.label.toLowerCase()} readings for this range.`;
  if (!values.length) return;
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  chart.width = Math.round(width*ratio);
  chart.height = Math.round(height*ratio);
  const ctx = chart.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio,ratio);
  const pad = {left:43,right:14,top:18,bottom:28};
  const low = Math.min(...values);
  const high = Math.max(...values);
  const padding = (high-low)*0.05 || 1;
  const min = metric.unit === '°C' ? low-padding : Math.max(0,low-padding);
  const max = high+padding;
  const x = index => pad.left+(width-pad.left-pad.right)*(days.length===1 ? .5 : index/(days.length-1));
  const y = value => pad.top+(height-pad.top-pad.bottom)*(max-value)/(max-min);
  ctx.font = '12px system-ui';
  ctx.lineWidth = 1;
  ctx.textAlign = 'right';
  for (let i=0;i<=4;i++) {
    const value = min+(max-min)*i/4;
    ctx.strokeStyle = '#405364';
    ctx.beginPath();ctx.moveTo(pad.left,y(value));ctx.lineTo(width-pad.right,y(value));ctx.stroke();
    ctx.fillStyle = '#bacbd9';ctx.fillText(format(value),pad.left-6,y(value)+4);
  }
  ctx.textAlign='left'; ctx.fillText(days[0],pad.left,height-5);
  if (days.length>1) {ctx.textAlign='right';ctx.fillText(days.at(-1),width-pad.right,height-5);}
  results.forEach((result,index)=>{
    ctx.strokeStyle = index ? '#f5bd8c' : '#9de1ce';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = 2;
    ctx.beginPath();
    let previous = false;
    for (const [i,row] of comparison.rows.entries()) {
      const value = row.samples[index].value;
      if (value === null) { previous=false; continue; }
      if (previous) ctx.lineTo(x(i),y(value)); else ctx.moveTo(x(i),y(value));
      ctx.fillRect(x(i)-1.5,y(value)-1.5,3,3);
      previous=true;
    }
    ctx.stroke();
  });
}

function render(days,results) {
  visible = {days,results};
  $('results-title').textContent = 'Station results · '+days[0]+' to '+days.at(-1);
  $('summaries').replaceChildren(...results.map((result,index)=>renderSummary(result,days,index)));
  const months = [...new Set(days.map(date=>date.slice(0,7)))];
  for (const id of ['daily-month','pair-month']) $(id).replaceChildren(...months.map(month=>new Option(month,month)));
  const day = new URL(location.href).searchParams.get('day');
  if (days.includes(day)) $('pair-month').value=$('daily-month').value=day.slice(0,7);
  renderTable();
  $('results').hidden = false;
  $('csv').disabled = !results.some(result=>result.observed.size);
  const measured = results.reduce((total,result)=> total+[...result.observed.values()].filter(row=>fields.some(([key])=>reading(row[key])!==null)).length,0);
  const failed = results.filter(result=>result.error);
  if (failed.length) {
    $('status').textContent = 'Daily download failed for '+failed.map(result=>result.name).join(', ')+'. Retry the comparison. '+(measured ? measured+' station-days have measurements in the completed download.' : '');
    $('csv').disabled = true;
  } else $('status').textContent = measured
    ? measured+' of '+days.length*results.length+' station-days have at least one measurement in the selected fields.'
    : 'No daily measurements were returned. Check station coverage below or choose a different date range.';
  if (!failed.length && measured) {
    const latest = days.findLast(day=>results.some(result=>fields.some(([key])=>observation(result.observed.get(day),key).value!==null)));
    if (latest) $('status').textContent += ' Latest numeric reading across these fields in your selection · '+latest+'.';
  }
  $('paired-csv').disabled = $('csv').disabled;
  renderSelectedMetric();
  if (day && location.hash==='#day-comparison' && !$('day-comparison').hidden) {
    $('day-comparison').scrollIntoView();
  }
}

function renderTable() {
  const {days,results} = visible;
  const cols = ['Date','Station',...fields.map(([,label])=>label)];
  const header = make('thead');
  const headings = make('tr');
  for (const col of cols) headings.append(Object.assign(make('th',col),{scope:'col'}));
  header.append(headings);
  const body = make('tbody');
  for (const day of days.filter(value=>value.startsWith($('daily-month').value))) {
    for (const result of results) {
      const row = make('tr');
      const data = result.observed.get(day) || {};
      const values = [day,result.name,...fields.map(([key])=>result.error ? 'Download failed' : observation(data,key).text)];
      for (const value of values) row.append(make('td',value));
      body.append(row);
    }
  }
  $('observations').replaceChildren(header,body);
}

const dates = () => [$('start').value,$('end').value];
const pickers = ['a','b'].map(side=>stationPicker($('station-'+side),dates,selectionChanged));
const directory = fetch('./data/stations.json',{signal:AbortSignal.timeout(15000)})
  .then(async response=>{
    if (!response.ok) throw new Error('Station directory unavailable');
    const {stations,asOf} = await response.json();
    const rows = stations.map(station);
    $('directory-date').textContent = 'Station directory saved '+asOf+'. Observations are requested live. ';
    return rows;
  }).catch(()=>[]).then(rows=>{pickers.forEach(picker=>picker.load(rows));suggestDates();});

function suggestDates() {
  const box = $('availability');
  $('search-stations').textContent = pickers[1].value.trim() ? 'Compare stations' : 'Show weather';
  $('single').hidden = !pickers[1].value;
  $('swap').hidden = !pickers[1].value;
  const entries = pickers.filter(p=>p.value.trim()).map(p=>p.selection);
  const bounds = stationOverlap(entries);
  const [start,end] = dates();
  box.replaceChildren();
  box.hidden = true;
  if (!bounds || !start || !end) return;
  if (!bounds.length) {
    box.textContent = 'These stations have no shared dates in the saved directory. Try a different station or search one at a time.';
  } else {
    const [first,last] = bounds;
    if (start>=first && end<=last) return;
    const title = entries.length===2 ? 'Shared dates' : 'Station dates';
    box.append(title+' in the saved directory run from '+first+' to '+last+'. You can still check other dates. ');
    const clipped = [start<first?first:start, end>last?last:end];
    if (!rangeProblem(...clipped)) {
      const button = make('button','Trim to listed dates','secondary');
      button.type='button';
      button.onclick = ()=>{setDates(clipped);$('start').focus();};
      box.append(button);
    }
  }
  box.hidden = false;
}

function setDates(range) {
  [$('start').value,$('end').value] = range;
  selectionChanged();
}

for (const period of ['one-day','month','year']) $(period).onclick = ()=>{
  const start = $('start').value;
  if (rangeProblem(start,start)) {
    $('status').textContent='Choose a start date first.';
    $('start').focus();
  } else setDates(shortcutRange(start,period));
};
$('swap').onclick = ()=>{
  const snapshot = pickers.map(p=>[p.selection,p.value]);
  pickers[0].restore(...snapshot[1]);
  pickers[1].restore(...snapshot[0]);
  selectionChanged();
};
$('single').onclick = ()=>{
  pickers[1].set('');
  selectionChanged();
};
$('copy-search').onclick = async ()=>{
  const url = new URL('./',location.href);
  const [a,b] = visible.results;
  url.search = new URLSearchParams({a:a.id,b:b?.id||'',from:visible.days[0],through:visible.days.at(-1),metric:selectedMetric().key});
  url.hash='results';
  try {
    await navigator.clipboard.writeText(url.href);
    $('share-status').textContent='Comparison link copied.';
  } catch {
    $('share-status').replaceChildren(link('Open or copy your comparison link',url));
  }
};

async function compare() {
  stopReplay();
  const a = pickers[0].resolve();
  const b = a ? pickers[1].resolve() : '';

  const from = $('start').value;
  const through = $('end').value;
  suggestDates();
  const problem = !a ? 'Choose a station for A or enter its climate ID.'
    : b === null ? 'Choose a station for B, enter its climate ID or clear the field.'
    : rangeProblem(from,through);
  if (problem) {
    queryController?.abort();
    queryController = null;
    $('results').hidden = true;
    $('status').textContent = problem;
    return;
  }
  queryController?.abort();
  const controller = new AbortController();
  queryController = controller;
  const url = new URL(location.href);
  const jump = url.hash==='#results';
  const origin = document.activeElement;
  const atSearch = $('station-comparison').contains(origin);
  const day = url.searchParams.get('a')===a && url.searchParams.get('b')===b && url.searchParams.get('day');
  url.search = new URLSearchParams({a,b,from,through,metric:selectedMetric().key});
  if (day && day>=from && day<=through && b && a!==b) url.searchParams.set('day',day);
  else if(!jump) url.hash='';
  history.replaceState(null,'',url);
  $('archive-pairs').hidden = true;
  $('canada-link').href='#station-comparison';
  $('canada-link').textContent='Station search';
  $('browse-pairs').hidden = false;
  document.querySelector('.station-jump').hidden = true;
  $('status').textContent = 'Loading station records, daily readings and climate normals…';
  $('results').hidden = true;
  const progress = new Map();
  const results = await Promise.all([...new Set([a,b].filter(Boolean))].map(id=>
    stationResult(id,from,through,controller.signal,count=>{
      if (queryController !== controller) return;
      progress.set($(id===a?'station-a':'station-b').value+' · '+id,count);
      $('status').textContent = 'Reading ECCC daily observations · '+Array.from(progress,([code,n])=>code+' ('+n+')').join(' · ');
    })));
  if (queryController === controller) {
    results.forEach((result,index)=>{
      if (result.name !== result.id) pickers[index].set(result.id,result.name);
      else result.name = $(index?'station-b':'station-a').value;
    });
    render(daysBetween(from,through),results);
    // A saved comparison opens on its numbers. Keep a deep-linked day in view
    // and avoid pulling a visitor back after moving away during a slow request.
    const atDay = location.hash==='#day-comparison' && !$('day-comparison').hidden;
    if (!atDay && (jump || (!url.hash && document.activeElement===origin &&
        (atSearch || origin===document.body) && scrollY<=$('status').offsetTop))) {
      const target = results.some(r=>r.error) ? $('status') : $('results');
      target.scrollIntoView({block:'start'});
      if (atSearch) $('results-title').focus({preventScroll:true});
    }
  }
}

function setExample(a,b,from,through) {
  pickers[0].set(a.trim().toUpperCase());
  pickers[1].set(b.trim().toUpperCase());
  $('start').value = from;
  $('end').value = through;
  compare();
}

async function findNearby() {
  const lat = $('lat').valueAsNumber;
  const lon = $('lon').valueAsNumber;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180) return;
  nearbyController?.abort();
  const controller = new AbortController();
  nearbyController = controller;
  const timer = setTimeout(()=>controller.abort(),20000);
  const box = [Math.max(-180,lon-.35),Math.max(-90,lat-.26),Math.min(180,lon+.35),Math.min(90,lat+.26)];
  $('stations').replaceChildren();
  $('finder-status').textContent = 'Searching nearby climate stations…';
  try {
    const collection = await fetchItems(resource('climate-stations',{bbox:box.join(','),limit:'250'}),controller.signal);
    if (nearbyController !== controller) return;
    const stations = [];
    for (const item of collection.features) {
      const entry = item.properties;
      const point = item.geometry?.coordinates;
      if (entry.DLY_FIRST_DATE && stationId(entry.CLIMATE_IDENTIFIER) && point?.length === 2) {
        stations.push({entry,km:distance(lat,lon,point[1],point[0])});
      }
    }
    const distances = stations.sort((a,b)=>a.km-b.km).slice(0,24);
    $('finder-status').textContent = distances.length
      ? 'Showing '+distances.length+' nearby stations with daily archive dates. Use A or B to fill the comparison.'
      : 'No nearby stations with a listed daily archive were found.';
    for (const {entry,km} of distances) {
      const li = make('li');
      const label = make('div');
      label.append(make('strong',entry.STATION_NAME),make('span',' · '+format(km)+' km · '+dateLabel(entry.DLY_FIRST_DATE)+' to '+dateLabel(entry.DLY_LAST_DATE)));
      const choices = make('div',undefined,'actions');
      for (const side of ['A','B']) {
        const button = make('button','Use '+side,'secondary');
        button.type = 'button';
        button.setAttribute('aria-label','Use '+entry.STATION_NAME+' as station '+side);
        button.addEventListener('click',()=>{
          const field = $('station-'+side.toLowerCase());
          pickers[side==='A'?0:1].set(entry.CLIMATE_IDENTIFIER,entry.STATION_NAME);
          selectionChanged();
          field.focus();
        });
        choices.append(button);
      }
      li.append(label,choices);
      $('stations').append(li);
    }
  } catch (error) {
    if (nearbyController === controller) $('finder-status').textContent = error.name === 'AbortError' ? 'Station search timed out.' : 'Station search unavailable. '+error.message;
  } finally { clearTimeout(timer); }
}

function selectionChanged() {
  suggestDates();
  if (!queryController) return;
  queryController.abort();
  queryController = null;
  $('results').hidden = true;
  $('status').textContent = 'Selection changed. Choose Compare stations to load these dates.';
  const url = new URL(location.href);
  for (const key of ['a','b','from','through','metric','day']) url.searchParams.delete(key);
  url.hash='';
  history.replaceState(null,'',url);
}
$('compare').addEventListener('input',selectionChanged);
$('recent').addEventListener('click',()=>{
  [$('start').value,$('end').value] = previousMonth();
  $('compare').requestSubmit();
});
$('compare').addEventListener('submit',async event=>{
  event.preventDefault();
  if (pickers.some(picker=>picker.needsNames())) await directory;
  compare();
});
$('nearby').addEventListener('submit',event=>{event.preventDefault();findNearby();});
$('example').addEventListener('click',()=>setExample('1104570','8202251','2026-08-31','2026-09-18'));
$('historical').addEventListener('click',()=>setExample('8202250','1108447','2009-07-25','2009-08-02'));
for (const button of document.querySelectorAll('[data-point]')) {
  button.addEventListener('click',()=>{
    [$('lat').value,$('lon').value] = button.dataset.point.split(',');
    findNearby();
  });
}
$('daily-month').addEventListener('change',renderTable);
$('pair-month').addEventListener('change',renderPairedTable);
$('metric').addEventListener('change',()=>{saveMetric();renderSelectedMetric();});
$('full-year').addEventListener('click',()=>setExample('1104570','8202251','2024-01-01','2024-12-31'));
function downloadCsv(content,filename) {
  const url = URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));
  const download = make('a');
  download.href = url;
  download.download = filename;
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('csv').addEventListener('click',()=>downloadCsv(csvFor(visible.days,visible.results),'weather-archive-'+visible.days[0]+'.csv'));
$('paired-csv').addEventListener('click',()=>{
  const metric = selectedMetric();
  downloadCsv(comparisonCsv(comparison,visible.results,metric),'weather-'+metric.key.toLowerCase()+'-'+visible.days[0]+'.csv');
});
if ('ResizeObserver' in window) new ResizeObserver(updateChart).observe($('chart').parentElement);
document.querySelector('.change-stations').onclick = event => {
  event.preventDefault();
  $('station-comparison').scrollIntoView({block:'start'});
  $('station-a').focus({preventScroll:true});
};
const parameters = new URLSearchParams(location.search);
// Shareable example URLs without a hash should also lead with the selected pair.
if (!parameters.has('a') && !location.hash &&
    [...$('pair-choice').options].some(o=>o.value===parameters.get('example'))) {
  $('station-comparison').before($('archive-pairs'));
}
if (metrics.some(metric => metric.key === parameters.get('metric'))) $('metric').value = parameters.get('metric');
if (parameters.has('a')) {
  setExample(parameters.get('a'),parameters.get('b')||'',parameters.get('from')||'',parameters.get('through')||'');
}
