import {clean,key,label,months,rank,seasons,periodLeaders} from './model.mjs?v=period';

const $=id=>document.getElementById(id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const fmt=n=>Math.round(n).toLocaleString('en-CA');
const examples=[
  ['Halifax','NS-halifax-stanfield-airport'], ['Abbotsford','BC-abbotsford'],
  ['Toronto','ON-toronto-city'], ['Whitehorse','YT-whitehorse'], ['Winnipeg','MB-winnipeg-richardson-airport']
];
const unit={t:' °C',p:' mm'};
const show=(v,k)=>v.toFixed(1)+unit[k];
const tip=(v,k)=>v.toFixed(k==='t'?2:1)+unit[k];

function main({stations,retrieved}) {
  stations.sort((a,b)=>label(a).localeCompare(label(b),'en-CA'));
  const byId=new Map(stations.map(s=>[key(s),s]));
  let base,part,view,rows=[],selected,limit=8;
  const setMonth=m=>{$('read').value=m;};
  $('coverage').textContent=stations.length+' stations have all 12 temperature averages. Of those, '+stations.filter(s=>s.p).length+' also have all 12 precipitation values. We require complete monthly profiles even for seasonal comparisons. Published averages can cover fewer than 30 years. See each element’s source code in the monthly table.';
  $('stamp').textContent='1991–2020 reference downloaded '+retrieved+'. This independent comparison is not endorsed by ECCC.';
  for(const k of Object.keys(seasons)) $('season').add(new Option(k==='Year'?'All year':k,k));
  for(const month of months) $('target').add(new Option(month,month));
  for(const k of [...new Set(stations.map(s=>s.region))].sort()) $('region').add(new Option(k,k));
  function restore(){
    const state=new URLSearchParams(location.hash.slice(1));
    base=byId.get(state.get('from'))||byId.get(examples[0][1])||stations[0];
    view=state.get('view')==='p'?'p':'t';
    setMonth(Math.min(11,Math.max(0,Number(state.get('month'))-1||0)));
    for(const id of ['season','metric','region','target']){
      $(id).selectedIndex=0;
      if([...$(id).options].some(o=>o.value===state.get(id))) $(id).value=state.get(id);
    }
    // A saved comparison without a season keeps the older all-year default.
    if(!location.hash)$('season').value='Winter';
    const versus=state.get('versus');
    part=Object.hasOwn(seasons,versus)&&seasons[versus].length===3?versus:'Winter';
    const km=state.get('km');
    $('km').value=km && Number(km)>=0 && Number(km)<=8000?Number(km):500;
    $('find').value='';
    options();refresh(state.get('to'));
  }
  const [seasonButton, yearButton]=document.querySelectorAll('[data-period]');
  for(const button of [seasonButton,yearButton]) {
    button.onclick=()=>{
      if($('season').value===button.dataset.period)return;
      $('season').value=button.dataset.period;
      view=$('metric').value;
      refresh();
    };
  }
  function showLeaders(settings){
    const {season,metric,minKm}=settings;
    const box=$('match-quick');
    if(months.includes(season)||metric==='both'){box.hidden=true;return;}
    if(season!=='Year')part=season;
    const alternate=rank(stations,base,{...settings,season:season==='Year'?part:'Year'});
    const summary=periodLeaders(rows,alternate,season,metric);
    if(!summary){box.hidden=true;return;}
    const {leaders,maximum,tied}=summary;
    seasonButton.dataset.period=part;
    seasonButton.textContent=part;
    for(const button of [seasonButton,yearButton]) {
      const active=button.dataset.period===season;
      button.setAttribute('aria-pressed',String(active));
      button.toggleAttribute('data-coolcode-action',!active);
    }
    $('match-place').textContent=label(base)+' · '+(metric==='t'?'Temperature':'Precipitation');
    $('match-verdict').textContent=label(rows[0].other)+(tied>1?' ties for first':' is closest');
    const indices=seasons[season];
    const span=months[indices[0]].slice(0,3)+'–'+months[indices.at(-1)].slice(0,3);
    $('match-scope').textContent=rows.length+' eligible '+(rows.length===1?'station':'stations')+
      (minKm?' · '+minKm.toLocaleString('en-CA')+'+ km':'')+' · 1991–2020';
    const heading=el('p','Average monthly gap · '+span);
    $('match-bars').replaceChildren(heading,...leaders.map(r=>{
      const button=el('button','');
      button.type='button';
      button.className=r[metric].rank===1?'first':'';
      const info=el('span','#'+r[metric].rank+'  '+label(r.other));
      const amount=el('b',tip(r[metric].mean,metric));
      const track=el('i','');
      track.setAttribute('aria-hidden','true');
      track.style.setProperty('--gap',(maximum?100*r[metric].mean/maximum:0)+'%');
      button.append(info,amount,track);
      button.setAttribute('aria-label',info.textContent+', '+amount.textContent+'. Show monthly comparison');
      button.dataset.station=key(r.other);
      button.onclick=()=>{
        refresh(key(r.other));
        $('comparison').focus({preventScroll:true});
        $('comparison').scrollIntoView({block:'start'});
      };
      return button;
    }));
    box.hidden=false;
  }
  for(const [title,id] of [...examples,['Surprise me',null]]) {
    if(id&&!byId.has(id))continue;
    const button=el('button',title);
    button.className='secondary';
    button.onclick=()=>{
      $('region').value='';$('km').value=500;$('metric').value='t';$('season').value='Year';
      view='t';start(byId.get(id)||stations[Math.floor(Math.random()*stations.length)]);
    };
    $('shortcuts').append(button);
  }
  const monthButton=el('button','Match my July to any month');
  monthButton.onclick=()=>{$('season').value='July';$('target').value='any';refresh();};
  $('shortcuts').append(monthButton);
  function start(station){
    base=station;$('find').value='';options();refresh();
  }
  function options(){
    const words=clean($('find').value).split(' ');
    const matches=stations.filter(s=>words.every(w=>clean(label(s)).includes(w)));
    $('base').replaceChildren(...matches.map(s=>new Option(label(s),key(s))));
    $('base').disabled=!matches.length;
    if(matches.includes(base)) $('base').value=key(base);
    if(!matches.length)$('base').add(new Option('No matching station',''));
    return matches.length;
  }
  function empty(message){
    $('match-quick').hidden=true;
    $('grid').hidden=true;$('status').textContent=message;
    history.replaceState(null,'',location.pathname);
  }
  function refresh(prefer){
    $('matchMonth').hidden=!months.includes($('season').value);
    if(!$('base').value)return empty('No station found. Try a shorter name or a province code.');
    if(!$('km').value||!$('km').validity.valid)return empty('Choose a minimum distance from 0 to 8,000 km.');
    base=byId.get($('base').value);
    const metric=$('metric').value, season=$('season').value;
    if(metric!=='t'&&!base.p)return empty(label(base)+' has incomplete precipitation data. Choose temperature or a different station.');
    const settings={season,metric,target:$('target').value,region:$('region').value,minKm:+$('km').value};
    rows=rank(stations,base,settings);
    if(!rows.length)return empty('No eligible match. Widen the region or lower the minimum distance.');
    $('grid').hidden=false;
    $('status').textContent=label(base)+' · '+rows.length+' eligible '+(rows.length===1?'match':'matches')+' · '+(season==='Year'?'12 months':seasons[season].map(i=>months[i].slice(0,3)).join(' / '));
    $('why').textContent=metric==='both'?'Sorted by the sum of the temperature and precipitation ranks.':'Sorted by average monthly '+(metric==='t'?'temperature':'precipitation')+' gap.';
    if(months.includes(season))$('why').textContent+=' Best match per station for '+season+' at '+base.name+'.';
    const pos=rows.findIndex(r=>key(r.other)===prefer);
    selected=rows[Math.max(0,pos)];
    showLeaders(settings);
    limit=Math.max(8,pos+1);
    if(!seasons[season].includes(+$('read').value))setMonth(seasons[season][0]);
    list();compare();
    $('list').scrollTop=0;
    if(pos>=8)$('list').scrollTop=$('list').children[pos].offsetTop-$('list').firstElementChild.offsetTop;
  }
  function list(){
    const buttons=rows.slice(0,limit).map((r,i)=>{
      const button=document.createElement('button');
      button.append(el('strong',(i+1)+'  '),label(r.other)+(r.matchedMonth===null?'':' · '+months[r.matchedMonth]),
        el('small',fmt(r.km)+' km · '+tip(r.t.mean,'t')+' · '+(r.p?tip(r.p.mean,'p'):'precipitation unavailable')));
      if($('metric').value==='both')button.append(el('small','Temperature #'+r.t.rank+' + precipitation #'+r.p.rank+' = '+r.score));
      button.onclick=()=>{
        selected=r;compare();
        if(matchMedia('(max-width:790px)').matches)$('comparison').focus();
      };
      return button;
    });
    $('list').replaceChildren(...buttons);
    $('more').hidden=limit>=rows.length;
    mark();
  }
  function mark(){
    for(const button of $('match-bars').querySelectorAll('button')) {
      button.toggleAttribute('data-coolcode-action',button.dataset.station!==key(selected.other));
    }
    [...$('list').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(rows[i]===selected)));
  }
  function compare(){
    mark();
    const {other,t,p,km}=selected;
    if(!p)view='t';
    $('wet').disabled=!p;
    $('distance').textContent='Match '+(rows.indexOf(selected)+1)+' · about '+fmt(km)+' km away';
    $('headline').textContent=label(base)+' and '+label(other);
    $('legend').replaceChildren(el('span','● '+base.name),el('span','◆ '+other.name));
    $('story').textContent='Monthly temperatures differ by '+tip(t.mean,'t')+' on average'+(p?' and precipitation by '+tip(p.mean,'p')+'.':'. One station has incomplete precipitation data.')+' The widest '+(view==='t'?'temperature':'precipitation')+' gap in this selection is '+show(selected[view].largest,view)+' in '+months[selected[view].index]+'.';
    if(selected.matchedMonth!==null){
      const a=months.indexOf($('season').value),b=selected.matchedMonth;
      const reading=(s,i)=>months[i]+' in '+s.name+' averages '+show(s.t[i],'t')+(p?' and '+show(s.p[i],'p')+' of precipitation':'');
      $('story').textContent=reading(base,a)+'. '+reading(other,b)+'. The '+(view==='t'?'temperature':'precipitation')+' gap is '+show(selected[view].mean,view)+'. The rings mark the two selected months.';
    }
    for(const id of ['temp','wet']) $(id).setAttribute('aria-pressed',String((id==='temp')===(view==='t')));
    const table=document.createElement('table');
    for(let i=-1;i<12;i++){
      const tr=document.createElement('tr');
      const values=i<0?['Month','A °C','B °C','A mm','B mm']:[months[i].slice(0,3),...[base,other].map(s=>s.t[i].toFixed(1)),...[base,other].map(s=>s.p?s.p[i].toFixed(1):'—')];
      values.forEach((v,j)=>tr.append(el(i===-1||!j?'th':'td',v)));
      table.append(tr);
    }
    $('table').replaceChildren(...[base,other].map((s,i)=>el('p',(i?'B · ':'A · ')+label(s)+' · temperature code '+(s.tCode||'—')+' · precipitation code '+(s.pCode||'—'))),table);
    plot();read();
  }
  const left=46,step=43;
  function plot(){
    const pair=[base,selected.other],values=pair.flatMap(s=>s[view]);
    const tick=view==='t'?5:Math.max(10,10*Math.ceil(Math.max(...values)/50));
    const bottom=view==='t'?tick*Math.floor(Math.min(...values)/tick):0;
    const top=Math.max(bottom+tick,Math.ceil(Math.max(...values)/tick)*tick);
    const x=i=>left+i*step,y=v=>15+202*(top-v)/(top-bottom);
    const graphic=document.createElementNS('http://www.w3.org/2000/svg','svg');
    function add(tag,attrs,text){
      const node=document.createElementNS(graphic.namespaceURI,tag);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      if(text)node.textContent=text;
      graphic.append(node);
    }
    graphic.setAttribute('viewBox','0 0 546 251');
    graphic.setAttribute('role','img');
    graphic.setAttribute('aria-label',(view==='t'?'Monthly daily average in °C':'Monthly precipitation in mm')+'. Circles for '+base.name+', diamonds for '+selected.other.name+'. Monthly values in the table below.');
    const active=seasons[$('season').value];
    for(let i=0;i<12;i++){
      const on=active.includes(i)||i===selected.matchedMonth;
      if(on&&active.length<12)add('rect',{x:x(i)-step/2,y:9,width:step,height:213,fill:'#2e4657'});
      add('text',{x:x(i),y:243,'text-anchor':'middle',fill:on?'#eef8ff':'#a0b4c4','font-size':17},months[i].slice(0,3));
    }
    const stride=Math.ceil((top-bottom)/(tick*8))*tick;
    for(let v=bottom;v<=top;v+=stride) {
      add('line',{x1:left-4,x2:x(11)+5,y1:y(v),y2:y(v),stroke:v?'#415468':'#8895a1'});
      add('text',{x:36,y:y(v)+5,'text-anchor':'end',fill:'#bacbd9','font-size':16},String(v));
    }
    add('line',{id:'cursor',x1:0,x2:0,y1:6,y2:222,stroke:'#ffffff','stroke-dasharray':'5 4'});
    pair.forEach((s,i)=>{
      const colour=i?'#f5bd8c':'#9de1ce',series=s[view];
      add('polyline',{points:series.map((v,j)=>x(j)+','+y(v)).join(' '),fill:'none',stroke:colour,'stroke-width':3,'stroke-dasharray':i?'7 4':'none'});
      if(selected.matchedMonth!==null){
        const j=i?selected.matchedMonth:active[0];
        add('circle',{cx:x(j),cy:y(series[j]),r:i?12:9,fill:'none',stroke:colour,'stroke-width':2});
      }
      series.forEach((v,j)=>i?add('rect',{x:-4,y:-4,width:8,height:8,fill:colour,transform:'translate('+x(j)+' '+y(v)+') rotate(45)'}):add('circle',{cx:x(j),cy:y(v),r:5,fill:'#1c2936',stroke:colour,'stroke-width':3}));
    });
    graphic.onclick=e=>{
      const rect=graphic.getBoundingClientRect();
      setMonth(Math.round(((e.clientX-rect.left)*546/rect.width-left)/step));read();
    };
    $('plot').replaceChildren(graphic);
  }
  function read(){
    const i=+$('read').value, a=base[view][i],b=selected.other[view][i];
    for(const attr of ['x1','x2'])$('cursor').setAttribute(attr,left+step*i);
    $('month').textContent=months[i]+' · '+show(Math.abs(a-b),view)+' apart'+(seasons[$('season').value].includes(i)?'':' · outside selected season');
    if(selected.matchedMonth!==null)$('month').textContent='Inspect both in '+months[i]+' · '+show(Math.abs(a-b),view)+' apart';
    $('numbers').textContent=base.name+' '+show(a,view)+' · '+selected.other.name+' '+show(b,view);
    $('read').setAttribute('aria-valuetext',$('month').textContent+' '+$('numbers').textContent);
    const params=new URLSearchParams({from:key(base),to:key(selected.other),season:$('season').value,metric:$('metric').value,km:$('km').value,region:$('region').value,view,month:i+1});
    if(selected.matchedMonth!==null)params.set('target',$('target').value);
    if($('season').value==='Year'&&part!=='Winter')params.set('versus',part);
    $('link').href='#'+params;
    history.replaceState(null,'','#'+params);
  }
  $('csv').onclick=()=>{
    const lines=[['Station','Region','Month','Daily mean (C)','Precipitation (mm)','Temperature code','Precipitation code','ECCC period','Retrieved']];
    for(const s of [base,selected.other]) months.forEach((month,i)=>lines.push([s.name,s.region,month,s.t[i],s.p?.[i]??'',s.tCode,s.pCode||'','1991–2020',retrieved]));
    const data=lines.map(line=>line.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=document.createElement('a');a.download='canadian-climate-match.csv';
    a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1500);
  };
  $('more').onclick=()=>{const next=limit;limit+=20;list();$('list').children[next]?.focus();};
  $('read').oninput=read;
  $('swap').onclick=()=>{$('region').value='';if(selected.matchedMonth!==null){$('season').value=months[selected.matchedMonth];$('target').value='any';}start(selected.other);};
  $('temp').onclick=()=>{view='t';compare();};
  $('wet').onclick=()=>{view='p';compare();};
  $('find').oninput=()=>{options();refresh();};
  for(const id of ['base','season','metric','region','km','target'])$(id).onchange=()=>{
    if(id==='metric')view=$('metric').value==='p'?'p':'t';
    refresh();
  };
  restore();
  window.addEventListener('hashchange',()=>{
    if(!location.hash||location.hash.includes('='))restore();
  });
  $('loading').hidden=true;$('desk').hidden=false;
}
fetch('stations.json').then(r=>r.json()).then(main).catch(()=>{
  $('load-state').textContent='The climate records could not load. Reload the page or use the national data link below.';
});
