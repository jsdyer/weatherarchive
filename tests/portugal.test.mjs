import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {canadaUrl,canadianReadings,canadianStations,closest,difference,portugalData,matches} from '../portugal/model.mjs'

const site = {properties:{idEstacao:1, localEstacao:'Lisboa (Geofísico)'},geometry:{coordinates:[-9.1,38.7]}}
const reports = {
  '2026-01-01T00:00':{'1':{temperatura:0,humidade:100}},
  '2025-12-31T22:00':{'1':{temperatura:-99,humidade:null}},
  '2025-12-31T21:00':{'1':null},
  '2025-12-31T20:00':{'1':{temperatura:-2,humidade:101}},
  '2025-12-31T19:00':{'1':{temperatura:null,humidade:0}},
  '2025-12-30T19:00':{'1':{temperatura:22,humidade:11}}
}
const {stations,hours} = portugalData([site],reports)
const id='8202251'
const report=(hour,overrides={},filename='hourly')=>({
  id:filename,
  properties:{'clim_id-value':id,'stn_nam-value':'Halifax',obs_date_tm:hour,
    air_temp:5,'air_temp-uom':'°C','air_temp-qa':100,
    rel_hum:60,'rel_hum-uom':'%','rel_hum-qa':100,...overrides}
})

test('IPMA uses a UTC day even if a timestamp is missing or unordered',()=>{
  assert.equal(hours.length,24)
  assert.equal(hours[0],'2025-12-31T01:00:00.000Z')
  assert.equal(hours.at(-1),'2026-01-01T00:00:00.000Z')
  const {series} = stations[0]
  assert.equal(series.filter(p=>p.temp!==null).length,2)
  assert.deepEqual(series.slice(-6),[
    {temp:null,humidity:0},{temp:-2,humidity:null},{temp:null,humidity:null},
    {temp:null,humidity:null},{temp:null,humidity:null},{temp:0,humidity:100}
  ])
  assert.throws(()=>portugalData([site],{}))
  assert.throws(()=>portugalData([],{...reports}))
})

test('station search handles accents, aliases and island groups',()=>{
  const island = {...site,properties:{idEstacao:1,localEstacao:'P. Delgada (Aeródromo)'},geometry:{coordinates:[-25,38]}}
  const azores = portugalData([island],reports).stations[0]
  for (const q of ['lisbon','lisboa','geofisico','mainland']) assert.ok(matches(stations[0],q))
  for (const q of ['Ponta Delgada','azores','aerodromo']) assert.ok(matches(azores,q))
  assert.equal(canadianStations({features:[report(hours[1]),report(hours[2]),report(hours[2],{'clim_id-value':null})]}).length,1)
})

test('GeoMet URLs scope the directory and the individual request by UTC window',()=>{
  const directory=new URL(canadaUrl(hours))
  assert.equal(directory.searchParams.get('datetime'),hours.at(-2))
  assert.ok(!directory.searchParams.has('clim_id-value'))
  const day=new URL(canadaUrl(hours,id))
  assert.equal(day.searchParams.get('datetime'),hours[0]+'/'+hours.at(-1))
  assert.equal(day.searchParams.get('clim_id-value'),id)
  assert.throws(()=>canadaUrl(hours,'1234&f=html'))
  assert.throws(()=>canadaUrl(hours,'Halifax'))
})

test('Canadian reports use exact hours, matched IDs, preferred corrections, units and quality',()=>{
  const data={features:[
    report(hours[0].replace('01:00','01:01')),
    report(hours[1],{'clim_id-value':'1234567'}),
    report(hours[2],{'air_temp-qa':0,'rel_hum-uom':'°C'}),
    report(hours[3],{air_temp:0},'station-COR1-hourly'),
    report(hours[3]),
    report(hours[4],{air_temp:-6},'station-minute-swob.xml'),
    report(hours[4],{air_temp:-5})
  ]}
  const station=canadianReadings(hours,id,data)
  assert.equal(station.name,'Halifax')
  assert.deepEqual(station.series.slice(0,5).map(p=>p.temp),[null,null,null,0,-5])
  assert.deepEqual(station.series.slice(0,5).map(p=>p.humidity),[null,null,null,60,60])
})

test('rank gaps across identical reference hours, including real zeroes but excluding missing values',()=>{
  assert.equal(difference(2,null),null)
  assert.equal(difference(2,0),2)
  const make=(name,values)=>({name,series:values.map(temp=>({temp}))})
  const zero=Array(12).fill(0)
  const reference=make('Reference',[...zero,null])
  const one=make('One',zero.map((_,i)=>i%2?1:-1))
  const two=make('Two',zero.map(()=>2))
  const partial=make('Partial',[...zero.slice(0,11),null])
  const result=closest(reference,[partial,two,reference,one],'temp')
  assert.equal(result.matchedHours,12)
  assert.deepEqual(result.ranked,[{station:one,mean:1},{station:two,mean:2}])
  assert.deepEqual(closest(partial,[reference,one,two],'temp').ranked,[])
})

test('all weather views expose the comparison and Pages includes the credited view',async()=>{
  const load=file=>readFile(new URL('../'+file,import.meta.url),'utf8')
  for (const folder of ['','climate/','climate/cities/','uk/','rain/','europe/']) {
    const page=await load(folder+'index.html')
    assert.match(page,/portugal\/">Portugal &amp; Canada/)
  }
  const view=await load('portugal/index.html')
  assert.match(view,/href="https:\/\/www.ipma.pt\/"><img src="ipma.png"/)
  assert.match(view,/Data Server End-use Licence/)
  assert.match(await load('.github/workflows/pages.yml'),/cp -R .* portugal .*dist\//)
})
