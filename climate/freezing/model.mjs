export const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export function compare(a, b) {
  const years = [...new Set(Object.keys(a.months).concat(Object.keys(b.months)).map(d => d.slice(0,4)))].sort();
  return names.map((name,index) => {
    const number = String(index+1).padStart(2,'0');
    const rows = years.map(year => {
      const key = year+'-'+number;
      const left = a.months[key], right = b.months[key];
      return {year,left,right,paired:Number.isInteger(left) && Number.isInteger(right)};
    });
    const both = rows.filter(r => r.paired);
    const n = both.length;
    const mean = key => n ? both.reduce((s,r) => s+r[key],0)/n : null;
    return {number,name,rows,n,left:mean('left'),right:mean('right')};
  });
}

export function pair(cities,x,y) {
  const a = cities.find(c => c.id===x) || cities[0];
  const b = cities.find(c => c.id===y && c!==a) || cities.find(c => c!==a);
  return [a,b];
}
