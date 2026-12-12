export const metrics = [
  ['Temperature','°C'],['Humidity','%'],['Pressure','hPa'],['Wind speed','km/h'],['Gust','km/h'],['Visibility','km']
];

export function value(row,metric) {
  const x=row?.[metric];
  if (!Number.isFinite(x)) return null;
  return Math.round((metric===3||metric===4?x*3.6:metric===5?x/1000:x)*10)/10;
}

export function ranking(stations,observations,metric) {
  return Object.keys(stations).map(id=>[id,value(observations?.[id],metric)])
    .filter(([,n])=>n!==null).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
}

export function nearest(stations,lat,lon) {
  if (!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) return null;
  const rad=Math.PI/180;
  return Object.entries(stations).map(([id,[,,y,x]])=>{
    const h=Math.sin((lat-y)*rad/2)**2+Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((lon-x)*rad/2)**2;
    return {id,km:Math.round(12742*Math.asin(Math.min(1,Math.sqrt(h))))};
  }).sort((a,b)=>a.km-b.km)[0];
}

export function projection(lon,lat) {
  return [Math.round((lon+10.7)*30),Math.round((61.15-lat)*50)];
}

export function matched(readings) {
  const together=readings.filter(([,a,b])=>a!==null&&b!==null);
  if (!together.length) return null;
  const peak=together.reduce((best,v)=>Math.abs(v[1]-v[2])>Math.abs(best[1]-best[2])?v:best);
  return {count:together.length,hour:peak[0],gap:Math.round(Math.abs(peak[1]-peak[2])*10)/10};
}

export function scale(lo,hi,v) {
  const colors=['#66adff','#56d4c7','#d9e794','#ffd36b','#ff875f'];
  if (v===null) return '#263745';
  return colors[hi===lo?2:Math.max(0,Math.min(4,Math.floor((v-lo)*5/(hi-lo))))];
}

export function coordinates(q) {
  const m=q.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m || Math.abs(+m[1])>90||Math.abs(+m[2])>180) return null;
  return [+m[1],+m[2]];
}
