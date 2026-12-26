import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fit, sample, source, yearDates, calendar, patternCsv} from '../yarn-weather/planner.mjs';

const series=JSON.parse(readFileSync(new URL('../yarn-weather/1995.json',import.meta.url),'utf8'));
const weights=sample.map(c=>c[2]);
const breaks=[0,10,20,30];

test('the saved Toronto year fits after moving 76 rows, with the first shortage on September 16',()=>{
  const t=series['6158350'].highs;
  const r=fit(t,weights,2,breaks);
  assert.equal(yearDates(1995)[r.shortage],'1995-09-16');
  assert.equal(t[r.shortage],22.9);
  assert.equal(sample[r.original[r.shortage]][0],'Honey');
  assert.equal(r.changes,76);
  assert.deepEqual(r.counts,[75,60,100,95,35]);
  assert.deepEqual(r.used,[57,102,87,107,12]);
  assert.deepEqual(r.starts,[1.7,7.6,18.9,27.5]);
});
test('all saved years preserve ties and calendar order, or report gaps',()=>{
  assert.equal(Object.keys(series).length,17);
  let complete=0;
  for(const {highs} of Object.values(series)){
    assert.equal(highs.length,365);
    const r=fit(highs,weights,2,breaks);
    if(highs.includes(null)){
      assert.equal(r.missing,highs.filter(t=>t===null).length);
      assert.equal(r.fitted,undefined);
      assert.equal(r.original[highs.indexOf(null)],null);
      continue;
    }
    complete++;
    assert.equal(r.fitted.length,365);
    assert.equal(r.changes,r.original.filter((c,i)=>r.fitted[i]!==c).length);
    assert.ok(r.counts.every((count,c)=>count>0&&count<=r.limits[c]));
    for(const [i,t] of highs.entries())assert.equal(r.fitted[i],r.starts.filter(s=>t>=s).length);
  }
  assert.equal(complete,13);
});
test('only whole rows count, colours may not split tied readings, and lower bounds are inclusive',()=>{
  assert.deepEqual(fit([-1,0,1],[0.1,0.2],0.1,[0]).original,[0,1,1]);
  assert.equal(fit([-1,0,1],[0.1,0.2],0.1,[0]).changes,0);
  assert.match(fit([1,1,1,2],[2,2],1,[2]).error,/equal highs/);
  assert.match(fit([1,2,3],[1.5,1.5],1,[2]).error,/Short by 1 whole row/);
  assert.match(fit([1,2],[2,2],0,[1]).error,/positive/);
  assert.match(fit([1,2,3],[2,2,2],1,[2,2]).error,/increasing/);
});
test('minimal changes agree with all possible three-colour partitions for small years',()=>{
  const t=[4,4,0,1,0,2,3,2,2];
  for(let a=1;a<9;a++)for(let b=1;b<9;b++){
    const grams=[a,b,4];
    const r=fit(t,grams,1,[1,4]);
    let min=Infinity;
    for(let i=1;i<4;i++)for(let j=i+1;j<=4;j++){
      const candidate=t.map(v=>v<i?0:v<j?1:2);
      if(grams.every((cap,c)=>candidate.filter(x=>x===c).length<=cap))
        min=Math.min(min,candidate.filter((x,i)=>x!==r.original[i]).length);
    }
    assert.equal(r.changes??Infinity,min);
  }
});
test('daily source excludes estimates and nearby stations, respects leap day and rejects duplicate records',()=>{
  const id='8202251';
  assert.equal(source(id,2024).searchParams.get('datetime'),'2024-01-01/2024-12-31');
  const row=(d,v,f='',station=id)=>({properties:{CLIMATE_IDENTIFIER:station,LOCAL_DATE:d+' 00:00:00',MAX_TEMPERATURE:v,MAX_TEMPERATURE_FLAG:f}});
  const t=calendar([row('2024-02-28',-2,'E'),row('2024-02-29',0),row('2024-03-01',5,'','8202250')],id,2024);
  assert.equal(t.length,366);
  assert.deepEqual(t.slice(58,61),[null,0,null]);
  const same=row('2024-02-29',0);
  assert.throws(()=>calendar([same,same],id,2024),/Repeated/);
});
test('pattern CSV preserves numeric negative temperatures, quoted names and literal formula-like yarn labels',()=>{
  const csv=patternCsv('6158350',['1995-01-01','1995-01-02'],[-3,0],[['=red','#000000'],['blue,"sky"','#fff']],[0,1],2);
  assert.ok(csv.includes('"-3","A","\'=red"'));
  assert.ok(csv.includes('"blue,""sky"""'));
});
