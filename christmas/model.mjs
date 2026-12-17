import { observation } from "../model.mjs";
export const fields = [
  "SNOW_ON_GROUND",
  "TOTAL_SNOW",
  "MIN_TEMPERATURE",
  "MAX_TEMPERATURE",
];
export const days = (m, y = 2000) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function read(row, i) {
  const [v, f] = row?.[i] || [null, null];
  const o = observation(
    { [fields[i]]: v, [fields[i] + "_FLAG"]: f },
    fields[i],
  );
  const colour =
    o.kind === "missing"
      ? "blank"
      : o.kind !== "numeric"
        ? "flag"
        : i === 0
          ? v < 2
            ? "low"
            : v < 10
              ? "mid"
              : "high"
          : i === 1
            ? v === 0
              ? "low"
              : v < 5
                ? "mid"
                : "high"
            : v >= 0
              ? "low"
              : v >= -10
                ? "mid"
                : "high";
  return { ...o, colour };
}
export function decode(data, k, m, d) {
  if (data.numberMatched !== data.features.length)
    throw Error("Incomplete response");
  const rows = {};
  for (const { properties: p } of data.features) {
    const date = [p.LOCAL_YEAR, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join("-");
    if (
      !Number.isInteger(p.LOCAL_YEAR) ||
      p.LOCAL_DATE?.slice(0, 10) !== date ||
      d > days(m, p.LOCAL_YEAR) ||
      p.CLIMATE_IDENTIFIER !== k ||
      p.LOCAL_MONTH !== m ||
      p.LOCAL_DAY !== d ||
      rows[p.LOCAL_YEAR]
    )
      throw Error("Unexpected station or date");
    rows[p.LOCAL_YEAR] = fields.map((f) => {
      const value = p[f], flag = p[f + "_FLAG"];
      if ((value !== null && !Number.isFinite(value)) ||
          (flag !== null && typeof flag !== "string"))
        throw Error("Unexpected reading or flag");
      return [value, flag];
    });
  }
  return rows;
}
export function stats(rows, i) {
  const v = Object.values(rows)
    .map((row) => read(row, i).value)
    .filter(Number.isFinite);
  if (i === 0) {
    const trace = Object.values(rows).filter(
      (row) => read(row, 0).kind === "trace",
    ).length;
    const total = v.length + trace,
      hits = v.filter((x) => x >= 2).length;
    if (total)
      return (
        hits +
        " of " +
        total +
        " recorded depths reached 2 cm (" +
        Math.round((100 * hits) / total) +
        "%). " +
        v.length +
        " numeric, " +
        trace +
        " trace. Trace counts below the threshold."
      );
  }
  if (!v.length)
    return "No usable numeric readings for this measure. Try another measure or station.";
  return (
    v.length +
    " numeric readings · " +
    Math.min(...v) +
    " to " +
    Math.max(...v) +
    (i === 1 ? " cm" : " °C")
  );
}

// These IDs are alternatives in the same area. Different sites and editions
// may overlap, even with identical station names. Never join their readings.
export const areas = [
  ["Halifax", "8202250", "8202251", "8202249"],
  ["Vancouver", "1108447", "1108395", "1108446"],
  ["Fort Langley", "1102912"],
  ["Abbotsford", "1100030", "1100031"],
  ["Victoria", "1018620", "1018621"],
  ["Whitehorse", "2101300", "2101303", "2101310"],
  ["Yellowknife", "2204100", "2204101"],
  ["Iqaluit", "2402590", "2402591", "2402592", "2402596"],
  ["Edmonton", "3012205", "3012206", "3012216"],
  ["Calgary", "3031093", "3031092", "3031094"],
  ["Regina", "4016560", "4016566", "4016699"],
  ["Saskatoon", "4057120", "4057152", "4057165"],
  ["Winnipeg", "5023222", "5023226", "502S001", "5023227"],
  ["Ottawa", "6105976", "6106000", "6106001"],
  ["Toronto", "6158350", "6158355", "6158733", "6158731"],
  ["Québec City", "7016294", "701S001", "7016293"],
  ["Montréal", "7025250", "7025251"],
  ["Fredericton", "8101500", "8101505", "8101605"],
  ["Moncton", "8103200", "8103201"],
  ["Sydney", "8205700", "8205701"],
  ["Charlottetown", "8300300", "8300301"],
  ["St. John’s", "8403500", "8403506", "8403505"],
];

export function usableYears(rows, i) {
  return Object.keys(rows).map(Number).filter((y) => {
    const o = read(rows[y], i);
    return o.kind === "numeric" || o.kind === "trace";
  });
}

export function nearby(stations, k, i, y) {
  const [, ...ids] = areas.find((a) => a.includes(k)) || [];
  return ids.filter((id) => id !== k && stations[id]).map((id) => {
    const years = usableYears(stations[id], i);
    const same = years.includes(y);
    return { id, same, year: same ? y : years.at(-1) };
  }).filter((a) => a.year).sort((a, b) =>
    Number(b.same) - Number(a.same) || b.year - a.year);
}
