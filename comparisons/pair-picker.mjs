import {dayControls} from './day-gaps.mjs';
import {metrics} from '../model.mjs?v=recent-month';

const root = document.getElementById('archive-pairs');
const select = document.getElementById('pair-choice');
const figures = [...root.querySelectorAll('[data-pair]')];
const url = new URL(location.href);
const dateLabel = new Intl.DateTimeFormat('en-CA', {
  month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
});

for (const figure of figures) {
  const slider = figure.querySelector('.pair-range');
  const graph = figure.querySelector('svg');
  const marker = figure.querySelector('.pair-marker');
  const dates = JSON.parse(figure.querySelector('.pair-days').textContent);
  const names = [...figure.querySelectorAll('.pair-legend span')].map(span => span.textContent.replace(/ \([A-Z]+\)$/,''));
  const example = figure.dataset.pair;
  const showGap = dayControls(figure.querySelector('.day-gaps'),{
    rows:dates.map(([date,,,difference])=>({date,difference})),
    names, example, ids:figure.dataset.ids.split(','),
    metric:metrics.find(m=>m.key===figure.dataset.metric),
    choose(i) {slider.value=i; showDay(true);}
  });
  if (url.searchParams.get('example')===example)
    slider.value=Math.max(0,dates.findIndex(([day])=>day===url.searchParams.get('day')));
  function showDay(save=false) {
    const i = Number(slider.value);
    const [isoDate,a,b] = dates[i];
    const date = dateLabel.format(new Date(isoDate));
    const strong = document.createElement('strong');
    strong.textContent = date;
    figure.querySelector('.pair-readout').replaceChildren(strong, ` · ${names[0]} ${a} · ${names[1]} ${b}`);
    showGap(i,save);
    slider.setAttribute('aria-valuetext',date);
    const x = graph.viewBox.baseVal.width * (i + .5) / dates.length;
    marker.setAttribute('x1',x);
    marker.setAttribute('x2',x);
  }
  slider.addEventListener('input',()=>showDay(true));
  graph.addEventListener('click',event => {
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
  selectPair();
  const active = figures.find(figure=>!figure.hidden);
  active.querySelector('.pair-range').dispatchEvent(new Event('input'));
});
