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
test('winter uses December through February and never invents the preceding December',()=>{
  const a=Array(683).fill(0), b=a.slice();
  a[10]=13;a[11]=5;a[12]=4;a[13]=6;a[14]=3;
  b[11]=null;
  const result=series(a,b,'winter');
  assert.deepEqual(result.rows[0],{year:1971,x:15,y:null,both:false});
  assert.equal(result.rows.at(-1).year,2026);
  assert.equal(result.paired.length,55);
  assert.equal(result.x,0);
  assert.equal(series(a,b,'spring').rows[1].x,3);
  assert.equal(series(a,b,'autumn').rows[0].x,13);
});
test('calendar years preserve gaps and require all twelve months for each place',()=>{
  const a=Array(683).fill(1), b=Array(683).fill(0);
  b[11]=null;
  const result=series(a,b,'annual');
  assert.equal(result.rows[0].y,null);
  assert.equal(result.rows.at(-1).year,2025);
  assert.equal(result.paired.length,55);
  assert.equal(result.x,12);
  assert.equal(result.y,0);
  assert.equal(series(a,null,'annual').x,null);
  assert.equal(series(a,b,'summer').rows.at(-1).year,2026);
  const recent=series(a,b,'annual',true);
  assert.equal(recent.paired.length,10);
  assert.equal(recent.paired[0].year,2016);
  assert.equal(recent.paired.at(-1).year,2025);
});
test('pending point suggests another community with counts and excludes the other selection',()=>{
  const match=nearest(list,list[2],'ABCDE');
  assert.equal(match.place.id,'EHTWR');
  assert.ok(match.km>200 && match.km<300);
  assert.equal(nearest(list,list[2],'EHTWR').place.id,'ABEFS');
});
