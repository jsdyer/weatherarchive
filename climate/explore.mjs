export const $=id=>document.getElementById(id);
export const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
export const monthNames='January February March April May June July August September October November December'.split(' ');
export const card=(heading,value,note)=>{
  const div=el('div','');
  div.append(el('b',heading),el('strong',value),el('small',note));
  return div;
};
export function download(file,lines){
  const text=lines.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.download=file;a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500);
}
export async function get(url,type='json',signal=AbortSignal.timeout(45000)){
  const response=await fetch(url,{credentials:'omit',signal});
  if(!response.ok)throw Error('File unavailable');
  return response[type]();
}
