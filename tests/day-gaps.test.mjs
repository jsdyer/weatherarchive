import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {daylight,extremes} from '../comparisons/day-gaps.mjs';
import {compareMetric,daysBetween,metrics} from '../model.mjs';

const load = path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const examples = load('../data/station-examples.json').examples;
test('daily gap shortcuts skip missing observations and group tied magnitudes including zero',()=>{
  const rank = (...values)=>extremes(values.map(difference=>({difference})));
  assert.deepEqual(rank(null,NaN),[]);
  assert.deepEqual(rank(null,0)[0].indices,[1]);
  assert.deepEqual(rank(null,0.3-0.2,-0.1,0,0).map(x=>x.indices),[[1,2],[3,4]]);
  assert.deepEqual(rank(4,null,-4).map(x=>x.indices),[[0,2]]);
});

test('saved gaps use numeric pairs on matching days and the correct source flags',()=>{
  const expected = [[23,27,1],[13,33,4],[20,42.2,0],[14,7.2,0]];
  examples.forEach(({start,end,stations,metric},i)=>{
    const results = stations.map(({days})=>({observed:new Map(days.map(([day,value,flag])=>
      [day,{[metric]:value,[metric+'_FLAG']:flag}]))}));
    const {matched,rows} = compareMetric(daysBetween(start,end),results,metrics.find(m=>m.key===metric));
    const spans = extremes(rows);
    assert.deepEqual([matched,...spans.map(g=>g.gap)],expected[i]);
    if (!i) assert.deepEqual(spans.map(g=>rows[g.indices[0]].date),['2007-02-01','2007-02-19']);
  });
});

test('saved pairs hand off known city centres in station order and the same local date',()=>{
  const places = new Map(load('../climate/cities/places.json').map(row=>[row[0],row[1]]));
  for(const {stations,start} of examples) {
    const url = new URL(daylight(stations.map(s=>s.id),start));
    assert.equal(url.origin+url.pathname,'https://coolcode.ca/sunledger/daylight/');
    assert.equal(url.searchParams.get('day'),start);
    assert.deepEqual(['a','b'].map(k=>places.get(Number(url.searchParams.get(k)))),stations.map(s=>s.city.replace('’',"'")));
  }
  assert.equal(daylight(['unknown','2204100'],'2007-02-01'),null);
  assert.equal(daylight(['8202251','8202250'],'2007-02-01'),null);
});
