const dayMs = 86_400_000;
const climate = new URL('https://api.weather.gc.ca/collections/');
// Source fields and units follow the ECCC climate-daily collection.
export const metrics = [
  {key:'MEAN_TEMPERATURE', label:'Mean temperature', unit:'°C', operation:'mean'},
  {key:'MIN_TEMPERATURE', label:'Minimum temperature', unit:'°C', operation:'min'},
  {key:'MAX_TEMPERATURE', label:'Maximum temperature', unit:'°C', operation:'max'},
  {key:'TOTAL_PRECIPITATION', label:'Total precipitation', unit:'mm', operation:'sum'},
  {key:'TOTAL_RAIN', label:'Rainfall', unit:'mm', operation:'sum'},
  {key:'TOTAL_SNOW', label:'Snowfall', unit:'cm', operation:'sum'},
  {key:'SNOW_ON_GROUND', label:'Snow on the ground', unit:'cm', operation:'mean'},
  {key:'SPEED_MAX_GUST', label:'Maximum wind gust', unit:'km/h', operation:'max'},
  {key:'MIN_REL_HUMIDITY', label:'Minimum relative humidity', unit:'%', differenceUnit:'percentage points', operation:'min'},
];
export const fields = metrics.map(({key,label,unit}) => [key, `${label} (${unit})`]);
export const number = new Intl.NumberFormat('en-CA',{maximumFractionDigits:2});
export function observation(row, key) {
  const value = reading(row?.[key]);
  const flag = row?.[key+'_FLAG'] || '';
  if (flag === 'T') return {kind:'trace',text:'Trace',value:null};
  if (value === null || flag === 'M') return {kind:'missing',text:flag ? `— [${flag}]` : '—',value:null};
  const text = number.format(value) + (flag ? ` [${flag}]` : '');
  return flag && flag !== 'E' ? {kind:'flagged',text,value:null} : {kind:'numeric',text,value};
}

export function compareMetric(days, results, metric) {
  const values = results.map(() => []);
  const coverage = results.map(() => ({numeric:0,trace:0,flagged:0,missing:0,unavailable:0}));
  const rows = days.map(date => {
    const samples = results.map(({observed,error}, index) => {
      const sample = error ? {kind:'unavailable',text:'Download failed',value:null} : observation(observed.get(date), metric.key);
      coverage[index][sample.kind]++;
      return sample;
    });
    const matched = samples.every(sample => sample.value !== null);
    if (matched) samples.forEach((sample,index) => values[index].push(sample.value));
    const difference = matched && samples.length === 2 ? samples[0].value - samples[1].value : null;
    return {date, samples, difference};
  });
  const statistic = values.map(series => {
    if (!series.length) return null;
    if (metric.operation === 'min') return Math.min(...series);
    if (metric.operation === 'max') return Math.max(...series);
    const sum = series.reduce((a,b) => a+b,0);
    return metric.operation === 'mean' ? sum/series.length : sum;
  });
  return {coverage,rows,matched:values[0]?.length || 0,statistic};
}

export const statisticLabel = {mean:'Average',sum:'Measured total',max:'Highest',min:'Lowest'};

export function previousMonth(today = new Date()) {
  const year = today.getFullYear(), month = today.getMonth();
  const date = (m,d) => new Date(Date.UTC(year,m,d)).toISOString().slice(0,10);
  return [date(month-1,1),date(month,0)];
}

// Offer only measurements with usable readings on the same dates. Prefer
// total precipitation when rainfall or snowfall is recorded inconsistently.
export function alternatives(days,results,key) {
  if (!results.length || results.some(result => result.error)) return [];
  const wet = ['TOTAL_RAIN','TOTAL_SNOW'].includes(key);
  return metrics.filter(metric=>metric.key!==key).map(metric=>({
    ...metric, count:days.reduce((sum,day)=>sum+Number(results.every(result=>
      observation(result.observed.get(day),metric.key).value!==null)),0)
  })).filter(metric=>metric.count>0).sort((a,b)=>
    (wet ? Number(b.key==='TOTAL_PRECIPITATION')-Number(a.key==='TOTAL_PRECIPITATION') : 0) || b.count-a.count
  ).slice(0,3);
}

export const stationId = value => /^[A-Z0-9]{7}$/.test(value);
export function rangeProblem(from, through) {
  const start = new Date(from);
  const end = new Date(through);
  const valid = (date, value) => /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
  if (!valid(start, from) || !valid(end, through)) return 'Choose a valid start date and end date.';
  if (end < start) return 'The end date must fall on or after the start date.';
  const limit = new Date(start);
  limit.setUTCFullYear(limit.getUTCFullYear() + 30);
  if (end >= limit) return 'Choose up to 30 years per comparison. You can download consecutive ranges as CSV.';
  return '';
}

export const validRange = (from, through) => !rangeProblem(from, through);

export async function collectDailyPages(firstUrl, fetchPage, progress = () => {}) {
  let url = new URL(firstUrl);
  const seen = new Set();
  const rows = [];
  for (;;) {
    if (seen.has(url.href)) throw new Error('ECCC repeated a page of daily observations.');
    seen.add(url.href);
    const page = await fetchPage(url);
    rows.push(...page.features);
    progress(rows.length);
    const next = page.links?.find(link => link.rel === 'next');
    if (!next) {
      if (Number.isSafeInteger(page.numberMatched) && rows.length < page.numberMatched)
        throw new Error('ECCC ended the download before all daily observations arrived.');
      return rows;
    }
    const upcoming = new URL(next.href, url);
    if (upcoming.origin !== climate.origin || upcoming.pathname !== url.pathname)
      throw new Error('ECCC returned an unexpected daily observations link.');
    upcoming.searchParams.set('f', 'json');
    url = upcoming;
  }
}

export function daysBetween(from, through) {
  if (!validRange(from, through)) return [];
  return Array.from({length: (Date.parse(through) - Date.parse(from)) / dayMs + 1},
    (_, index) => new Date(Date.parse(from) + index * dayMs).toISOString().slice(0, 10));
}

export function resource(collection, parameters) {
  const url = new URL(collection + '/items', climate);
  url.search = new URLSearchParams({f:'json', ...parameters}).toString();
  return url;
}

export function distance(lat, lon, targetLat, targetLon) {
  const rad = degree => degree * Math.PI / 180;
  const a = Math.sin(rad(targetLat - lat) / 2) ** 2 +
    Math.cos(rad(lat)) * Math.cos(rad(targetLat)) * Math.sin(rad(targetLon - lon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export const reading = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function aggregate(rows, key, reduce, initial) {
  const values = rows.map(row => reading(row?.[key])).filter(value => value !== null);
  return {count: values.length, value: values.length ? values.reduce(reduce, initial) : null};
}

function encodeCsv(lines) {
  const escape = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
  return lines.map(row => row.map(escape).join(',')).join('\r\n') + '\r\n';
}

export function csvFor(days, results) {
  // Keep the original six columns and their flags in order for saved CSV imports.
  const keys = ['MEAN_TEMPERATURE','MIN_TEMPERATURE','MAX_TEMPERATURE','TOTAL_PRECIPITATION','TOTAL_SNOW','SPEED_MAX_GUST','TOTAL_RAIN','SNOW_ON_GROUND','MIN_REL_HUMIDITY'];
  const lines = [['station_id','station_name','date',...keys.flatMap(key=>[key,key+'_FLAG'])]];
  for (const result of results) {
    for (const day of days) {
      const record = result.observed.get(day) || {};
      lines.push([result.id,result.name,day,...keys.flatMap(key=>[reading(record[key]),record[key+'_FLAG']])]);
    }
  }
  return encodeCsv(lines);
}

export function comparisonCsv(comparison,results,metric) {
  const columns = ['date'];
  for (const result of results) columns.push(`${result.id} ${metric.key} (${metric.unit})`,`${result.id} source flag`);
  if (results.length === 2) columns.push(`A minus B (${metric.differenceUnit || metric.unit})`);
  const lines = comparison.rows.map(({date,difference}) => {
    const cells = [date];
    for (const {observed} of results) {
      const row = observed.get(date);
      cells.push(reading(row?.[metric.key]),row?.[metric.key+'_FLAG']);
    }
    if (results.length === 2) cells.push(difference === null ? '' : Number(difference.toFixed(6)));
    return cells;
  });
  return encodeCsv([columns,...lines]);
}

// Build only from the selected station and a published matched hour.
// A neighbouring station with the same or a similar name is never a substitute.
export function savedForecastDays(index, id, days) {
  const station=index?.stations?.[id];
  if (index?.schema!==1 || !/^[A-Z0-9]{7}$/.test(id) ||
      !/^[a-z]+$/.test(station?.station || '') || !station?.zone || !station.days) return [];
  let clock;
  try {
    clock=new Intl.DateTimeFormat('en-CA',{timeZone:station.zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  } catch {return [];}
  const matches=[];
  for(const day of days) {
    const pair=station.days[day];
    if(!Array.isArray(pair) || pair.length!==2) continue;
    const [capture,valid]=pair;
    if(!(Date.parse(capture)<Date.parse(valid) && Date.parse(valid)<=Date.parse(index.checked))) continue;
    const parts=Object.fromEntries(clock.formatToParts(new Date(valid)).map(p=>[p.type,p.value]));
    if(day!==[parts.year,parts.month,parts.day].join('-')) continue;
    const url='https://coolcode.ca/forecastreceipt/?'+new URLSearchParams({
      station:station.station,climate:id,provider:'noaa-gfs',on:day
    })+'#hour-panel';
    matches.push({day,clock:parts.hour+':'+parts.minute,url});
  }
  return matches;
}
