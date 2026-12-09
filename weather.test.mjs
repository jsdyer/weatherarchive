import test from 'node:test';
import assert from 'node:assert/strict';
import {collectDailyPages,daysBetween,rangeProblem,resource} from './model.mjs';

test('long comparisons include leap days and both endpoints',()=>{
  assert.equal(daysBetween('2024-01-01','2024-12-31').length,366);
  assert.equal(rangeProblem('1991-01-01','2020-12-31'),'');
  assert.match(rangeProblem('1991-01-01','2021-01-01'),/30 years/);
  assert.match(rangeProblem('2024-02-30','2024-03-01'),/valid/);
  assert.match(rangeProblem('2024-03-02','2024-03-01'),/end date/);
});
const first=resource('climate-daily',{datetime:'2024-01-01/2025-12-31',limit:500});
test('follows ECCC continuation URLs in JSON and preserves progress',async()=>{
  const progress=[];
  const rows=await collectDailyPages(first,async url=>url.searchParams.has('offset')
    ? (assert.equal(url.searchParams.get('f'),'json'),{features:['second'],numberMatched:2})
    : {features:['first'],numberMatched:2,links:[{rel:'next',href:'?offset=1'}]},n=>progress.push(n));
  assert.deepEqual(rows,['first','second']);
  assert.deepEqual(progress,[1,2]);
});
test('does not misreport an incomplete or failed page as missing weather',async()=>{
  await assert.rejects(collectDailyPages(first,async()=>({features:[],numberMatched:2})),/before all/);
  await assert.rejects(collectDailyPages(first,async()=>({features:[],links:[{rel:'next',href:first.href}]})),/repeated/);
  await assert.rejects(collectDailyPages(first,async()=>{throw new Error('HTTP 503')}),/503/);
});

import {metrics,observation,compareMetric,csvFor,comparisonCsv} from './model.mjs';
import {readFileSync} from 'node:fs';

const rain = metrics.find(metric => metric.key === 'TOTAL_RAIN');
test('distinguishes a measured zero, trace, estimate and flagged or missing value', () => {
  assert.equal(observation({TOTAL_RAIN:0},rain.key).text,'0');
  for (const value of [0,null]) assert.deepEqual(observation({TOTAL_RAIN:value,TOTAL_RAIN_FLAG:'T'},rain.key),{kind:'trace',text:'Trace',value:null});
  assert.equal(observation({TOTAL_RAIN:0,TOTAL_RAIN_FLAG:'M'},rain.key).value,null);
  assert.equal(observation({TOTAL_RAIN:0.2,TOTAL_RAIN_FLAG:'E'},rain.key).value,0.2);
  assert.equal(observation({TOTAL_RAIN:0.2,TOTAL_RAIN_FLAG:'L'},rain.key).kind,'flagged');
  assert.equal(observation(undefined,rain.key).kind,'missing');
});

test('uses the same local dates for both station statistics and the daily difference', () => {
  const days = daysBetween('2024-02-27','2024-03-01');
  const results = [
    {id:'A', name:'Station A',observed:new Map([[days[0],{TOTAL_RAIN:7}], [days[1],{TOTAL_RAIN:3}],[days[2],{TOTAL_RAIN:0,TOTAL_RAIN_FLAG:'T'}]])},
    {id:'B', name:'Station B',observed:new Map([[days[3],{TOTAL_RAIN:9}], [days[2],{TOTAL_RAIN:6}], [days[1],{TOTAL_RAIN:1,TOTAL_RAIN_FLAG:'E'}]])},
  ];
  const pair = compareMetric(days,results,rain);
  assert.deepEqual(pair.statistic,[3,1]);assert.equal(pair.matched,1);
  assert.deepEqual(pair.rows.map(row=>row.difference),[null,2,null,null]);
  assert.deepEqual(pair.coverage[0],{numeric:2,trace:1,flagged:0,missing:1,unavailable:0});
  assert.equal(compareMetric(days,[results[0]],rain).statistic[0],10);
  assert.deepEqual(compareMetric(days,results,metrics[0]).statistic,[null,null]);
  const failed = compareMetric(days,[results[0],{...results[1],error:'HTTP 503'}],rain);
  assert.equal(failed.coverage[1].unavailable,days.length);
  assert.equal(failed.coverage[1].missing,0);
  const pairedCsv = comparisonCsv(pair,results,rain);
  assert.match(pairedCsv,/"2024-02-29","0","T","6","",""/);
  assert.match(pairedCsv,/"2024-02-28","3","","1","E","2"/);
  const csv = csvFor(days,results);
  assert.match(csv,/"TOTAL_RAIN","TOTAL_RAIN_FLAG"/);assert.match(csv,/"0","T"/);
});

test('ECCC historical examples reproduce matched days, depth averages, gust maxima and measured totals', () => {
  const {examples} = JSON.parse(readFileSync(new URL('./data/station-examples.json',import.meta.url),'utf8'));
  const expected = {'SNOW_ON_GROUND':[23,32.26,43.65],'SPEED_MAX_GUST':[13,60,66],'TOTAL_RAIN':[20,88.5,216.4],'TOTAL_SNOW':[14,26.8,21]};
  for (const e of examples) {
    const metric = metrics.find(m=>m.key===e.metric);
    const results = e.stations.map(s=>({observed:new Map(s.days.map(([date,value,flag])=>[date,{[metric.key]:value,[metric.key+'_FLAG']:flag}]))}));
    const model = compareMetric(daysBetween(e.start,e.end),results,metric);
    assert.deepEqual([model.matched,...model.statistic.map(n=>+n.toFixed(2))],expected[e.metric]);
    const html=readFileSync(new URL(`./comparisons/${e.slug}/index.html`,import.meta.url),'utf8');
    assert.ok(html.includes(`metric=${e.metric}`));assert.ok(html.includes('rel="canonical"'));
  }
});

import {summary as groundhogSummary} from './scripts/groundhog-pages.mjs';
test('a leap-year groundhog window excludes February 2 and counts flags per measure',()=>{
  const r={year:2020,from:'2020-02-03',through:'2020-03-15',days:[
    ['2020-02-03',0,null,-1,null,-2,null,0,'T'],['2020-02-29',2,'E',1,null,-1,null,5,null]
  ]};
  const output=groundhogSummary(r,['MAX_TEMPERATURE','MEAN_TEMPERATURE','MIN_TEMPERATURE','SNOW_ON_GROUND']);
  assert.equal(output.days.length,42);assert.equal(output.days.at(-1)[0],'2020-03-15');
  assert.deepEqual(output.counts,[{hit:1,valid:2},{hit:1,valid:2},{hit:2,valid:2},{hit:1,valid:1}]);
});

import {previousMonth,alternatives} from './model.mjs';
test('previous calendar month honors local date, year rollover and leap days',()=>{
  assert.deepEqual(previousMonth(new Date(2026,0,1)),['2025-12-01','2025-12-31']);
  assert.deepEqual(previousMonth(new Date(2024,2,31)),['2024-02-01','2024-02-29']);
});
test('alternative measurements use shared numeric dates, retain zero and exclude trace and failed downloads',()=>{
  const a = {observed:new Map([['a',{TOTAL_PRECIPITATION:0,MAX_TEMPERATURE:2,TOTAL_RAIN:1}],['b',{MAX_TEMPERATURE:3,TOTAL_PRECIPITATION:0}]])};
  const b = {observed:new Map([['a',{TOTAL_PRECIPITATION:1,MAX_TEMPERATURE:3,TOTAL_RAIN:1}],['b',{MAX_TEMPERATURE:0,TOTAL_PRECIPITATION:0,TOTAL_PRECIPITATION_FLAG:'T'}]])};
  assert.deepEqual(alternatives(['a','b'],[a,b],'TOTAL_RAIN').map(m=>[m.key,m.count]),[['TOTAL_PRECIPITATION',1],['MAX_TEMPERATURE',2]]);
  assert.deepEqual(alternatives(['a','b'],[a,{...b,error:'Unavailable'}],'TOTAL_RAIN'),[]);
});

import {station,matches} from './stations.mjs';
test('daily station search distinguishes records by dates and supports names, province and climate IDs',()=>{
  const directory = JSON.parse(readFileSync(new URL('./data/stations.json',import.meta.url),'utf8'));
  assert.match(directory.asOf,/^\d{4}-\d{2}-\d{2}$/);
  const rows = directory.stations.map(station);
  assert.equal(new Set(rows.map(row=>row.id)).size,rows.length);
  const find = (query,year=2024)=>matches(rows,query,year+'-01-01',year+'-12-31');
  assert.equal(find('Halifax Stanfield',2009)[0].id,'8202250');
  assert.equal(find('halifax airport NS',2016)[0].id,'8202251');
  assert.deepEqual(find("St. John’s NL"),find('st johns nl'));
  assert.ok(find('st johns nl').some(row=>row.id==='8403505'));
  assert.deepEqual(find('Montréal QC'),find('montreal qc'));
  assert.ok(find('montreal qc').length);
  assert.equal(find('502s001')[0].id,'502S001');
  assert.equal(find('not a station').length,0);
});

import {read as onDate,days as monthDays,stats as dateStats,decode as dateRows} from './christmas/model.mjs';
test('same calendar day respects leap dates, the two centimetre boundary, estimates and unavailable depths',()=>{
 assert.equal(monthDays(2,1900),28);assert.equal(monthDays(2,2000),29);
 const rows={1990:[[2,'E']],1991:[[0,null]],1992:[[0,'T']],1993:[[null,'M']]};
 assert.match(dateStats(rows,0),/1 of 3/);assert.equal(onDate(undefined,0).colour,'blank');
 assert.throws(()=>dateRows({numberMatched:1,features:[]},'x',12,25));
});
