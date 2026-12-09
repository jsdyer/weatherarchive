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
    if (
      p.CLIMATE_IDENTIFIER !== k ||
      p.LOCAL_MONTH !== m ||
      p.LOCAL_DAY !== d ||
      rows[p.LOCAL_YEAR]
    )
      throw Error("Unexpected station or date");
    rows[p.LOCAL_YEAR] = fields.map((f) => [p[f], p[f + "_FLAG"]]);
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
