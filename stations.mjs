// Names can repeat even within a single airport. Only the climate ID identifies a series.
const fold = value => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const aliases = value => fold(value).replace(/\binternational\b/g,'intl')
  .replace(/\bairport\b/g,'a').replace(/\bsaint\b/g,'st');

export function station([id,name,province,first,last]) {
  const key = aliases(name);
  const terms = (key+' '+province.toLowerCase()+' '+id.toLowerCase()).split(' ');
  return {id,name,province,first,last,key,terms};
}

export function matches(rows,value,start,end) {
  const query = aliases(value);
  if (query.length < 2) return [];
  const terms = query.split(' ');
  const rank = row => {
    const full = row.first <= start && row.last >= end;
    const overlap = row.first <= end && row.last >= start;
    return (row.id === query.toUpperCase() ? 100 : 0) + (full ? 16 : overlap ? 8 : 0)
      + (row.key === query ? 4 : row.key.startsWith(terms[0]) ? 2 : 0);
  };
  return rows.filter(row => terms.every(term => row.terms.some(word => word.startsWith(term))))
    .sort((a,b)=>rank(b)-rank(a) || b.last.localeCompare(a.last) || a.name.localeCompare(b.name) || a.first.localeCompare(b.first));
}

// The directory is a snapshot. Use these bounds for suggestions only.
export function stationOverlap(entries) {
  if (!entries.length || entries.some(row=>!row?.first || !row.last)) return null;
  const start = entries.map(row=>row.first).sort().at(-1);
  const end = entries.map(row=>row.last).sort()[0];
  return start<=end ? [start,end] : [];
}

export function shortcutRange(start, period) {
  if (period==='year') return [start.slice(0,4)+'-01-01',start.slice(0,4)+'-12-31'];
  if (period==='month') {
    const first = start.slice(0,7)+'-01';
    const last = new Date(first);
    last.setUTCMonth(last.getUTCMonth()+1,0);
    return [first,last.toISOString().slice(0,10)];
  }
  return [start,start];
}

export function stationPicker(input, dates, changed) {
  const list = document.getElementById(input.id+'-list');
  const note = document.getElementById(input.id+'-note');
  const field = input.parentElement;
  let rows = [], byId = new Map(), state = 'Loading station names…';
  let selected = {id:input.dataset.id,name:input.value}, active = -1, found = [];
  const summary = row => row.first
    ? [row.province,row.first.slice(0,4)+'–'+row.last.slice(0,4),row.id].join(' · ')
    : row.id === row.name ? '' : row.id;
  const hint = () => {note.textContent = selected ? summary(selected) : '';};
  function close() {
    active = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
    hint();
  }
  function set(id,name) {
    selected = id ? byId.get(id) || {id,name:name || id} : null;
    input.value = selected?.name || '';
    close();
  }
  function choose(row) {
    set(row.id,row.name);
    changed();
    input.focus({preventScroll:true});
    close();
  }
  function show() {
    close();
    if (!input.value.trim()) return;
    if (!rows.length) {note.textContent=state; return;}
    if (input.value.trim().length < 2) {note.textContent='Type at least two letters.';return;}
    found = matches(rows,input.value,...dates());
    if (!found.length) {
      note.textContent='No saved match. Try fewer words, nearby coordinates or a climate ID.';
      return;
    }
    note.textContent = found.length > 50 ? 'First 50 of '+found.length+'. Type more to narrow the list.'
      : found.length+' matching '+(found.length===1?'station':'stations')+'. Choose a record.';
    list.replaceChildren(...found.slice(0,50).map((row,i)=>{
      const option = document.createElement('div');
      option.setAttribute('role','option');
      option.setAttribute('aria-selected','false');
      option.id = list.id+'-'+i;
      const detail = document.createElement('small');
      detail.textContent = summary(row);
      option.append(row.name,detail);
      option.addEventListener('click',()=>choose(row));
      return option;
    }));
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded','true');
  }
  input.addEventListener('input',()=>{selected=null;show();});
  input.addEventListener('focus',()=>{if(selected) input.select(); else show();});
  input.addEventListener('click',()=>{if(list.hidden) show();});
  list.addEventListener('mousedown',event=>event.preventDefault());
  field.addEventListener('focusout',event=>{if(!field.contains(event.relatedTarget)) close();});
  input.addEventListener('keydown',event=>{
    if(event.isComposing) return;
    if(event.key==='Escape' && !list.hidden) {event.preventDefault();close();return;}
    if(event.key==='Enter' && !list.hidden && active>=0) {event.preventDefault();choose(found[active]);return;}
    if(!['ArrowDown','ArrowUp'].includes(event.key)) return;
    if(list.hidden) show();
    if(list.hidden) return;
    event.preventDefault();
    const items = list.children;
    if(active>=0) items[active].setAttribute('aria-selected','false');
    active = event.key==='ArrowDown' ? Math.min(items.length-1,active+1) : Math.max(0,active-1);
    items[active].setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',items[active].id);
    items[active].scrollIntoView({block:'nearest'});
  });
  return {
    load(entries) {
      rows = entries;
      byId = new Map(rows.map(row=>[row.id,row]));
      state = 'Station names unavailable. Enter a climate ID or use nearby coordinates.';
      if(selected) {set(selected.id,selected.name); if(document.activeElement===input) show();}
      else if(document.activeElement===input) show();
    },
    set,
    get selection() {return selected;},
    get value() {return input.value;},
    restore(row,text) {
      set(row?.id,row?.name);
      if (!row) input.value = text;
    },
    needsNames:()=>!selected && input.value.trim() && !/^[0-9][A-Z0-9]{6}$/i.test(input.value.trim()),
    resolve() {
      const value = input.value.trim().toUpperCase();
      if(!value) return '';
      if(selected && input.value===selected.name && /^[A-Z0-9]{7}$/.test(selected.id)) {close();return selected.id;}
      if(/^[0-9][A-Z0-9]{6}$/.test(value)) {set(value);return value;}
      const choices = matches(rows,value,...dates());
      if(choices.length===1) {set(choices[0].id);return choices[0].id;}
      input.focus();
      show();
      return null;
    },
  };
}
