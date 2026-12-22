import {metrics, number, daysBetween, compareMetric} from '../model.mjs';

const html = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const dateLabel = iso => new Intl.DateTimeFormat('en-CA', {
  month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
}).format(new Date(iso));
const chartWidth = 408;
const chartHeight = 112;

function chart(rows, metric) {
  const values = rows.flatMap(row => row.samples.map(sample => sample.value)).filter(value => value !== null);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values) || (low < 0 ? 0 : 1);
  const y = value => chartHeight * (high - value) / (high - low);
  const slot = chartWidth / rows.length;
  const paths = ['', ''];
  rows.forEach((row, i) => row.samples.forEach((sample, side) => {
    if (sample.value === null) return;
    const x = slot * (i + (side ? .51 : .12));
    const top = Math.min(y(sample.value), y(0));
    const height = Math.abs(y(sample.value) - y(0));
    // A minimum-width baseline stroke distinguishes reported zero from an empty observation.
    paths[side] += 'M' + x.toFixed(2) + ',' + Math.min(chartHeight - 1, top).toFixed(2) +
      'h' + (slot * .36).toFixed(2) + 'v' + Math.max(height,1).toFixed(2) +
      'h-' + (slot * .36).toFixed(2) + 'Z';
  }));
  return `<div class="pair-graph"><div class="scale" aria-hidden="true"><span>${number.format(high)} ${html(metric.unit)}</span><span>${number.format(low)}</span></div>
<svg viewBox="0 0 ${chartWidth} ${chartHeight}" preserveAspectRatio="none" role="img" aria-label="Two sets of daily ${html(metric.label.toLowerCase())} readings in ${html(metric.unit)}. Exact readings are in the linked daily table.">
<path class="pair-grid" d="M0,.5h408M0,56h408M0,111.5h408"/><path fill="var(--accent)" d="${paths[0]}"/><path fill="var(--other)" d="${paths[1]}"/><line class="pair-marker" x1="${slot/2}" x2="${slot/2}" y1="0" y2="${chartHeight}"/></svg></div>`;
}

function stationCase(example, i) {
  const {slug, start, end, stations} = example;
  const metric = metrics.find(item => item.key === example.metric);
  const results = stations.map(station => ({observed:new Map(station.days.map(([date,value,flag]) =>
    [date,{[metric.key]:value,[metric.key+'_FLAG']:flag}]))}));
  const comparison = compareMetric(daysBetween(start,end),results,metric);
  const cityNames = stations.map(station => `${station.city} (${station.region})`);
  const readings = comparison.rows.map(row => [row.date,...row.samples.map(sample => {
    if (sample.kind === 'trace') return 'trace';
    if (sample.kind === 'missing') return 'missing' + (sample.text.includes('[') ? ' ' + sample.text.slice(sample.text.indexOf('[')) : '');
    return sample.text + ' ' + metric.unit;
  }),row.difference]);
  const inlineData = JSON.stringify(readings).replace(/</g,'\\u003c');
  const query = new URLSearchParams({a:stations[0].id,b:stations[1].id,from:start,through:end,metric:metric.key});
  const period = new Intl.DateTimeFormat('en-CA',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(start));
  const winterStudy = stations.some(station => ['8202250','8202251'].includes(station.id))
    ? '<a href="./weather-loom/">Compare 25 winters at Halifax Stanfield</a>' : '';
  return `<figure class="station-case" data-pair="${html(slug)}" data-metric="${html(metric.key)}" data-ids="${html(stations.map(s=>s.id).join(','))}"${i ? ' hidden' : ''}>
<div class="pair-plot"><h3>${html(metric.label)} · ${html(period)}</h3>
<p class="month">${comparison.matched} of ${readings.length} days with numeric readings at both stations.</p>
<div class="pair-legend">${cityNames.map(city=>'<span>'+html(city)+'</span>').join('')}</div>
${chart(comparison.rows,metric)}
<p class="pair-dates"><span>${dateLabel(start)}</span><span>${dateLabel(end)}</span></p>
<div class="pair-tool" hidden><button class="run" type="button">Play month</button>
<button class="prev secondary" type="button" aria-label="Previous day">‹</button>
<label><span class="sr">Inspect day</span><input type="range" class="pair-range" min="0" max="${readings.length-1}" value="0"></label>
<button class="next secondary" type="button" aria-label="Next day">›</button></div>
<div class="tally"></div></div>
<div class="daily-ticket">
<p class="pair-readout" aria-live="polite"><strong>${dateLabel(start)}</strong> · ${html(stations[0].city)} ${html(readings[0][1])} · ${html(stations[1].city)} ${html(readings[0][2])}</p>
<div class="day-gaps"></div></div>
<figcaption class="pair-links"><a href="./comparisons/${html(slug)}/">Daily table and ECCC sources</a><a href="./?${html(query)}">Explore other measurements for these stations</a>${winterStudy}</figcaption>
<script type="application/json" class="pair-days">${inlineData}</script></figure>`;
}

export function renderStationPairs(examples, retrieved) {
  const options = examples.map(({slug,stations}) =>
    `<option value="${html(slug)}">${stations.map(station=>html(station.city)).join(' &amp; ')}</option>`).join('');
  const links = examples.map(example => `<a href="./comparisons/${html(example.slug)}/">${html(example.title)}</a>`).join(' · ');
  return `<!-- Saved station comparisons -->
<section class="panel" id="archive-pairs" aria-labelledby="pair-title">
<div class="pair-head"><div><p class="kicker">Saved comparisons</p><h2 id="pair-title">Compare two stations</h2></div><label class="pair-choice" hidden><span>Choose a station pair</span><select id="pair-choice">${options}</select></label></div>
${examples.map(stationCase).join('\n')}
<p class="pair-note">ECCC station observations saved ${html(retrieved)}. Each bar is one local archive day. Gaps mark traces, missing or flagged readings excluded from the chart.</p>
<noscript><p class="pair-links">${links}</p></noscript></section>
<!-- End station comparisons -->`;
}
