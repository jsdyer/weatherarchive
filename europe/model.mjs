export const labels = {
  temperature:'Temperature',rain:'Precipitation',cloud:'Cloud cover',pressure:'Air pressure'
};
export const descriptions = {
  temperature:'Surface temperature. Watch land warm and cool while the sea changes more slowly.',
  rain:'Precipitation rate at the selected hour. A rate does not tell you the total that fell between two maps.',
  cloud:'Total cloud cover. Compare with precipitation to find cloudy areas with little rain or snow.',
  pressure:'Pressure reduced to mean sea level. Follow a low across the Atlantic into Europe.'
};
export const issueTimes = frames=>[...new Set(frames.filter(f=>Object.hasOwn(labels,f.product)).map(f=>f.run))].sort().reverse();
export function pairs(frames, run, product, other){
  const alternative = issueTimes(frames).find(t=>t!==run);
  const b=other==='revision'?alternative:run;
  const layer=other==='revision'?product:other;
  const compare=frames.filter(f=>f.run===b && f.product===layer);
  return frames.filter(f=>f.run===run&&f.product===product)
    .sort((a,b)=>a.hours-b.hours)
    .map(f=>[f,compare.find(g=>g.valid===f.valid)])
    .filter(([,g])=>!other||g);
}
export function nearest(pairs,valid){
  let found=0, offset=Infinity;
  const t=Date.parse(valid.replace(' ','T')+'Z');
  for(const [i,[f]] of pairs.entries()){
    const diff=Math.abs(Date.parse(f.valid.replace(' ','T')+'Z')-t);
    if(diff<offset){offset=diff;found=i;}
  }
  return found;
}

export function project(lat,lon){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||lon< -14||lon>37||lat<33||lat>68)return null;
  return [(lon+14)/51,(68-lat)/35];
}
export function pinpoint(x,y){
  return [+(68-35*y).toFixed(3),+(51*x-14).toFixed(3)];
}
