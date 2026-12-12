import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {town,search,stats,valid,closestIndex,band} from '../rain/model.mjs';
const actual=JSON.parse(readFileSync('uk/data/rain.json'));
test('town matches by name, arbitrary coordinates, accents and an added town',()=>{
  const places=actual.places.map(town);
  assert.equal(search(places,'Glasgow')[0].place.name,'Glasgow');
  assert.equal(search(places,'55.952, -3.196')[0].place.name,'Edinburgh');
  assert.equal(search(places,'53.33, -6.25')[0].place.name,'Dublin');
  assert.equal(search(places,'0, 1').length,0);
  const extra=town([123,'Ábhaile',52,-8,'IE','Munster',[0,null]]);
  assert.equal(search([...places,extra],'abhaile')[0].place,extra);
});
test('rounded zero, missing data and peak ties are distinct',()=>{
  assert.deepEqual(stats([null,0,1.5,0,1.5]),{wet:2,count:4,peak:{i:2,rate:1.5}});
  assert.equal(stats([null]).peak,undefined);
  assert.deepEqual([null,0,.1,.5,2,5].map(band),[-1,0,1,2,3,4]);
});
test('only published hours are selectable, including the next two UTC dates',()=>{
  const start='2026-12-31T00:00:00Z';
  assert.equal(valid(start,54),'2027-01-02T06:00:00.000Z');
  assert.equal(closestIndex(start,[3,6,12],Date.parse(start)),0);
  assert.equal(closestIndex(start,[3,6,12],Date.parse('2026-12-31T10:30:00Z')),2);
  assert.equal(actual.hours.at(-1),54);
  assert.ok(actual.places.every(p=>p.at(-1).length===actual.hours.length));
});
