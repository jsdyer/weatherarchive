import {test} from 'node:test';
import assert from 'node:assert/strict';
import {value,nearest,coordinates,matched,ranking,scale} from '../uk/model.mjs';
test('an absent reading differs from a calm hour',()=>{
  assert.equal(value([0],0),0);assert.equal(value([null],0),null);
  assert.equal(value([1,2,3,5,6,1000],3),18);
  assert.equal(value([1,2,3,5,6,1000],5),1);
});
test('find closest geohash and reject invalid coordinates',()=>{
  assert.deepEqual(coordinates('51.5, -0.1'),[51.5,-.1]);
  assert.equal(coordinates('99, 0'),null);
  assert.equal(nearest({a:['a','',51.5,-.1],b:['b','',57,-1]},51.501,-.101).id,'a');
});
test('do not infer missing values from other hours',()=>{
  assert.deepEqual(matched([[4,2,1],[5,20,null],[6,3,1]]),{count:2,hour:6,gap:2});
  assert.equal(matched([[1,null,3],[2,0,null]]),null);
});
test('rank only reporting sites',()=>{
  assert.deepEqual(ranking({a:[],b:[],c:[]},{a:[0],c:[-2]},0),[['a',0],['c',-2]]);
  assert.notEqual(scale(0,0,0),scale(0,0,null));
});
