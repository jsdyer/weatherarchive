export const measures=['Daily high','Daily low','Precipitation'];
export const units=['°C','°C','mm'];
export const daysIn=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate();
export const searchKey=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function range(s,k){
  return s[4+2*k] ? s[4+2*k]+'–'+s[5+2*k] : 'No years';
}
export function stationMonth(sid,month,body){
  const data={};
  for(const r of body.split(/\r?\n/)){
    if(!r.startsWith(sid+month.replace('-','')))continue;
    const k=['TMAX','TMIN','PRCP'].indexOf(r.slice(17,21));
    if(k<0)continue;
    for(let i=0;i<daysIn(month);i++){
      const o=21+8*i, field=r.slice(o,o+5).trim();
      if(!/^-?\d+$/.test(field)||field==='-9999'||r[o+6]!==' ')continue;
      (data[i+1]??=[null,null,null])[k]=Number(field)/10;
    }
  }
  return data;
}
export function values(item,metric){
  return Array.from({length:daysIn(item.month)},(_,i)=>item.days[i+1]?.[metric]??null);
}
export function compare(a,b,metric){
  const paired=a.flatMap((x,i)=>Number.isFinite(x)&&Number.isFinite(b[i])?[x-b[i]]:[]);
  const sum=paired.reduce((v,d)=>v+d,0);
  return {n:paired.length,delta:paired.length?(metric===2?sum:sum/paired.length):null};
}
export function distance(a,b){
  const rad=Math.PI/180;
  const [lat,lon]=a, [y,x]=b;
  const h=Math.sin((lat-y)*rad/2)**2+Math.cos(lat*rad)*Math.cos(y*rad)*Math.sin((lon-x)*rad/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function gridded(arr,lat,lon){
  const row=Math.round(90-lat),col=(Math.round(lon)+180)%360;
  return arr[row*360+col]/10;
}
export function eraDays(obj,month){
  if(!obj?.daily?.time?.length)throw Error('No daily estimates for this month.');
  const days={},d=obj.daily;
  d.time.forEach((t,i)=>{
    if(t.slice(0,7)!==month)throw Error('Unexpected dates in estimate.');
    days[Number(t.slice(8))]=[d.temperature_2m_max[i],d.temperature_2m_min[i],d.precipitation_sum[i]];
  });
  return days;
}
