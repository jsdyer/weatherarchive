import {searchKey} from '../model.mjs';

export const presets = [6173331,2648579,2650225];
const countryNames = new Intl.DisplayNames(['en'],{type:'region'});
const countries = new Map();
export function indexCities(rows){
 return rows.map(([id,name,lat,lon,cc,area])=>{
   if(!countries.has(cc))countries.set(cc,countryNames.of(cc));
   const place=[...new Set([name,area,countries.get(cc)].filter(Boolean))].join(', ');
   const key=searchKey(place+' '+cc+(cc==='GB'?' uk':''));
   return {id,name,lat,lon,cc,place,key};
 });
}
export function findCities(rows,text){
 const query=searchKey(text).replaceAll(',',' ').trim();
 if(query.length<2)return [];
 const terms=query.split(/\s+/);
 const direct=[],prefix=[],rest=[];
 for(const c of rows){
    if(!terms.every(t=>c.key.includes(t)))continue;
    (c.key.startsWith(query+',')?direct:c.key.startsWith(terms[0])?prefix:rest).push(c);
 }
 return direct.concat(prefix,rest);
}
export function cell({lat,lon}){
 const row=Math.round(90-lat),col=(Math.round(lon)+180)%360;
 const start=10*Math.floor(row/10);
 return {start,lat:90-row,lon:col-180,offset:(row-start)*360+col,stride:Math.min(10,181-start)*360};
}
export function readSeries(buffer,city,count){
 const {offset,stride}=cell(city);
 if(buffer.byteLength!==count*stride*2)throw Error('Incomplete temperature field');
 const view=new DataView(buffer);
 return Array.from({length:count},(_,i)=>view.getInt16(2*(i*stride+offset),true)/10);
}
export function compareSeries(a,b){
 if(!a.length||a.length!==b.length)throw Error('Monthly coverage differs');
 const delta=a.map((x,i)=>Math.round((x-b[i])*10)/10);
 const gaps=delta.map(Math.abs);
 const pos=delta.filter(x=>x>0).length,neg=delta.filter(x=>x<0).length;
 return {delta,pos,neg,ties:a.length-pos-neg,peak:gaps.indexOf(Math.max(...gaps))};
}
