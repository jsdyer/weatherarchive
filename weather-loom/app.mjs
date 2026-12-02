import {summary} from '../groundhog/model.mjs';

async function start() {
  const notice=document.querySelector('#wl-load');
  notice.textContent='Loading the observation grid…';
  notice.hidden=false;
  try {
    const response=await fetch(new URL('../data/groundhog.json',import.meta.url));
    if (!response.ok) throw new Error('Observation download failed');
    initialize(await response.json());
    notice.hidden=true;
  } catch {
    notice.textContent='The observation grid could not load. Open the annual tables below, or reload the page to try again.';
  }
}

function initialize(dataset) {
  const panel = document.getElementById('weather');
  if (!panel || panel.dataset.loomReady) return;
  panel.dataset.loomReady = 'true';
  const get = key => panel.querySelector('[data-wl="' + key + '"]');
  const canvas = panel.querySelector('.wl-canvas');
  const ctx = canvas.getContext('2d');
  const controls = [...panel.querySelectorAll('[data-wl-metric]')];
  const permalink = get('permalink');
  const chartHeading = panel.querySelector('.wl-plot-heading');
  const years = dataset.windows.map(win=>({...win,days:summary(win,dataset.fields).days})).sort((a,b)=>a.year-b.year);
  const metrics = [
    ['Daily high temperature', 'Daily high', '°C'], ['Daily mean temperature', 'Daily mean', '°C'],
    ['Daily low temperature', 'Daily low', '°C'], ['Snow on the ground', 'Snow depth', 'cm']
  ];
  const thermal = {
    edges:[-15,-10,-5,0,5,10],
    labels:['<−15','−15…−10','−10…−5','−5…0','0…5','5…10','≥10'],
    colors:['#575ebb','#627fcd','#61a4d2','#8cc9ca','#d9c889','#e7a765','#dc7853']
  };
  const snow = {
    edges:[0,5,10,20,40,60],
    labels:['0','>0…5','5…10','10…20','20…40','40…60','≥60'],
    colors:['#253e50','#405e78','#53869f','#71a2b2','#82c1c6','#aed8d3','#e0ede2']
  };
  const formatDate = new Intl.DateTimeFormat('en-CA',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'});
  const displayNumber = new Intl.NumberFormat('en-CA',{maximumFractionDigits:1});
  const slugs = ['high','mean','low','snow'];
  const params = new URLSearchParams(location.search);
  const requested = params.get('date');
  const selectedYear = years.findIndex(win=>win.days.some(day=>day[0]===requested));
  const requestedMetric = slugs.indexOf(params.get('metric'));
  let metric = requestedMetric>=0 ? requestedMetric : 1;
  let yearIndex = selectedYear>=0 ? selectedYear : years.length-1;
  let dayIndex = selectedYear>=0 ? years[yearIndex].days.findIndex(day=>day[0]===requested) : 1;
  let layout;
  let scheduled = false;

  years.forEach((row,i) => get('year').add(new Option(String(row.year),String(i))));
  for (let i=0;i<42;i++) get('day').add(new Option(String(i+1),String(i)));
  const palette = () => metric===3 ? snow : thermal;
  function tone(value) {
    const scale=palette();
    if (metric===3 && value===0) return scale.colors[0];
    const bin=scale.edges.findIndex(bound=>value<bound);
    return scale.colors[bin===-1?scale.colors.length-1:bin];
  }
  function legend() {
    get('legend-name').textContent = metrics[metric][1]+' · '+metrics[metric][2];
    get('trace-key').hidden = !years.some(win=>win.days.some(day=>day[metric+1].kind==='trace'));
    get('other-key').hidden = !years.some(win=>win.days.some(day=>day[metric+1].kind==='flagged'));
    const {labels,colors,edges} = palette();
    get('scale').replaceChildren(...labels.map((label,i)=>{
      const tick=document.createElement('span');
      tick.textContent=label;
      const interval = metric===3 && i===0 ? 'Zero' : i===0 ? 'Below '+edges[0] :
        i===labels.length-1 ? edges.at(-1)+' and higher' :
        metric===3 && i===1 ? 'Above zero and below 5' : edges[i-1]+' to below '+edges[i];
      tick.title=interval+' '+metrics[metric][2];
      tick.setAttribute('aria-label',tick.title);
      tick.style.borderColor=colors[i];
      return tick;
    }));
  }
  function draw() {
    if (!ctx) return;
    const width=canvas.clientWidth, height=canvas.clientHeight;
    if (width<1 || height<1) return;
    const dpr=Math.min(window.devicePixelRatio||1,3);
    if (canvas.width!==Math.round(width*dpr) || canvas.height!==Math.round(height*dpr)) {
      canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
    }
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    const left=width<420?35:46, right=width<420?3:9, top=33, bottom=8;
    const dx=(width-left-right)/42,dy=(height-top-bottom)/years.length;
    layout={left,top,dx,dy};
    const scaleFont=width<420?9:10;
    ctx.font=scaleFont+'px ui-monospace, SFMono-Regular, Consolas, monospace';
    ctx.textBaseline='middle';
    ctx.textAlign='left';
    ctx.fillStyle='#a4bac3';
    ctx.fillText('YEAR',1,top-12);
    for (let w=0;w<6;w++) {
      const x=left+w*7*dx;
      ctx.textAlign='center';
      ctx.fillText(width<420?'W'+(w+1):'WEEK '+(w+1),x+3.5*dx,top-17);
      ctx.fillStyle='#466371';
      ctx.fillRect(x,top-7,7*dx-2,1);
      ctx.fillRect(x,top-7,1,3);
      ctx.fillStyle='#a4bac3';
    }
    // Individually coloured dashes, alternating thread ribs and week gutters.
    for (let r=0;r<years.length;r++) {
      const row=years[r], y=top+r*dy;
      if (r===0 || r===years.length-1 || row.year%5===0) {
        ctx.textAlign='left';ctx.fillStyle=r===yearIndex?'#e9fffb':'#b2c3cb';
        ctx.fillText(String(row.year),1,y+dy/2);
      }
      row.days.forEach((d,c)=>{
        const obs=d[metric+1],x=left+c*dx;
        const p=Math.max(1,dx-(c%7===6?1.8:0.65)),h=Math.max(2,dy-1.25);
        ctx.fillStyle=obs.kind==='numeric'?tone(obs.value):obs.kind==='trace'?'#4a6375':obs.kind==='flagged'?'#5b465f':'#293a49';
        ctx.fillRect(x,y,p,h);
        if (obs.kind==='numeric') {
          ctx.fillStyle='rgba(246,249,228,.18)';ctx.fillRect(x,y,p,Math.max(.7,dy*.1));
          ctx.fillStyle='rgba(6,21,36,.20)';ctx.fillRect(x,y+h*.58,p,Math.max(.65,dy*.11));
          if (dx>7) {
            ctx.fillStyle='rgba(9,28,41,.12)';ctx.fillRect(x+p*(r%2?.33:.65),y,Math.max(1,p*.11),h);
          }
        } else {
          ctx.beginPath();
          if (obs.kind==='trace') {ctx.moveTo(x+p*.48,y+1);ctx.lineTo(x+p*.48,y+h-1)}
          else if (obs.kind==='flagged') {ctx.moveTo(x+.5,y+h*.5);ctx.lineTo(x+p-.5,y+h*.5)}
          else {ctx.moveTo(x+.5,y+h-.5);ctx.lineTo(x+p-.5,y+.5)}
          ctx.strokeStyle='#c7d7dc';ctx.lineWidth=1;ctx.stroke();
        }
      });
    }
    const x=left+dayIndex*dx,y=top+yearIndex*dy;
    ctx.strokeStyle='#132333';ctx.lineWidth=3;
    ctx.strokeRect(x+.2,y+.2,Math.max(2,dx-1),Math.max(2,dy-1.2));
    ctx.strokeStyle='#fff9da';ctx.lineWidth=1.4;
    ctx.strokeRect(x+.2,y+.2,Math.max(2,dx-1),Math.max(2,dy-1.2));
    ctx.fillStyle='#b5efe1';
    ctx.beginPath();ctx.moveTo(x+dx*.5,top-1);ctx.lineTo(x+dx*.5-3,top-6);ctx.lineTo(x+dx*.5+3,top-6);ctx.fill();
    ctx.beginPath();ctx.moveTo(left-1,y+dy*.5);ctx.lineTo(left-5,y+dy*.5-3);ctx.lineTo(left-5,y+dy*.5+3);ctx.fill();
  }
  function requestDraw() {
    if (scheduled) return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;draw()});
  }
  function update(announce=true) {
    const win=years[yearIndex], row=win.days[dayIndex], obs=row[metric+1];
    const [name,,unit]=metrics[metric], date=formatDate.format(new Date(row[0]+'T12:00:00Z'));
    const status=obs.kind==='numeric' ? obs.flag==='E'?'Estimated (E)':'Unflagged' :
      obs.kind==='trace'?'Trace (T), below measurable depth':obs.kind==='flagged'?'Archive flag '+obs.flag :
      obs.flag ? 'Missing ('+obs.flag+')' : 'Missing, no numeric value';
    const shown=obs.kind==='numeric'?displayNumber.format(obs.value).replace('-','−'):obs.kind==='trace'?'Trace':'—';
    get('reading').textContent=shown;
    get('unit').textContent=obs.kind==='numeric'?unit:'';
    get('metric-name').textContent=name;
    get('date').textContent=date;
    get('quality').textContent=status;
    get('station').textContent=win.station;
    get('prediction').textContent=win.prediction;
    get('year').value=String(yearIndex);get('day').value=String(dayIndex);
    get('record').href=new URL('../groundhog/'+win.year+'/',import.meta.url);
    get('source').href=win.source;
    for (const button of controls) button.setAttribute('aria-pressed',String(Number(button.dataset.wlMetric)===metric));
    const url = permalink ? new URL('./',import.meta.url) : new URL(location.href);
    url.searchParams.set('date',row[0]);
    url.searchParams.set('metric',slugs[metric]);
    if (permalink) {
      permalink.href = url;
      chartHeading.querySelector('h2').textContent = date;
      chartHeading.querySelector('span').textContent = metrics[metric][1]+' · '+(obs.kind==='numeric' ? shown+' '+unit : status);
    }
    if (announce) {
      get('announcement').textContent=[date,name,obs.kind==='numeric'?shown+' '+unit:shown,status].join('. ');
      if (!permalink) history.replaceState(null,'',url);
    }
    requestDraw();
  }
  for (const button of controls) button.addEventListener('click',()=>{
    metric=Number(button.dataset.wlMetric);legend();update();
  });
  get('year').addEventListener('change',e=>{yearIndex=Number(e.target.value);update()});
  get('day').addEventListener('change',e=>{dayIndex=Number(e.target.value);update()});
  canvas.addEventListener('pointerdown',event=>{
    if (!layout) return;
    const rect=canvas.getBoundingClientRect(), {left,top,dx,dy}=layout;
    const col=Math.floor((event.clientX-rect.left-left)/dx);
    const row=Math.floor((event.clientY-rect.top-top)/dy);
    if (col<0 || col>=42 || row<0 || row>=years.length) return;
    dayIndex=col;yearIndex=row;canvas.focus({preventScroll:true});update();
  });
  canvas.addEventListener('keydown',event=>{
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch(event.key) {
      case 'ArrowLeft':dayIndex=Math.max(0,dayIndex-1);break;
      case 'ArrowRight':dayIndex=Math.min(41,dayIndex+1);break;
      case 'ArrowUp':yearIndex=Math.max(0,yearIndex-1);break;
      case 'ArrowDown':yearIndex=Math.min(years.length-1,yearIndex+1);break;
      case 'Home':dayIndex=0;break;
      case 'End':dayIndex=41;break;
      default:return;
    }
    event.preventDefault();update();
  });
  if ('ResizeObserver' in window) new ResizeObserver(requestDraw).observe(canvas);
  window.addEventListener('resize',requestDraw);
  panel.querySelector('.wl-controls').hidden=false;
  panel.querySelector('.wl-field').hidden=false;
  legend();update(false);
}

const disclosure = document.querySelector('details.archive-loom');
if (disclosure && new URLSearchParams(location.search).has('a')) {
  disclosure.open = false;
  disclosure.addEventListener('toggle',function openLoom() {
    if (disclosure.open) {
      disclosure.removeEventListener('toggle',openLoom);
      start();
    }
  });
} else {
  start();
}
