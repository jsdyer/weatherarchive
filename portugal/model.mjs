// IPMA keys identify UTC hours. Canadian SWOB also reports between hours.
export const ipma = 'https://api.ipma.pt/open-data/observation/meteorology/stations/'
export const swob = 'https://api.weather.gc.ca/collections/swob-realtime/items'
export const climateId = /^(?=.*\d)[0-9A-Z]{7}$/
const hourMs = 3600000
const canProperties = ['stn_nam-value','clim_id-value','obs_date_tm','air_temp','rel_hum']

export function canadaUrl(hours, id) {
  if (id !== undefined && !climateId.test(id)) throw new Error('Invalid Canadian station ID')
  const url = new URL(swob)
  // A directory from the preceding hour usually contains more reports than the latest.
  const params = {
    datetime: id ? hours[0] + '/' + hours.at(-1) : hours.at(-2),
    properties: [...canProperties, ...(id ? ['air_temp-uom','air_temp-qa','rel_hum-uom','rel_hum-qa'] : [])].join(','),
    skipGeometry:'true',limit:'3000', f:'json'
  }
  if (id) params['clim_id-value'] = id
  url.search = new URLSearchParams(params)
  return url.href
}

export function canadianStations(data) {
  const stations = new Map()
  for (const {properties:p} of data.features) {
    const id = p['clim_id-value'], name = p['stn_nam-value']
    if (climateId.test(id) && name && (Number.isFinite(p.air_temp) || Number.isFinite(p.rel_hum))) {
      stations.set(id, {id, name, region:'Canada'})
    }
  }
  return [...stations.values()].sort(byName)
}

function measurement(value, metric) {
  if (!Number.isFinite(value) || value === -99) return null
  if (metric === 'humidity' && (value < 0 || value > 100)) return null
  return value
}

function byName(a,b) {
  return a.name.localeCompare(b.name, 'en', {sensitivity:'base'}) || a.id.localeCompare(b.id)
}

export function portugalData(catalogue, reports) {
  const timestamps = Object.keys(reports)
    .filter(key => /^\d{4}-\d\d-\d\dT\d\d:00$/.test(key))
    .map(key => Date.parse(key + ':00Z')).filter(Number.isFinite)
  if (!timestamps.length) throw new Error('Missing IPMA timestamps')
  const end = Math.max(...timestamps)
  const hours = Array.from({length:24}, (_,i) => new Date(end - (23-i)*hourMs).toISOString())
  const stations = []
  for (const {properties, geometry} of catalogue) {
    const id = String(properties.idEstacao), name = properties.localEstacao
    const lon = geometry?.coordinates?.[0]
    if (!/^\d+$/.test(id) || !name || !Number.isFinite(lon)) continue
    const region = lon < -22 ? 'Azores' : lon < -11 ? 'Madeira' : 'Mainland'
    const series = hours.map(hour => {
      const p = reports[hour.slice(0,16)]?.[id]
      return {temp:measurement(p?.temperatura,'temp'), humidity:measurement(p?.humidade,'humidity')}
    })
    if (series.some(p => p.temp !== null || p.humidity !== null)) stations.push({id,name,region,series})
  }
  if (!stations.length) throw new Error('No IPMA stations are reporting')
  return {hours, stations:stations.sort(byName)}
}

export function canadianReadings(hours, id, data) {
  const values = new Map()
  for (const report of data.features) {
    const p = report.properties
    if (p['clim_id-value'] !== id) continue
    const time = Date.parse(p.obs_date_tm)
    if (!Number.isFinite(time) || time % hourMs !== 0) continue
    const quality = key => p[key+'-qa'] === 100 && p[key+'-uom'] === (key === 'air_temp' ? '°C' : '%')
    const temp = measurement(quality('air_temp') ? p.air_temp : null, 'temp')
    const humidity = measurement(quality('rel_hum') ? p.rel_hum : null, 'humidity')
    // Prefer a corrected report, then a regular hourly report, over a minute sample.
    const priority = /-COR\d*-/.test(report.id) ? 2 : report.id.includes('-minute-') ? 0 : 1
    if ((values.get(time)?.priority ?? -1) < priority) {
      values.set(time, {priority,temp,humidity,name:p['stn_nam-value']})
    }
  }
  const series = hours.map(hour => values.get(Date.parse(hour)) ?? {temp:null,humidity:null})
  return {id, region:'Canada', name:series.find(p=>p.name)?.name ?? id, series}
}

export function clean(text) {
  return text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')
}

export function matches(station, query) {
  const alias = station.name.startsWith('Lisboa') ? 'Lisbon' :
    station.name.startsWith('P. Delgada') ? 'Ponta Delgada' : ''
  return clean([station.name, station.region, station.id, alias].join(' ')).includes(clean(query))
}

export function difference(first, second) {
  return Number.isFinite(first) && Number.isFinite(second) ? Math.abs(first-second) : null
}

export function closest(reference, stations, metric) {
  const rows = reference.series.map((p,i)=>({index:i, value:p[metric]})).filter(p=>Number.isFinite(p.value))
  const ranked = []
  if (rows.length >= 12) {
    for (const station of stations) {
      if (station === reference) continue
      const gaps = rows.map(({index,value}) => difference(value,station.series[index][metric]))
      if (gaps.every(Number.isFinite)) ranked.push({station, mean:gaps.reduce((a,b)=>a+b,0)/rows.length})
    }
    ranked.sort((a,b)=>a.mean-b.mean || byName(a.station,b.station))
  }
  return {matchedHours:rows.length, ranked}
}
