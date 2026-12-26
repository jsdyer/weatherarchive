import {daysBetween, observation, resource} from '../model.mjs';

export const sample = [
  ['Ink', '#26385f', 150], ['Lake', '#3d85ac', 120], ['Sage', '#78ac93', 200],
  ['Honey', '#ecb749', 190], ['Poppy', '#ca4936', 120]
];
export const yearDates = year => daysBetween(year+'-01-01', year+'-12-31');
export const source = (id,year) => resource('climate-daily',{
  CLIMATE_IDENTIFIER:id,datetime:year+'-01-01/'+year+'-12-31',limit:'500',sortby:'LOCAL_DATE'
});
export function calendar(features,id,year){
  const found = new Map();
  for(const {properties:row} of features){
    if(row?.CLIMATE_IDENTIFIER!==id)continue;
    const date = String(row.LOCAL_DATE).slice(0,10);
    if(!date.startsWith(year+'-'))continue;
    if(found.has(date))throw new Error('Repeated station date. Try another record.');
    // The saved Decade Box series excludes estimates. Use that standard on demand too.
    found.set(date,row.MAX_TEMPERATURE_FLAG ? null : observation(row,'MAX_TEMPERATURE').value);
  }
  return yearDates(year).map(d=>found.get(d)??null);
}

// Treat equal highs as one indivisible group. For each colour and prefix of
// sorted groups, keep only the fit changing the fewest rows from the original.
export function fit(highs, grams, perRow, cuts, gapGrams) {
  const n=grams.length;
  if(!Number.isFinite(perRow)||perRow<=0||grams.some(g=>!Number.isFinite(g)||g<=0))
    return {error:'Enter a positive weight for the swatch row and each colour.'};
  if(n<2||cuts.length!==n-1||cuts.some((c,i)=>!Number.isFinite(c)||(i>0&&c<=cuts[i-1])))
    return {error:'Enter increasing starting temperatures, from coldest to warmest.'};
  // X has a dedicated ball. Its rows never enter the temperature optimization.
  const observed=highs.filter(Number.isFinite);
  const missing=highs.length-observed.length;
  const capacity=g=>Math.floor(g/perRow+1e-9);
  const gapReady=!!(missing && observed.length && Number.isFinite(gapGrams) && capacity(gapGrams)>=missing);
  const limits=grams.map(capacity);
  const assign=starts=>t=>Number.isFinite(t)?starts.reduce((c,mark)=>c+Number(t>=mark),0):gapReady?n:null;
  const fixed=assign(cuts);
  const original=highs.map(fixed);
  const used=grams.map(()=>0);
  if(gapReady)used.push(missing);
  let shortage=-1;
  original.forEach((c,i)=>{
    if(c!==null && c<n && ++used[c]>limits[c] && shortage<0)shortage=i;
  });
  const base={original,used,limits,shortage,missing,gapReady};
  if(!observed.length)return {...base,error:'No usable highs for this year. Choose another station or year.'};
  if(missing&&!gapReady)return {...base,error:missing+' missing or flagged '+(missing===1?'high':'highs')+
    (gapGrams===undefined?'. Gaps stay grey. Pick a separate gap colour below or choose another year.':'. Enter enough gap yarn for every missing row.')};
  const short=observed.length-limits.reduce((a,b)=>a+b,0);
  if(short>0)return {...base,error:'Short by '+short+' whole '+(short===1?'row':'rows')+'. Add yarn or use less per row.'};
  const bins=new Map();
  observed.forEach(t=>bins.set(t,(bins.get(t)||0)+1));
  const sorted=[...bins.keys()].sort((a,b)=>a-b);
  const groups=sorted.map(t=>({size:bins.get(t),preferred:fixed(t)}));
  let previous=new Map([[0,{cost:0,ends:[]}]]);
  for(let c=0;c<n;c++){
    const next=new Map();
    for(const [start,last] of previous){
      let cost=last.cost,rows=0;
      for(let i=start;i<groups.length-(n-c-1);i++){
        rows+=groups[i].size;
        if(rows>limits[c])break;
        if(groups[i].preferred!==c)cost+=groups[i].size;
        if(cost<(next.get(i+1)?.cost??Infinity))next.set(i+1,{cost,ends:[...last.ends,i+1]});
      }
    }
    previous=next;
  }
  const best=previous.get(groups.length);
  if(!best)return {...base,error:'The yarn covers the year in total, but equal highs must stay together and each colour must appear. Remove a colour or change the amounts.'};
  const starts=best.ends.slice(0,-1).map(i=>sorted[i]);
  const fitted=highs.map(assign(starts));
  const counts=used.map((_,c)=>fitted.filter(v=>v===c).length);
  return {...base,fitted,counts,starts,changes:best.cost};
}

export function patternCsv(id,dates,highs,colours,assignment,weight) {
  // A custom yarn name is text even if it looks like a spreadsheet formula.
  const cell=v=>'"'+String(v).replaceAll('"','""')+'"';
  const name=v=>/^[\s\u0000-\u001f]*[=+@-]/.test(v)?"'"+v:v;
  const lines=[['Row','Station ID','Local date','Daily high (C)','Key','Colour','Hex','Grams']];
  assignment.forEach((c,i)=>{
    const known=Number.isFinite(highs[i]);
    lines.push([i+1,id,dates[i],known?highs[i]:'',known?String.fromCharCode(65+c):'X (missing or flagged)',name(colours[c][0]),colours[c][1],weight]);
  });
  return lines.map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n';
}
