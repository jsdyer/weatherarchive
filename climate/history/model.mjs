export function grid({lat,lon}){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)
    throw Error('Invalid location');
  const row=Math.min(89,Math.floor((90+lat)/2)),col=Math.floor((180+lon)/2)%180;
  return {row,col,centre:(row*2-89)+'°, '+(col*2-179)+'°'};
}

export function coordinates(value){
  const tokens=value.split(',').map(t=>t.trim());
  if(tokens.length!==2||!tokens.every(t=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(t)))return null;
  const [lat,lon]=tokens.map(Number);
  if(Math.abs(lat)>90||Math.abs(lon)>180)return null;
  return {lat,lon,id:lat+','+lon,name:lat+'°, '+lon+'°',place:lat+'°, '+lon+'°'};
}

export function readBand(buffer,loc,count){
  if(buffer.byteLength!==360*count)throw Error('Incomplete history file');
  const {col}=grid(loc), view=new DataView(buffer);
  return Array.from({length:count},(_,i)=>{
    const raw=view.getInt16((i*180+col)*2,true);
    return raw===32767?null:raw/100;
  });
}

export function years(series,from,to,month){
  return Array.from({length:to-from+1},(_,i)=>{
    const first=(from+i-1880)*12;
    if(month)return series[first+month-1]??null;
    const s=series.slice(first,first+12);
    return s.length===12&&s.every(Number.isFinite)?s.reduce((a,b)=>a+b,0)/12:null;
  });
}

export function extreme(series,sign=1){
  return series.reduce((idx,v,i)=>v!==null&&(idx<0||sign*v>sign*series[idx])?i:idx,-1);
}
