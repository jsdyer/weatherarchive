import {compare,pair} from './model.mjs';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const label = {eccc:'Canadian stations (ECCC)',visualcrossing:'Visual Crossing'};
const fmt = n => n===null ? '–' : n.toFixed(1);
const make = (tag,text='') => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
function link(text,url) {
  const a = make('a',text);
  a.href = url;
  return a;
}
async function read(file) {
  const res = await fetch('./'+file+'.json');
  if (!res.ok) throw new Error('Missing comparison');
  return res.json();
}
let data, first, second, months, month = params.get('month') || '12';

function remember() {
  const p = new URLSearchParams({a:first.id,b:second.id,month,source:data.source});
  history.replaceState(null,'','#'+p);
  $('share').textContent = 'Copy link';
}
function details(m) {
  month = m.number;
  remember();
  for (const button of $('chart').children) {
    button.setAttribute('aria-pressed', String(button.dataset.month===month));
  }
  $('month').textContent = m.name+' by year';
  $('sample').textContent = m.n+' of '+m.rows.length+' years with both records complete';
  const winner = m.left>m.right ? first : second;
  const difference = Math.abs(m.left-m.right);
  $('finding').textContent = !m.n ? 'No complete pair for this month. Choose another month or place.' :
    !difference ? 'The two places tie at '+fmt(m.left)+' days on average.' :
    winner.name+' averaged '+fmt(difference)+' more '+(difference===1?'day':'days')+' in '+m.name+
      ' across the '+m.n+' shared '+(m.n===1?'year.':'years.');
  $('details').replaceChildren(...[...m.rows].reverse().map(r => {
    const row = make('tr');
    if (!r.paired) row.classList.add('missing');
    const year = make('th',r.year);
    year.scope = 'row';
    row.append(year,make('td',r.left ?? '–'),make('td',r.right ?? '–'));
    return row;
  }));
}
function bar(n) {
  const box = make('i'), fill = make('b');
  box.setAttribute('aria-hidden','true');
  fill.style.width = (100*(n||0)/31)+'%';
  box.append(fill);
  return box;
}
function show(a,b) {
  [first,second] = pair(data.cities,a,b);
  $('a').value = first.id;
  $('b').value = second.id;
  months = compare(first,second);
  for (const node of document.querySelectorAll('.left')) node.textContent = first.name;
  for (const node of document.querySelectorAll('.right')) node.textContent = second.name;
  const years = months[0].rows;
  $('pair').textContent = first.location+' and '+second.location;
  $('scope').textContent = years[0].year+'–'+years.at(-1).year+'. Each row averages only years with complete data at both places for that month. Select a row to inspect the counts.';
  for (const id of ['credit','credit-detail']) {
    $(id).replaceChildren(link(data.attribution,data.url),' · Retrieved '+data.retrieved);
  }
  $('method').textContent = data.source==='eccc' ?
    'The counts use daily temperatures reported at the two named stations. A month with even one missing high or low is left out. The years included can change from month to month and when you choose a different pair.' :
    'Visual Crossing estimates conditions at the coordinates shown, which may combine observations from nearby stations. Months with a missing high or low are omitted. The two places are always compared within the same source.';
  $('places').replaceChildren(link(first.location,first.url),' · ',link(second.location,second.url));
  $('download').href = './'+data.source+'.json';
  $('chart').replaceChildren(...months.map(m => {
    const button = make('button');
    button.type = 'button';
    button.dataset.month = m.number;
    button.setAttribute('aria-label',m.name+', '+(m.n ?
      first.name+' '+fmt(m.left)+' days, '+second.name+' '+fmt(m.right)+' days, '+m.n+' shared years' :
      'no paired observations'));
    button.append(make('span',fmt(m.left)),bar(m.left),make('span',m.name.slice(0,3)),bar(m.right),make('span',fmt(m.right)));
    button.addEventListener('click',()=>{
      details(m);
      if (matchMedia('(max-width:790px)').matches) $('month').scrollIntoView({block:'start'});
    });
    return button;
  }));
  details(months.find(m => m.number===month) || months.at(-1));
}
async function load(source) {
  $('status').textContent = 'Loading monthly counts…';
  $('source').disabled = true;
  try {
    const next = await read(source);
    if (next.source!==source || !next.attribution || next.cities.length<2) throw new Error('Invalid source');
    data = next;
    for (const id of ['a','b']) $(id).replaceChildren(...data.cities.map(c=>new Option(c.name,c.id)));
    $('source').value = source;
    show(first?.id || params.get('a') || 'halifax',second?.id || params.get('b') || 'vancouver');
    $('explorer').hidden = false;
    $('status').textContent = '';
  } catch {
    if (data) $('source').value = data.source;
    $('status').textContent = 'Couldn’t load those counts. Reload the page to try again.';
  } finally {
    $('source').disabled = false;
  }
}
$('a').onchange = () => show($('a').value,$('a').value===second.id ? first.id : second.id);
$('b').onchange = () => show($('b').value===first.id ? second.id : first.id,$('b').value);
$('source').onchange = () => load($('source').value);
$('share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('share').textContent = 'Copied';
  } catch {
    $('share').textContent = 'Copy the address bar';
  }
};
try {
  const sources = (await read('sources')).filter(s => Object.hasOwn(label,s));
  $('source').replaceChildren(...sources.map(s => new Option(label[s],s)));
  $('sources').hidden = sources.length<2;
  const choice = params.get('source');
  if (choice && !sources.includes(choice)) {
    $('status').textContent = 'That source is unavailable. Open the page without the saved selection to compare Canadian stations.';
    $('status').append(' ',link('View available data','./'));
  } else await load(choice || sources[0]);
} catch {
  $('status').textContent = 'Unable to open the monthly counts. Please reload the page.';
}
