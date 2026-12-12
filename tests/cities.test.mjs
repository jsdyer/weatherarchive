import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indexCities,findCities,presets,cell,readSeries,compareSeries} from '../climate/cities/model.mjs';
import {gridded} from '../climate/model.mjs';

const saved=file=>JSON.parse(readFileSync(new URL('../climate/'+file,import.meta.url)));
const places=indexCities(saved('cities/places.json'));
test('city lookups preserve same-name places and Scotland, country and accent matches',()=>{
 assert.ok(places.length>=30000);
 for(const [i,name] of ['Vancouver British Columbia','Glasgow Scotland','Edinburg UK'].entries()){
    assert.equal(findCities(places,name)[0].id,presets[i]);
 }
 assert.deepEqual(new Set(findCities(places,'Vancouver').map(c=>c.cc)),new Set(['CA','US']));
 assert.equal(findCities(places,'Sao Paulo')[0].name,'São Paulo');
});
test('latitude-band sampling matches ERA5 at both poles and city grid points',()=>{
 const m=saved('layers.json').months[0];
 const raw=readFileSync(new URL('../climate/grids/'+m+'.bin',import.meta.url));
 const field=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2);
 for(const city of [...places.filter(c=>presets.includes(c.id)),{lat:90,lon:-180},{lat:-90,lon:180}]){
   const {start}=cell(city);
   const row=raw.subarray(start*720,(start+10)*720);
   const value=gridded(field,city.lat,city.lon);
   assert.deepEqual(readSeries(Uint8Array.from(Buffer.concat([row,row])).buffer,city,2),[value,value]);
   assert.throws(()=>readSeries(new ArrayBuffer(3),city,2));
 }
});
test('zero, ties, signed differences and largest absolute gap',()=>{
 assert.deepEqual(compareSeries([1,0,-2],[1,-1,3]),{delta:[0,1,-5],pos:1,neg:1,ties:1,peak:2});
});
