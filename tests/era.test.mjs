import test from 'node:test';
import assert from 'node:assert/strict';
import {daysIn,compare,stationMonth,eraDays,values,gridded,distance} from '../climate/model.mjs';
test('match day numbers, preserve measured zero, skip gaps',()=>{
 assert.equal(daysIn('2024-02'),29);
 assert.equal(daysIn('2023-02'),28);
 assert.deepEqual(compare([0,null,9,6],[3,4,4],0),{n:2,delta:1});
 assert.deepEqual(compare([0,null,9,6],[3,4,4],2),{n:2,delta:2});
 assert.deepEqual(compare([null],[0],0),{n:0,delta:null});
});
test('GHCN missing values and failed quality checks do not become zero',()=>{
 const station='USW00024233';
 const days=stationMonth(station,'2022-03',station+'202203TMIN'+'  -10  S'+'    0  S'+'-9999  S'+'   11 XQ');
 assert.deepEqual(values({days,month:'2022-03'},1).slice(0,4),[-1,0,null,null]);
});
test('ERA5 dates and the longitude wrap',()=>{
 assert.throws(()=>eraDays({daily:{time:['2025-01-02']}},'2026-03'));
 const field=new Int16Array(360*181);field[0]=-318;
 assert.equal(gridded(field,90,180),-31.8);
 assert.ok(distance([0,179],[0,-179])<225);
});
