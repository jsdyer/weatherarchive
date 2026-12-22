import {number,resource} from '../model.mjs?v=recent-month';

// ECCC climate IDs to the GeoNames cities in climate/cities/places.json.
// Use a known city for each station. An ambiguous name may cross provincial borders.
const cities = new Map(Object.entries({
  '2101300':6180550, '2204100':6185377, '4016699':6119109, '502S001':6183235,
  '8202251':6324729, '8403505':6324733, '6158733':6167865, '7025250':6077243,
  '8202250':6324729, '1108447':6173331, '1104570':6049429
}));

export function daylight(ids,day) {
  const [a,b] = ids.map(id=>cities.get(id));
  if (a && b && a !== b) return 'https://coolcode.ca/sunledger/daylight/?'+new URLSearchParams({a,b,day});
  return null;
}

// Compare the magnitude only. Round as in the CSV so 0.3 − 0.2 and 0.1 tie.
const magnitude = difference => Number(Math.abs(difference).toFixed(6));
export function extremes(rows) {
  const values = rows.flatMap(({difference},i) =>
    Number.isFinite(difference) ? [{i,gap:magnitude(difference)}] : []);
  if (!values.length) return [];
  const gaps = values.map(item=>item.gap);
  const largest = Math.max(...gaps);
  const closest = Math.min(...gaps);
  const group = (label,gap) => ({label,gap,indices:values.filter(x=>x.gap===gap).map(x=>x.i)});
  if (largest === closest) return [group(values.length===1 ? 'Only paired day' : 'Same gap each day',largest)];
  return [group('Largest gap',largest),group('Closest',closest)];
}

// Count only days eligible for the gap rankings, using the same precision for ties.
export function tally(rows) {
  const counts = [0,0,0];
  for (const {difference} of rows) {
    if (Number.isFinite(difference)) counts[magnitude(difference)===0 ? 2 : difference>0 ? 0 : 1]++;
  }
  return counts;
}

export function showTally(container, rows, names) {
  const counts = tally(rows);
  const total = counts.reduce((a,b)=>a+b,0);
  container.replaceChildren();
  if (!total) return;
  const bar = element('div','');
  bar.className = 'tally-bar';
  bar.setAttribute('aria-hidden','true');
  for (const i of [0,2,1]) {
    const part = element('span','');
    part.style.width = 100*counts[i]/total+'%';
    bar.append(part);
  }
  container.append(bar);
  for (const i of [0,1,2]) {
    const label = i===2 ? 'Equal' : names[i]+' higher';
    container.append(element('span',label+' · '+counts[i]+(counts[i]===1 ? ' day' : ' days')));
  }
}

const element = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
const link = (label,href) => Object.assign(element('a',label),{href});

export function dayAddress(date,example) {
  const address = new URL(location.href);
  if (example) address.search = new URLSearchParams({example});
  address.searchParams.set('day',date);
  address.hash = example ? 'archive-pairs' : 'day-comparison';
  return address;
}

export function dayControls(container,{rows,ids,names,metric,choose,example}) {
  container.replaceChildren();
  const groups = extremes(rows);
  const amount = gap => number.format(gap)+' '+(metric.differenceUnit || metric.unit);
  const shortcuts = element('div','');
  shortcuts.className = 'gap-actions';
  const buttons = groups.map(({label,gap,indices}) => {
    const count = indices.length;
    const button = element('button',label+' · '+amount(gap)+(count>1 ? ' · '+count+' days' : ''));
    button.type = 'button';
    button.className = 'secondary';
    button.onclick = () => choose(indices[(indices.indexOf(current)+1)%count]);
    shortcuts.append(button);
    return button;
  });
  const answer = element('strong','');
  answer.setAttribute('aria-live','polite');
  const links = element('div','');
  links.className = 'pair-links';
  const sources = element('details','');
  sources.append(element('summary','Check the readings at ECCC'));
  const queries = element('div','');
  queries.className = 'pair-links';
  sources.append(queries);
  container.append(shortcuts,answer,links,sources);
  let current;
  return function show(i,save=false) {
    current = i;
    const {date,difference} = rows[i];
    const gap = magnitude(difference ?? 0);
    const station = names[difference>0 ? 0 : 1];
    const more = {
      SNOW_ON_GROUND:'more snow on the ground', TOTAL_SNOW:'more snowfall',
      TOTAL_RAIN:'more rain', TOTAL_PRECIPITATION:'more precipitation'
    }[metric.key];
    let message = !Number.isFinite(difference) ? 'Excluded from the ranking. Both readings must be numeric.'
      : gap===0 ? 'Both stations reported the same value.'
      : more ? station+' recorded '+amount(gap)+' '+more+'.'
      : metric.label+' was '+amount(gap)+' higher at '+station+'.';
    groups.forEach(({indices},j)=>{
      const rank = indices.indexOf(i);
      buttons[j].setAttribute('aria-pressed',String(rank>=0));
      if (rank>=0 && indices.length>1) message += ' Tie '+(rank+1)+' of '+indices.length+'. Select again for the next date.';
    });
    answer.textContent = message;
    const address = dayAddress(date,example);
    if (save) history.replaceState(null,'',address);
    const share = link('Link to this day',address);
    if (navigator.clipboard?.writeText) {
      const copy = element('button','Copy link to this day');
      copy.className = 'copy-day';
      copy.type = 'button';
      copy.setAttribute('aria-live','polite');
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(address.href);
          copy.textContent='Day link copied';
        } catch {
          copy.replaceWith(share);
          if (share.isConnected) share.focus();
        }
      };
      links.replaceChildren(copy);
    } else links.replaceChildren(share);
    const sun = daylight(ids,date);
    if (sun) links.append(link('Compare daylight in both city centres →',sun));
    queries.replaceChildren(...ids.map((id,k)=>link(names[k]+' · '+date+' (JSON)',
      resource('climate-daily',{CLIMATE_IDENTIFIER:id,datetime:date+'/'+date,limit:'1'}))));
  };
}
