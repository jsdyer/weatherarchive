import {observation,daysBetween,resource} from '../../model.mjs';

export const classes={
  cross:['Freeze–thaw','#7dd9bc'],
  frozen:['High at or below 0 °C','#88bfee'],
  mild:['Low at or above 0 °C','#f9be80'],
  missing:['Unusable or missing','#394a5c']
};
export function daily(id,first,last){
  return resource('climate-daily',{CLIMATE_IDENTIFIER:id,datetime:first+'-01-01/'+last+'-05-31',limit:5000,sortby:'LOCAL_DATE',
    properties:'LOCAL_DATE,MIN_TEMPERATURE,MAX_TEMPERATURE,MIN_TEMPERATURE_FLAG,MAX_TEMPERATURE_FLAG'});
}
export function classify(raw){
  const [date,lo,hi,loFlag,hiFlag]=raw;
  const low=observation({x:lo,x_FLAG:loFlag},'x'),high=observation({x:hi,x_FLAG:hiFlag},'x');
  const kind=low.value===null||high.value===null||lo>hi?'missing':hi<=0?'frozen':lo>=0?'mild':'cross';
  return {date,kind,low:low.text,high:high.text,raw};
}
export function summarize(data,year,scope=0){
  const days=daysBetween(year+'-01-01',year+'-05-31')
    .filter(d=>!scope||+d.slice(5,7)===scope)
    .map(d=>classify(data.get(d)||[d]));
  let count=0,usable=0,current=0,longest=0,start=null,end=null;
  for(const [i,day] of days.entries()){
    if(day.kind!=='missing')usable++;
    if(day.kind==='cross'){
      count++;current++;
      if(current>longest){longest=current;start=days[i+1-current].date;end=day.date;}
    }else current=0;
  }
  return {year,days,count,usable,longest,start,end};
}

export function sharedWeather(primary,second){
  const other=new Map(second.days.map(d=>[d.date,d]));
  let usable=0,left=0,right=0,both=0;
  for(const d of primary.days){
    const peer=other.get(d.date);
    if(!peer||peer.kind==='missing'||d.kind==='missing')continue;
    usable++;
    if(d.kind==='cross')left++;
    if(peer.kind==='cross')right++;
    if(d.kind==='cross'&&peer.kind==='cross')both++;
  }
  return {usable,left,right,both};
}
