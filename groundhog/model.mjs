import {daysBetween, observation} from '../model.mjs';

export const measures = [
  {key:'MAX_TEMPERATURE', label:'Daytime high above 0 °C', heading:'High (°C)', test:n=>n>0},
  {key:'MEAN_TEMPERATURE', label:'Daily mean above 0 °C', heading:'Mean (°C)', test:n=>n>0},
  {key:'MIN_TEMPERATURE', label:'Overnight low below 0 °C', heading:'Low (°C)', test:n=>n<0},
  {key:'SNOW_ON_GROUND', label:'Snow depth above 0 cm', heading:'Snow depth (cm)', test:n=>n>0}
];

export function summary(receipt,fields) {
  const dates=daysBetween(receipt.from,receipt.through);
  if(dates.length!==42||dates[0]!==receipt.year+'-02-03')throw Error('Expected the 42 days after February 2');
  const rows=new Map(receipt.days.map(([date,...v])=>[date,Object.fromEntries(fields.flatMap((key,i)=>[[key,v[i*2]],[key+'_FLAG',v[i*2+1]]]))]));
  if(rows.size!==receipt.days.length||[...rows.keys()].some(date=>!dates.includes(date)))throw Error('Unexpected station date');
  const days=dates.map(date=>{
    const row=rows.get(date);
    return [date,...measures.map(({key})=>({...observation(row,key),flag:row?.[key+'_FLAG'] || null}))];
  });
  const counts=measures.map((m,i)=>{
    const samples=days.map(r=>r[i+1]),usable=samples.filter(s=>s.kind==='numeric');
    return {hit:usable.filter(s=>m.test(s.value)).length,valid:usable.length};
  });
  return {days,counts};
}
