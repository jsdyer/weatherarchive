export const names = 'January February March April May June July August September October November December'.split(' ');
export const start = 1970;
export const provinces = {AB:'Alberta',BC:'British Columbia',MB:'Manitoba',NB:'New Brunswick',NL:'Newfoundland and Labrador',NS:'Nova Scotia',NT:'Northwest Territories',NU:'Nunavut',ON:'Ontario',PE:'Prince Edward Island',QC:'Québec',SK:'Saskatchewan',YT:'Yukon'};
export function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9\u0080-\uffff]+/g,' ').trim();
}
export function indexLocations(rows) {
  return rows.map(([id,name,prov,lat,lon,available,checked]) => ({
    id,name,prov,lat,lon,available,checked,label:name+', '+prov,
    search:normalize([name,prov,id,provinces[prov]].join(' ')),
    title:normalize(name)
  }));
}
export function search(locations,input) {
  const q = normalize(input);
  const tokens = q.split(' ');
  const ranked = [[],[],[],[],[],[]];
  for (const p of locations) {
    if (!tokens.every(t=>p.search.includes(t))) continue;
    const rank = p.id.toLowerCase()===q || p.title===q || p.title+' '+p.prov.toLowerCase()===q ? 0 :
      p.title.startsWith(q) || p.prov.toLowerCase()===q || normalize(provinces[p.prov])===q ? 2 : 4;
    const bin = ranked[rank+(p.available ? 0 : 1)];
    if (bin.length<40) bin.push(p);
  }
  return ranked.flat().slice(0,40);
}
export function series(a,b,month) {
  const rows=[];
  for (let i=month-1;i<683;i+=12) {
    const x=a?.[i] ?? null, y=b?.[i] ?? null;
    rows.push({year:start+Math.floor(i/12),x,y,both:x!==null && y!==null});
  }
  const paired=rows.filter(r=>r.both);
  const mean = k => paired.length ? paired.reduce((sum,r)=>sum+r[k],0)/paired.length : null;
  const biggest = paired.reduce((best,r)=>!best || Math.abs(r.x-r.y)>Math.abs(best.x-best.y) ? r : best,null);
  return {rows,paired,x:mean('x'),y:mean('y'),biggest};
}

// Straight-line distance between two CGNDB reference points, for place discovery only.
export function nearest(locations,origin,otherID) {
  const radians=Math.PI/180;
  let best;
  for(const p of locations) {
    if(!p.available || p.id===origin.id || p.id===otherID) continue;
    const h=Math.sin((p.lat-origin.lat)*radians/2)**2 +
      Math.cos(p.lat*radians)*Math.cos(origin.lat*radians)*Math.sin((p.lon-origin.lon)*radians/2)**2;
    const km=12742*Math.asin(Math.sqrt(Math.min(h,1)));
    if (!best || km<best.km) best={place:p,km};
  }
  return best;
}
