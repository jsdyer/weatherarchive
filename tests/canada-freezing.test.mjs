import test from 'node:test';
import assert from 'node:assert/strict';
import {indexLocations,search,series,nearest} from '../climate/freezing/ca/model.mjs';

const list=indexLocations([
  ['ABCDE','Fort Langley','BC',50,-121,100,200],
  ['EHTWR','Québec','QC',46.8,-71.2,683,683],
  ['TESTS','Québec','QC',48,-74,0,0],
  ['ABEFS',"St. John's",'NL',47,-53,5,683]
]);
test('place lookup accepts folded accents, punctuation, IDs and pending namesakes',()=>{
  assert.deepEqual(search(list,'Quebec, QC').map(p=>p.id),['EHTWR','TESTS']);
  assert.equal(search(list,'st john’s')[0].id,'ABEFS');
  assert.equal(search(list,'tests')[0].id,'TESTS');
  assert.equal(search(list,'British Columbia')[0].id,'ABCDE');
  assert.equal(search(list,'Fort BC')[0].id,'ABCDE');
  assert.equal(search(list,'Québec')[1].available,0);
});
test('paired years exclude gaps and retain zeros and unpaired values',()=>{
  const a=[], b=[];
  a[0]=0;b[0]=2;a[12]=2;b[12]=null;a[24]=6;b[24]=10;
  const january=series(a,b,1);
  assert.equal(january.rows[0].year,1970);
  assert.equal(january.rows[1].x,2);
  assert.equal(january.paired.length,2);
  assert.deepEqual([january.x,january.y],[3,6]);
  assert.equal(january.biggest.year,1972);
  assert.equal(series(null,b,1).paired.length,0);
  assert.equal(series(a,b,2).x,null);
});
test('study ends at November 2026',()=>{
  const a=Array(683).fill(0);
  assert.equal(series(a,a,11).paired.at(-1).year,2026);
  assert.equal(series(a,a,12).paired.at(-1).year,2025);
  assert.equal(series(a,a,12).rows.length,56);
});
test('pending point suggests another community with counts and excludes the other selection',()=>{
  const match=nearest(list,list[2],'ABCDE');
  assert.equal(match.place.id,'EHTWR');
  assert.ok(match.km>200 && match.km<300);
  assert.equal(nearest(list,list[2],'EHTWR').place.id,'ABEFS');
});
