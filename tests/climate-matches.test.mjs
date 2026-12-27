import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {key,rank,gaps,seasons,clean,distance,periodLeaders} from '../climate/matches/model.mjs';
const load=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const {stations}=JSON.parse(load('climate/matches/stations.json'));
const find=id=>stations.find(s=>key(s)===id);
test('published composite stations have distinct links, complete profiles and national coverage',()=>{
  assert.equal(new Set(stations.map(key)).size,stations.length);
  assert.equal(new Set(stations.map(s=>s.region)).size,13);
  assert.ok(stations.length>=400 && stations.filter(s=>s.p).length>=300);
  for(const s of stations) {
    assert.equal(s.t.length,12);
    assert.ok(s.t.every(Number.isFinite));
    if(s.p)assert.ok(s.p.length===12 && s.p.every(v=>Number.isFinite(v)&&v>=0));
  }
  assert.equal(clean('Montréal, QC'), 'montreal qc');
});
test('mean absolute monthly gaps never cancel and winter wraps around',()=>{
  const a={t:Array(12).fill(0)},b={t:[-3,3,7,0,0,0,0,0,0,0,0,6]};
  assert.deepEqual(gaps(a,b,'t',seasons.Winter),{mean:4,largest:6,index:11});
  assert.equal(gaps(a,b,'p',seasons.Year),null);
});
test('Halifax and Wiarton work as a distant pair',()=>{
  const base=find('NS-halifax-stanfield-airport');
  const rows=rank(stations,base,{minKm:500});
  assert.equal(key(rows[0].other),'ON-wiarton');
  assert.equal(+rows[0].t.mean.toFixed(2),.64);
  assert.ok(rows.every(r=>r.km>=500));
  assert.equal(distance(base,base),0);
  const elsewhere=rank(stations,base,{region:'other',metric:'both'});
  assert.ok(elsewhere.every(r=>r.other.region!=='NS'&&r.p));
  assert.ok(elsewhere.every((r,i)=>!i||elsewhere[i-1].score<=r.score));
  assert.ok(rank(stations,base,{region:'BC'}).every(r=>r.other.region==='BC'));
  assert.equal(rank(stations,base,{minKm:8000}).length,0);
});
test('additional stations participate without code changes, including ties and missing normals',()=>{
  const base=stations.find(s=>s.p);
  const extra={...base,name:'New Station'},missing={...extra,p:null,name:'Missing'};
  assert.equal(rank([...stations,extra],base)[0].other,extra);
  assert.equal(rank([base,missing,extra],base,{metric:'both'}).length,1);
  assert.deepEqual(rank([base,extra,missing],base).map(r=>r.score),[1,1]);
  assert.throws(()=>rank(stations,base,{season:'invalid'}));
});
test('the deployed sitemap and weather navigation expose the new view',()=>{
  for(const folder of ['','climate/','climate/cities/','portugal/','uk/','rain/','europe/']) assert.match(load(folder+'index.html'),/matches\/">Climate matches/);
  assert.match(load('sitemap.xml'),/weatherarchive\/climate\/matches\//);
});
test('the same two stations trade places between winter and all year on a fixed scale',()=>{
  const base=find('NS-halifax-stanfield-airport');
  const list=season=>rank(stations,base,{minKm:500,season});
  const year=list('Year'), winter=list('Winter');
  const a=periodLeaders(winter,year,'Winter','t'), b=periodLeaders(year,winter,'Year','t');
  assert.equal(winter.length,386);
  assert.equal(a.tied,1);
  assert.equal(b.tied,1);
  assert.equal(a.maximum,b.maximum);
  for(const pair of [a,b])assert.deepEqual(pair.leaders.map(r=>key(r.other)),['NL-lethbridge','ON-wiarton']);
  assert.deepEqual(a.leaders.map(r=>[r.t.rank,r.t.mean.toFixed(2)]),[[1,'0.17'],[6,'0.50']]);
  assert.deepEqual(b.leaders.map(r=>[r.t.rank,r.t.mean.toFixed(2)]),[[26,'1.57'],[1,'0.64']]);
  assert.equal(periodLeaders(list('Summer'),year,'Summer','t').tied,2);
  const html=load('climate/matches/index.html');
  for(const text of ['Lethbridge, NL','Wiarton, ON','386 stations','0.17 °C','0.64 °C'])assert.ok(html.includes(text));
});
test('one station, an exact tie and missing precipitation all respect the eligible set',()=>{
  const base=stations.find(s=>s.p);
  const match={...base,name:'Match'},tie={...base,name:'Tie'},missing={...base,name:'Missing',p:null};
  const panel=others=>{
    const list=season=>rank([base,...others],base,{metric:'p',season});
    return periodLeaders(list('Spring'),list('Year'),'Spring','p');
  };
  assert.equal(panel([missing]),null);
  const single=panel([missing,match]);
  assert.equal(single.maximum,0);
  assert.equal(single.leaders.length,1);
  const both=panel([tie,missing,match]);
  assert.equal(both.tied,2);
  assert.deepEqual(both.leaders.map(r=>r.other.name),['Match','Tie']);
});
