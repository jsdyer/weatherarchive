import test from 'node:test';
import assert from 'node:assert/strict';
import {savedForecastDays} from '../model.mjs';
const days=['2026-12-06','2026-12-07','2026-12-08'];
const data={schema:1,checked:'2026-12-08T00:00:00Z',stations:{
  8202251:{station:'halifax',zone:'America/Halifax',days:{
    '2026-12-06':['2026-12-06T14:00:00Z','2026-12-07T03:00:00Z'],
    '2026-12-07':['2026-12-06T14:00:00Z','2026-12-07T03:00:00Z'],
    '2026-12-08':['2026-12-07T14:00:00Z','2026-12-08T15:00:00Z']}}
}};
test('Offer only matched local dates within the checked interval for the exact station',()=>{
  const a=savedForecastDays(data,'8202251',days);
  assert.equal(a.length,1);
  assert.equal(a[0].clock,'23:00');
  assert.match(a[0].url,/station=halifax&climate=8202251&provider=noaa-gfs&on=2026-12-06/);
  assert.deepEqual(savedForecastDays(data,'8202252',days),[]);
  assert.deepEqual(savedForecastDays({},'8202251',days),[]);
});
