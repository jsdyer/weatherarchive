import {test} from 'node:test';
import assert from 'node:assert/strict';
import {issueTimes,pairs,nearest} from '../europe/model.mjs';
const recent='2026-12-12 00:00',earlier='2026-12-11 12:00';
const frames=[recent,earlier].flatMap(run=>['temperature','rain','land'].flatMap(product=>
 Array.from({length:9},(_,i)=>({product,run,hours:i*3,valid:new Date(Date.parse(run.replace(' ','T')+'Z')+i*3*3600e3).toISOString().slice(0,16).replace('T',' ')}))));
test('compare only matching valid times between runs, without mixing forecast leads',()=>{
  assert.deepEqual(issueTimes(frames),[recent,earlier]);
  const changes=pairs(frames,recent,'rain','revision');
  assert.equal(changes.length,5);
  assert.equal(changes[0][0].hours,0);
  assert.equal(changes[0][1].hours,12);
  assert.equal(changes[0][0].valid,changes[0][1].valid);
  assert.equal(nearest(changes,'2026-12-12 18:00'),4);
  assert.equal(pairs(frames.filter(f=>f.run===recent),recent,'rain','revision').length,0);
});
test('weather layers stay on one run and the same lead',()=>{
 const maps=pairs(frames,recent,'temperature','rain');
 assert.equal(maps.length,9);
 assert.ok(maps.every(([a,b])=>a.run===b.run && a.valid===b.valid && a.hours===b.hours));
 assert.equal(pairs(frames,recent,'rain','').length,9);
});
import {project,pinpoint} from '../europe/model.mjs';
test('Europe projection omits stations beyond the order and the legend below the image',()=>{
  assert.deepEqual(project(68,-14),[0,0]);
  assert.deepEqual(project(33,37),[1,1]);
  assert.deepEqual(pinpoint(...project(51.5,-0.1)),[51.5,-0.1]);
  assert.equal(project(...pinpoint(.3,1.02)),null);
  assert.equal(project(49,-123),null);
});
