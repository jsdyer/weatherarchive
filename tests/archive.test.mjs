import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tally} from '../comparisons/day-gaps.mjs';
import {shortcutRange,stationOverlap} from '../stations.mjs';

test('tallies count higher dates and rounded ties on numeric pairs only',()=>{
  const rows = [null,0,1,-1,NaN,Infinity,-10,0.3-0.2-0.1].map(difference=>({difference}));
  assert.deepEqual(tally(rows),[1,2,2]);
  assert.deepEqual(tally([]),[0,0,0]);
});

test('the directory distinguishes unavailable bounds from non-overlapping stations',()=>{
  const a = {first:'1980-03-11',last:'2003-01-02'};
  const b = {first:'2003-01-02',last:'2023-12-12'};
  assert.deepEqual(stationOverlap([a,b]),['2003-01-02','2003-01-02']);
  assert.deepEqual(stationOverlap([b]),[b.first,b.last]);
  assert.deepEqual(stationOverlap([b,{...a,last:'2003-01-01'}]),[]);
  assert.equal(stationOverlap([a,null]),null);
  assert.equal(stationOverlap([{id:'not-in-directory'}]),null);
});

test('date shortcuts respect leap years and December boundaries in archive dates',()=>{
  assert.deepEqual(shortcutRange('2024-02-23','month'),['2024-02-01','2024-02-29']);
  assert.deepEqual(shortcutRange('1900-02-01','month'),['1900-02-01','1900-02-28']);
  assert.deepEqual(shortcutRange('2020-12-31','month'),['2020-12-01','2020-12-31']);
  assert.deepEqual(shortcutRange('2020-02-29','year'),['2020-01-01','2020-12-31']);
  assert.deepEqual(shortcutRange('2001-07-12','one-day'),['2001-07-12','2001-07-12']);
});
