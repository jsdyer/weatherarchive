export const months='January February March April May June July August September October November December'.split(' ');
export const seasons={Year:months.map((_,i)=>i), Winter:[11,0,1], Spring:[2,3,4], Summer:[5,6,7], Autumn:[8,9,10],...Object.fromEntries(months.map((name,i)=>[name,[i]]))};
export const label=s=>s.name+', '+s.region;
export const clean=text=>text.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const key=s=>s.region+'-'+clean(s.name).replaceAll(' ','-');

export function distance(a,b) {
  const r=Math.PI/180, [u,x]=a.pos, [v,y]=b.pos;
  const h=Math.sin((v-u)*r/2)**2+Math.cos(u*r)*Math.cos(v*r)*Math.sin((y-x)*r/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}

export function gaps(a,b,metric,indices,otherIndices=indices) {
  if(!a[metric]||!b[metric])return null;
  const diff=indices.map((i,k)=>Math.abs(a[metric][i]-b[metric][otherIndices[k]]));
  const largest=Math.max(...diff);
  return {mean:diff.reduce((s,v)=>s+v,0)/indices.length,largest,index:indices[diff.indexOf(largest)]};
}

export function rank(stations,base,{season='Year',metric='t',region='',minKm=0,target='any'}={}) {
  if (!Object.hasOwn(seasons,season)||!['t','p','both'].includes(metric) || !Number.isFinite(minKm)||minKm<0||!['any','same',...months].includes(target))
    throw new Error('Invalid match settings');
  const rows=[];
  for (const other of stations) {
    if(key(base)===key(other) || (region==='other'?base.region===other.region:region&&region!==other.region))continue;
    const km=distance(base,other);
    if(km<minKm) continue;
    const indices=seasons[season], single=indices.length===1;
    const options=single&&target==='any'?seasons.Year.map(i=>[i]):
      [single&&target!=='same'?seasons[target]:indices];
    for(const check of options){
      const t=gaps(base,other,'t',indices,check),p=gaps(base,other,'p',indices,check);
      if(!t||(!p&&metric!=='t'))continue;
      rows.push({other,km,t,p,matchedMonth:single?check[0]:null});
    }
  }
  // Use ordinal ranks for mixed units. Equal gaps share the same rank.
  for(const variable of (metric==='both'?['t','p']:[metric])) {
    rows.sort((a,b)=>a[variable].mean-b[variable].mean);
    let place=1;
    for (const [i,row] of rows.entries()) {
      if(i&&row[variable].mean-rows[i-1][variable].mean>1e-8) place=i+1;
      row[variable].rank=place;
      row.score=(row.score||0)+place;
    }
  }
  rows.sort((a,b)=>a.score-b.score||label(a.other).localeCompare(label(b.other),'en-CA')||a.matchedMonth-b.matchedMonth);
  // Rank all station–month pairs first. Show just the best month at each station.
  const shown=new Set();
  return rows.filter(row=>!shown.has(row.other)&&shown.add(row.other));
}

// Compare two rankings under the same eligibility rules. Keep the stations in
// season-first order and share one scale so a toggle changes only the gaps.
export function periodLeaders(rows, alternate, season, metric) {
  if (!rows.length || !alternate.length || !['t','p'].includes(metric)) return null;
  const [part,year] = season==='Year' ? [alternate,rows] : [rows,alternate];
  const first = part[0].other;
  const second = year.find(r=>r.other!==first)?.other;
  const stations = [first,second].filter(Boolean);
  const locate = group => stations.map(station=>group.find(r=>r.other===station));
  const active = locate(rows), other = locate(alternate);
  if ([...active,...other].some(r=>!r)) return null;
  return {
    leaders:active, maximum:Math.max(...[...active,...other].map(r=>r[metric].mean)),
    tied:rows.filter(r=>r[metric].rank===1).length
  };
}
