import {dayControls,dayAddress,showTally} from './day-gaps.mjs?v=archive2';
import {metrics} from '../model.mjs?v=recent-month';

const root = document.getElementById('archive-pairs');
const select = document.getElementById('pair-choice');
const figures = [...root.querySelectorAll('[data-pair]')];
const url = new URL(location.href);
const dateLabel = new Intl.DateTimeFormat('en-CA', {
  month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
});

let pause = () => {};
document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
window.addEventListener('pagehide',()=>pause());
document.addEventListener('focusin',event=>{
  if (!event.target.matches('.run')) pause();
});
export function stopReplay() {pause();}

for (const figure of figures) {
  const slider = figure.querySelector('.pair-range');
  const graph = figure.querySelector('svg');
  const marker = figure.querySelector('.pair-marker');
  const dates = JSON.parse(figure.querySelector('.pair-days').textContent);
  const names = [...figure.querySelectorAll('.pair-legend span')].map(span => span.textContent.replace(/ \([A-Z]+\)$/,''));
  const example = figure.dataset.pair;
  const rows = dates.map(([date,,,difference])=>({date,difference}));
  const run = figure.querySelector('.run');
  const next = figure.querySelector('.next');
  const prev = figure.querySelector('.prev');
  const readout = figure.querySelector('.pair-readout');
  showTally(figure.querySelector('.tally'),rows,names);
  const showGap = dayControls(figure.querySelector('.day-gaps'),{
    rows,
    names, example, ids:figure.dataset.ids.split(','),
    metric:metrics.find(m=>m.key===figure.dataset.metric),
    choose(i) {pause(); slider.value=i; showDay(true);}
  });
  if (url.searchParams.get('example')===example)
    slider.value=Math.max(0,dates.findIndex(([day])=>day===url.searchParams.get('day')));
  function showDay(save=false) {
    const i = Number(slider.value);
    const [isoDate,a,b] = dates[i];
    const date = dateLabel.format(new Date(isoDate));
    prev.disabled = i===0;
    next.disabled = i===dates.length-1;
    const strong = document.createElement('strong');
    strong.textContent = date;
    const readings = [a,b].map((value,i)=>{
      const block = document.createElement('span');
      const amount = document.createElement('b');
      amount.textContent = value;
      block.append(names[i]+' ', amount);
      return block;
    });
    readout.replaceChildren(strong,...readings);
    showGap(i,save);
    slider.setAttribute('aria-valuetext',date);
    const x = graph.viewBox.baseVal.width * (i + .5) / dates.length;
    marker.setAttribute('x1',x);
    marker.setAttribute('x2',x);
  }
  let timer;
  const live = [readout,figure.querySelector('.day-gaps strong')];
  function step(delta) {
    pause();
    slider.value = Number(slider.value)+delta;
    showDay(true);
  }
  prev.onclick = ()=>step(-1);
  next.onclick = ()=>step(1);
  run.onclick = () => {
    if (timer) return pause();
    pause();
    run.textContent='Pause';
    run.classList.add('playing');
    live.forEach(el=>el.setAttribute('aria-live','off'));
    if (next.disabled) { slider.value=0; showDay(); }
    pause = () => {
      clearInterval(timer);
      timer = null;
      pause = () => {};
      run.textContent='Play month';
      run.classList.remove('playing');
      live.forEach(el=>el.setAttribute('aria-live','polite'));
      history.replaceState(null,'',dayAddress(dates[Number(slider.value)][0],example));
    };
    timer = setInterval(()=>{
      slider.stepUp();
      showDay();
      if (next.disabled) pause();
    },950);
  };
  slider.addEventListener('input',()=>{pause();showDay(true);});
  graph.addEventListener('click',event => {
    pause();
    const bounds = graph.getBoundingClientRect();
    slider.value = Math.min(dates.length - 1, Math.max(0, Math.floor(dates.length * (event.clientX - bounds.left) / bounds.width)));
    showDay(true);
  });
  figure.querySelector('.pair-tool').hidden = false;
  showDay();
}
function selectPair() {
  for (const figure of figures) figure.hidden = figure.dataset.pair !== select.value;
}
if (figures.some(figure => figure.dataset.pair === url.searchParams.get('example'))) {
  select.value = url.searchParams.get('example');
}
selectPair();
root.querySelector('.pair-choice').hidden = false;
select.addEventListener('change',() => {
  pause();
  selectPair();
  const active = figures.find(figure=>!figure.hidden);
  active.querySelector('.pair-range').dispatchEvent(new Event('input'));
});
