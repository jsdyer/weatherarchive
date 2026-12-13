import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {rank} from '../climate/matches/model.mjs';
import {coordinates,grid,readBand,years,extreme} from '../climate/history/model.mjs';
import {classify,summarize,sharedWeather} from '../climate/sap/model.mjs';

const load=path=>JSON.parse(readFileSync('climate/'+path));
test('Month rankings can shift the candidate month, retain one row per station, and respect fixed matches',()=>{
  const a={name:'a',region:'BC',pos:[50,-120],t:Array(12).fill(9),p:Array(12).fill(10)};
  const b={...a,name:'b',t:[1,9,8,7,5,9,9,9,9,9,9,9]};
  const opts={season:'January',metric:'both'};
  const any=rank([a,b],a,opts);
  assert.equal(any.length,1);
  assert.equal(any[0].matchedMonth,1);
  assert.equal(any[0].t.mean,0);
  assert.equal(rank([a,b],a,{...opts,target:'same'})[0].t.mean,8);
  assert.equal(rank([a,b],a,{...opts,target:'March'})[0].t.mean,1);
  assert.throws(()=>rank([a,b],a,{...opts,target:'not in year'}));
});
test('NASA grid includes all latitudes, wraps the dateline, and preserves zero and missing values',()=>{
  const meta=load('history/index.json');
  for(let i=0;i<90;i++)assert.equal(statSync('climate/history/bands/'+i+'.bin').size,360*meta.months);
  assert.equal(grid(coordinates('90, 180')).row,89);
  assert.equal(grid(coordinates('-90,-180')).row,0);
  assert.equal(grid(coordinates('90,180')).col,0);
  assert.equal(grid(coordinates('49.2, -123.1')).centre,'49°, -123°');
  assert.equal(coordinates('91,5'),null);
  const field=new Int16Array(180);field[0]=32767;
  assert.deepEqual(readBand(field.buffer,{lat:-89,lon:-179},1),[null]);
  assert.deepEqual(readBand(field.buffer,{lat:-89,lon:-177},1),[0]);
  assert.throws(()=>readBand(field.buffer,{lat:-89,lon:-177},2));
  assert.deepEqual(years([...Array(12).fill(2),null,1],1880,1881,0),[2,null]);
  assert.deepEqual(years([...Array(12).fill(2),null,1],1880,1881,2),[2,1]);
  assert.equal(extreme([null,-5,-1,null]),2);
  assert.equal(extreme([null],-1),-1);
});
test('ECCC missing, trace, estimates, zero boundary and leap-day streaks',()=>{
  assert.equal(classify(['d',-1,0]).kind,'frozen');
  assert.equal(classify(['d',0,1]).kind,'mild');
  assert.equal(classify(['d',-1,3,'E']).kind,'cross');
  for(const flag of ['M','T','X'])assert.equal(classify(['d',-1,2,flag]).kind,'missing');
  const days=['2024-02-26','2024-02-28','2024-02-29','2024-03-01'];
  const s=summarize(new Map(days.map(d=>[d,[d,-1,1]])),2024);
  assert.equal(s.longest,3);assert.equal(s.count,4);
  assert.equal(s.days.length,152);assert.equal(s.start,'2024-02-28');
  for(const station of ['7028123','6106001','8101505','8202251','1102912','701S001']){
    const {id,first,last,days}=load('sap/'+station+'.json');
    assert.equal(id,station);
    assert.equal(last-first,11);
    assert.equal(days.length,new Set(days.map(d=>d[0])).size);
    assert.ok(days.length>1500);
  }
});

test('two-station counts match calendar days and exclude unusable dates at either station',()=>{
 const a={days:[['a',-3,4],['b',-2,1],['c',-5,0],['d',-3,1],['e',-1,1],['f',null,3]].map(classify)};
 const b={days:[['f',-3,3],['d',-5,1,null,'M'],['c',-5,4],['a',-3,5],['b',3,4]].map(classify)};
 assert.deepEqual(sharedWeather(a,b),{usable:3,left:2,right:2,both:1});
 assert.deepEqual(sharedWeather(a,{days:[]}),{usable:0,left:0,right:0,both:0});
});
