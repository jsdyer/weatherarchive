import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare,pair} from '../climate/freezing/model.mjs';

const read = name => JSON.parse(readFileSync(new URL('../climate/freezing/'+name+'.json',import.meta.url)));
test('use complete pairs, preserve individual months and handle zero',()=>{
  const a = {months:{'2020-01':0,'2021-01':25,'2022-01':4}};
  const b = {months:{'2020-01':8,'2021-01':null,'2022-01':6}};
  const [jan,feb] = compare(a,b);
  assert.deepEqual([jan.left,jan.right,jan.n],[2,7,2]);
  assert.equal(jan.rows[1].left,25);
  assert.equal(jan.rows[1].paired,false);
  assert.equal(feb.left,null);
  assert.equal(feb.n,0);
});
test('December example, invalid query fallback and source attribution',()=>{
  const sources = read('sources');
  assert.ok(sources.includes('eccc'));
  for (const source of sources) {
    const data = read(source);
    assert.ok(data.attribution && data.url.startsWith('https://'));
    const [x,y] = pair(data.cities,'unknown','unknown');
    assert.notEqual(x.id,y.id);
    const [a,b] = pair(data.cities,'halifax','vancouver');
    const dec = compare(a,b)[11];
    if (source==='eccc') {
      const row = dec.rows.find(r=>r.year==='2025');
      assert.deepEqual([row.left,row.right,dec.n],[15,4,6]);
    } else assert.match(data.attribution,/Visual Crossing/);
  }
});
