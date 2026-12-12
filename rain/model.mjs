export function town([id,name,lat,lon,country,region,rates]){
  return {key:String(id||name),id,name,lat,lon,country,region,rates};
}
export function label(place){
  return [place.name,place.region,place.country].filter(Boolean).join(', ');
}
export const fold=text=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
export function search(towns,query){
  const q=fold(query);
  const xy=q.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if(xy){
    const y=+xy[1],x=+xy[2],d=Math.PI/180;
    if(Math.abs(y)>90||Math.abs(x)>180)return [];
    return towns.map(place=>{
      const h=Math.sin((place.lat-y)*d/2)**2+Math.cos(place.lat*d)*Math.cos(y*d)*Math.sin((place.lon-x)*d/2)**2;
      return {place,km:12742*Math.asin(Math.min(1,Math.sqrt(h)))};
    }).filter(x=>x.km<=100).sort((a,b)=>a.km-b.km);
  }
  return towns.filter(t=>fold(label(t)).includes(q)).map(place=>({
    place,rank:fold(place.name)===q?0:fold(place.name).startsWith(q)?1:2
  })).sort((a,b)=>a.rank-b.rank);
}
export function stats(series){
  const present=series.flatMap((rate,i)=>Number.isFinite(rate)?[{i,rate}]:[]);
  return {wet:present.filter(p=>p.rate>0).length,count:present.length,
          peak:present.sort((a,b)=>b.rate-a.rate)[0]};
}
export function valid(run,hours){
  return new Date(Date.parse(run)+hours*3600000).toISOString();
}
export function closestIndex(run,hours,millis){
  return hours.reduce((best,h,i)=>Math.abs(Date.parse(valid(run,h))-millis)<
    Math.abs(Date.parse(valid(run,hours[best]))-millis)?i:best,0);
}
export const mapPoint=({lat,lon})=>[(lon+11.1)*31,(61.1-lat)*50];
export const band=r=>!Number.isFinite(r)?-1:r===0?0:r<.5?1:r<2?2:r<5?3:4;
