import {ipma,climateId,canadaUrl,canadianStations,canadianReadings,portugalData,matches,difference,closest} from './model.mjs'

const $ = id => document.getElementById(id)
const label = (tag,text) => Object.assign(document.createElement(tag),{textContent:text})
const collection = $('canadaSource').href
const params = new URLSearchParams(location.search)
const presets = [
  ['8202251','Halifax/Stanfield Intl'],['1104570','Langley Regional'],
  ['8403505',"St. John's International"],['1108395','Vancouver International']
].map(([id,name])=>({id,name,region:'Canada'}))
const shortDate = new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short'})
const stamp = hour => shortDate.format(new Date(hour))+' '+hour.slice(11,16)
let canada = [], portugal = [], hours = [], first, second, pending, directoryIssue = ''
let country = params.has('local') ? 'local' : 'ca'
let firstId = params.get(country) || (country === 'ca' ? '8202251' : '1200522')
let secondId = params.get('pt') || '1200535'
let metric = params.get('metric') === 'humidity' ? 'humidity' : 'temp'
let readings = []
const unit = () => metric === 'temp' ? ' °C' : '%'
const gapUnit = () => metric === 'temp' ? ' °C' : ' pp'
const show = (value,isGap=false) => Number.isFinite(value) ?
  value.toFixed(metric==='temp' || isGap ? 1 : 0)+(isGap ? gapUnit() : unit()) : '—'

async function fetchJson(url, signal) {
  const response = await fetch(url,{
    signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
    credentials:'omit',referrerPolicy:'no-referrer'
  })
  if (!response.ok) throw new Error('Report unavailable')
  return response.json()
}

async function refresh() {
  $('refresh').disabled = true
  $('dashboard').hidden = true
  pending?.abort()
  $('status').textContent = 'Fetching the latest 24 hours from IPMA…'
  try {
    const [catalogue, reports] = await Promise.all([
      fetchJson(ipma+'stations.json'), fetchJson(ipma+'observations.json')
    ])
    const loaded = portugalData(catalogue,reports)
    hours = loaded.hours
    portugal = loaded.stations
  } catch {
    $('status').textContent = 'Could not load Portuguese observations. Try refreshing or check the IPMA links below.'
    $('refresh').disabled = false
    return
  }
  $('status').textContent = 'Getting the Canadian station list…'
  directoryIssue = ''
  try {
    canada = canadianStations(await fetchJson(canadaUrl(hours)))
    if (!canada.length) throw new Error('Empty directory')
  } catch {
    canada = []
    directoryIssue = 'The Canadian list is unavailable. Try a preset, enter a climate ID or select Portugal for both stations.'
  }
  $('status').textContent = 'Latest IPMA hour · '+shortDate.format(new Date(hours.at(-1)))+' '+hours.at(-1).slice(0,4)+' at '+hours.at(-1).slice(11,16)+' UTC'
  $('availability').textContent = portugal.length+' Portuguese stations with reports. '+(directoryIssue ||
    canada.length+' Canadian stations reported at '+stamp(hours.at(-2))+' UTC. Type a name or ID, then select a station.')
  for (const p of presets) if (!canada.some(s=>s.id===p.id)) canada.push(p)
  first = null
  $('refresh').disabled = false
  $('metric').value = metric
  $('dashboard').hidden = false
  selectPair(country, firstId, secondId)
}

function populate(n) {
  const select = $('station'+n), query = $('search'+n).value.trim()
  const canadian = n===1 && country==='ca'
  const id = n===1 ? firstId : secondId
  const options = (canadian ? canada : portugal).filter(s=>matches(s,query))
  const typed = query.toUpperCase()
  if (canadian && climateId.test(typed) && !options.some(s=>s.id===typed)) {
    options.push({name:'Look up climate ID', id:typed, region:'Canada'})
  }
  const choices = options.map(s=>new Option(s.name+' · '+(canadian ? '' : s.region+' · ')+s.id, s.id))
  select.replaceChildren(...choices)
  if (options.some(s=>s.id===id)) select.value = id
  else {
    const prompt = new Option(choices.length ? 'Choose from '+choices.length+' matches' : 'No stations found', '')
    prompt.disabled = true
    select.prepend(prompt)
    select.value = ''
  }
  return options
}

function selectPair(nextCountry, a, b) {
  country = nextCountry
  $('country').value = country
  $('search1').placeholder = country==='ca' ? 'Station name or climate ID' : 'Name, region or station ID'
  const selected = portugal.find(s=>s.id===b)
  second = selected ?? portugal.find(s=>s.id==='1200535') ?? portugal[0]
  secondId = second.id
  firstId = country==='ca' ? (climateId.test(a) ? a : '8202251') :
    (portugal.find(s=>s.id===a) ?? portugal.find(s=>s!==second) ?? second).id
  if (country==='ca' && !canada.some(s=>s.id===firstId)) {
    canada.push({id:firstId,name:'Climate ID',region:'Canada'})
  }
  $('search1').value = $('search2').value = ''
  populate(1)
  populate(2)
  $('problem').textContent = !selected || a!==firstId ? 'One station was unavailable. Check the current selection above.' : ''
  loadReference()
}

async function loadReference() {
  pending?.abort()
  pending = null
  $('canadaSource').href = collection
  if (country === 'local') {
    first = portugal.find(s=>s.id===firstId)
    render()
    return
  }
  const url = canadaUrl(hours,firstId)
  $('canadaSource').href = url
  if (first?.region==='Canada' && first.id===firstId && first.series.some(p=>p.name)) {
    render()
    return
  }
  const controller = new AbortController()
  pending = controller
  const station = canada.find(s=>s.id===firstId)
  first = {...station,series:hours.map(()=>({temp:null,humidity:null}))}
  render()
  try {
    const response = await fetchJson(url, controller.signal)
    if (controller.signal.aborted) return
    const result = canadianReadings(hours,firstId,response)
    if (result.name!==firstId) {
      first = result
      station.name = result.name
      populate(1)
    }
    if (!result.series.some(p=>p.temp!==null || p.humidity!==null)) {
      $('problem').textContent = 'No hourly readings for that climate ID. Try another Canadian station or compare two in Portugal.'
    }
  } catch {
    if (controller.signal.aborted) return
    $('problem').textContent = 'Canadian reports did not load. Refresh, choose another station or compare two places in Portugal.'
  }
  pending = null
  render()
}

function render() {
  const search = new URLSearchParams({[country]:firstId,pt:secondId,metric})
  $('share').href = '?'+search
  history.replaceState(null,'','?'+search+location.hash)
  $('period').textContent = $('metric').selectedOptions[0].textContent+' · '+stamp(hours[0])+' – '+stamp(hours.at(-1))+' UTC'
  $('timing').textContent = (country==='ca' ?
    'IPMA averages each hour. Canada reports at the hour. Both use UTC, so local times differ.' :
    'Both series show IPMA hourly averages in UTC.')+' Gaps indicate missing reports.'+
    (metric==='humidity' ? ' Humidity differences are in percentage points (pp).' : '')
  $('label1').textContent = $('a').textContent = first.name
  $('label2').textContent = $('b').textContent = second.name
  readings = hours.map((hour,i)=>{
    const a = first.series[i][metric], b = second.series[i][metric]
    return {hour,i,a,b,gap:difference(a,b)}
  })
  const shared = readings.filter(r=>r.gap!==null)
  const latest = shared.at(-1)
  const stats = $('stats')
  stats.replaceChildren()
  if (first===second) {
    stats.textContent = 'Both lines show the same station. Choose another place to see a difference.'
  } else if (latest) {
    const largest = shared.reduce((a,b)=>a.gap>=b.gap ? a : b)
    const average = shared.reduce((sum,row)=>sum+row.gap,0)/shared.length
    for (const [title,value] of [
      ['Latest gap · '+stamp(latest.hour),show(latest.gap,true)],
      ['Average gap · '+shared.length+' shared hour'+(shared.length===1?'':'s'),show(average,true)],
      ['Widest gap · '+stamp(largest.hour),show(largest.gap,true)]
    ]) {
      const card = document.createElement('div')
      card.append(label('small',title),label('strong',value))
      stats.append(card)
    }
  } else {
    stats.textContent = pending ? 'Loading Canadian reports…' : 'No shared hours for this measure. Try switching the measure or station.'
  }
  $('rows').replaceChildren(...readings.map(r=>{
    const tr = document.createElement('tr')
    const th = label('th',stamp(r.hour))
    th.scope = 'row'
    tr.append(th,label('td',show(r.a)),label('td',show(r.b)),label('td',show(r.gap,true)))
    return tr
  }))
  $('hour').value = latest?.i ?? readings.findLast(r=>r.a!==null || r.b!==null)?.i ?? 23
  draw()
  rank()
}

function rank() {
  const {matchedHours,ranked} = closest(first,portugal,metric)
  $('explanation').textContent = pending ? 'Waiting for Canadian reports…' :
    matchedHours < 12 ? 'Ranking requires at least 12 readings from '+first.name+'. Try another station or measure.' :
    !ranked.length ? 'No other station reported at all '+matchedHours+' reference hours.' :
    'Smallest average absolute gap from '+first.name+' across '+matchedHours+' hours. '+ranked.length+
      ' Portuguese stations reported at every one of those hours. Select a place to compare it above.'
  $('ranking').replaceChildren(...ranked.slice(0,3).map(({station,mean},i)=>{
    const button = document.createElement('button')
    button.className='secondary'
    button.setAttribute('aria-pressed',station===second ? 'true' : 'false')
    button.append(label('strong',(i+1)+'. '+station.name),label('span',station.region+' · '+show(mean,true)+' average gap'))
    button.addEventListener('click',()=>{
      second = station
      secondId = station.id
      $('search2').value = ''
      populate(2)
      render()
      $('period').tabIndex = -1
      $('period').focus()
    })
    return button
  }))
}

function draw() {
  const svg = $('chart')
  const width = svg.clientWidth, height = svg.clientHeight
  if (!width || !readings.length) return
  svg.replaceChildren()
  const points = readings.flatMap(r=>[r.a,r.b]).filter(Number.isFinite)
  const low = points.length ? Math.min(...points) : 0
  const high = points.length ? Math.max(...points) : 1
  const step = Math.max(1,Math.ceil((high-low)/4))
  const min = Math.floor(low)
  const max = min + step*Math.max(1,Math.ceil((high-min)/step))
  const x = i => 43+i*(width-65)/23
  const y = v => 12+(max-v)*(height-46)/(max-min)
  const add = (tag,attrs,content) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag)
    for (const [attr,value] of Object.entries(attrs)) el.setAttribute(attr,value)
    if (content) el.textContent = content
    svg.append(el)
  }
  for (let v=min;v<=max;v+=step) {
    add('line',{x1:x(0),x2:x(23),y1:y(v),y2:y(v),stroke:'var(--line)'})
    add('text',{x:35,y:y(v)+4,'text-anchor':'end'},v+(metric==='temp'?'°':'%'))
  }
  for (const i of (width<530?[0,6,12,18,23]:[0,3,6,9,12,15,18,21,23])) {
    add('text',{x:x(i),y:height-8,'text-anchor':'middle'},hours[i].slice(11,13)+'h')
  }
  for (const key of ['a','b']) {
    const colour = key==='a'?'var(--accent)':'var(--other)'
    let path = '',connected = false
    for (const r of readings) {
      if (r[key]===null) {
        connected = false
        continue
      }
      path += (connected ? 'L':'M')+x(r.i)+' '+y(r[key])
      connected = true
    }
    if (path) add('path',{d:path,fill:'none',stroke:colour,'stroke-width':2.5,'stroke-dasharray':key==='a'?'none':'6 4'})
    for (const r of readings) if (r[key]!==null) add('circle',{cx:x(r.i),cy:y(r[key]),r:3,fill:colour})
  }
  const i = Number($('hour').value), r = readings[i]
  add('line',{x1:x(i),x2:x(i),y1:5,y2:height-25,stroke:'var(--ink)','stroke-dasharray':'3 3'})
  const a = label('span',first.name+' '+show(r.a)), b = label('span',second.name+' '+show(r.b))
  a.className='first'
  b.className='second'
  $('when').textContent = stamp(r.hour)+' UTC'
  $('hour').setAttribute('aria-valuetext',$('when').textContent)
  $('readout').replaceChildren(a,b,label('strong','Gap '+show(r.gap,true)))
}

$('chart').addEventListener('pointerdown',event=>{
  const bounds = $('chart').getBoundingClientRect()
  $('hour').value = Math.round((event.clientX-bounds.left-43)*23/(bounds.width-65))
  draw()
})
new ResizeObserver(draw).observe($('chart'))
$('hour').addEventListener('input',draw)
$('metric').addEventListener('change',e=>{ metric=e.target.value; render() })
$('refresh').addEventListener('click',refresh)
$('country').addEventListener('change',e=>selectPair(e.target.value,
  e.target.value==='ca' ? '8202251' : (secondId==='1200522'?'1200545':'1200522'),secondId))
$('examples').addEventListener('click',e=>{
  const {ca,local,pt} = e.target.dataset
  if (pt) selectPair(ca?'ca':'local',ca ?? local,pt)
})
for (const n of [1,2]) {
  const search = $('search'+n), select = $('station'+n)
  search.addEventListener('input',()=>populate(n))
  search.addEventListener('keydown',e=>{
    if (e.key!=='Enter') return
    const best = populate(n)[0]
    if (best) {
      select.value = best.id
      select.dispatchEvent(new Event('change'))
    } else select.focus()
  })
  select.addEventListener('change',()=>{
    const id = select.value
    if (!id) return
    if (n===1) selectPair(country,id,secondId)
    else {
      secondId = id
      second = portugal.find(s=>s.id===id)
      search.value=''
      populate(2)
      render()
    }
  })
}
refresh()
