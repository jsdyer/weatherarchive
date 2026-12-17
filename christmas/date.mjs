import { resource } from "../model.mjs";
import { fields, days, read, decode, stats, usableYears, nearby } from "./model.mjs";
const $ = (id) => document.getElementById(id),
  el = (t, s) => {
    const e = document.createElement(t);
    e.textContent = s;
    return e;
  };
const pad = (n) => String(n).padStart(2, "0");
const month = (m) =>
  new Date(Date.UTC(2000, m - 1, 1)).toLocaleString("en-CA", {
    month: "long",
    timeZone: "UTC",
  });
const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw Error(r.status);
  return r.json();
};
const q = new URLSearchParams(location.search);
async function start() {
  const [saved, { stations }] = await Promise.all([
    get("./dec25.json"),
    get("../data/stations.json"),
  ]);
  if (saved.fields.join() !== fields.join()) throw Error("Field mismatch");
  const names = new Map(stations.map((r) => [r[0], r])),
    label = ([id, n, p, a, b]) =>
      n + ", " + p + " · " + id + " · " + a.slice(0, 4) + "–" + b.slice(0, 4);
  let k = names.has(q.get("station")) ? q.get("station") : "8202250",
    m = +q.get("month"),
    d = +q.get("day"),
    i = Math.max(0, fields.indexOf(q.get("metric"))),
    y = +q.get("year"),
    rows = {},
    request = 0,
    csv,
    source,
    edition;
  if (
    !Number.isInteger(m) ||
    m < 1 ||
    m > 12 ||
    !Number.isInteger(d) ||
    d < 1 ||
    d > days(m)
  ) {
    m = 12;
    d = 25;
  }
  for (let j = 1; j <= 12; j++) $("month").add(new Option(month(j), j));
  function dates(n) {
    $("day").replaceChildren();
    for (let j = 1; j <= days(+$("month").value); j++)
      $("day").add(new Option(j, j));
    $("day").value = Math.min(n, days(+$("month").value));
  }
  $("month").onchange = () => dates(+$("day").value);
  function choices() {
    const words = $("search").value.toLowerCase().split(/\s+/),
      matches = stations.filter((r) =>
        words.every((w) => label(r).toLowerCase().includes(w)),
      );
    const quick = Object.keys(saved.stations)
      .map((id) => names.get(id))
      .sort((a, b) => a[1].localeCompare(b[1]));
    const list = $("search").value ? matches : quick;
    const select = $("station");
    select.replaceChildren();
    for (const r of list) select.add(new Option(label(r), r[0]));
    if (list.some((r) => r[0] === k)) select.value = k;
    document.querySelector("form button").disabled = !list.length;
  }
  $("search").oninput = choices;
  for (const [name, id] of [
    ["Halifax", "8202250"],
    ["Fort Langley", "1102912"],
    ["Vancouver", "1108447"],
    ["Whitehorse", "2101300"],
    ["Charlottetown", "8300300"],
    ["Toronto", "6158350"],
  ]) {
    const b = el("button", name);
    b.onclick = () => {
      k = id;
      m = 12;
      d = 25;
      i = 0;
      y = 0;
      load();
    };
    $("presets").append(b);
  }
  document.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    k = $("station").value;
    m = +$("month").value;
    d = +$("day").value;
    y = 0;
    load();
    $("heading").scrollIntoView();
  };
  $("metric").onchange = () => {
    i = $("metric").selectedIndex;
    render();
  };
  function share() {
    const u = new URL(location.href);
    u.search = new URLSearchParams({
      station: k,
      month: m,
      day: d,
      metric: fields[i],
      ...(y ? { year: y } : {}),
    });
    history.replaceState(null, "", u);
    $("share").href = u;
  }
  $("year").onchange = () => select(+$("year").value);
  function alternatives() {
    const box = $("choices");
    box.replaceChildren();
    const years = usableYears(rows, i);
    if (!years.includes(y)) {
      const outside = y < +names.get(k)[3].slice(0, 4) ||
        y > +names.get(k)[4].slice(0, 4);
      box.append(el("strong", outside
        ? y + " falls outside this station ID’s reporting years."
        : "No usable reading for this measure in " + y + "."));
    }
    if (m !== 12 || d !== 25 || !saved.stations[k]) return;
    const options = nearby(saved.stations, k, i, y);
    if (!options.length) return;
    box.append(el("div", "Other local records for this measure · each climate ID is separate."));
    for (const {id, year, same} of options) {
      const o = read(saved.stations[id][year], i);
      const value = o.kind === "trace" ? o.text : o.text + (i < 2 ? " cm" : " °C");
      const a = el("a", (same ? "" : "Latest · ") + year + " · " + value +
        " · " + names.get(id)[1] + " (" + id + ") →");
      a.href = "?" + new URLSearchParams({
        station: id, month: m, day: d, metric: fields[i], year,
      });
      box.append(a);
    }
  }
  function select(year) {
    y = year;
    $("year").value = y;
    alternatives();
    share();
    for (const b of $("years").children)
      b.setAttribute("aria-pressed", String(+b.dataset.year === y));
    const date = y + "-" + pad(m) + "-" + pad(d),
      r = rows[y],
      a = el("a", "Open this day in Weather Archive");
    a.href =
      "../?" +
      new URLSearchParams({
        a: k,
        b: "",
        from: date,
        through: date,
        metric: fields[i],
      });
    $("picked").textContent =
      date +
      " · " +
      $("metric").selectedOptions[0].text +
      " · " +
      read(r, i).text +
      " · Details ↓";
    $("detail").replaceChildren(
      el("strong", date + " · " + names.get(k)[1]),
      ...["Ground depth", "New snow", "Daily low", "Daily high"].map((n, j) =>
        el("p", n + " (" + (j < 2 ? "cm" : "°C") + ") · " + read(r, j).text),
      ),
      a,
    );
  }
  function render() {
    $("years").replaceChildren();
    $("year").replaceChildren();
    $("year").disabled = true;
    $("choices").replaceChildren();
    $("picked").textContent = "";
    $("detail").replaceChildren();
    $("legend").replaceChildren();
    $("csv").hidden = true;
    $("status").textContent = stats(rows, i);
    $("edition").textContent = edition;
    share();
    const years = Object.keys(rows).map(Number);
    if (!years.length) return;
    const requested = y;
    const bins = [
      ["Below 2", "2 to under 10", "10 or more"],
      ["None", "Above 0 to under 5", "5 or more"],
      ["0 or warmer", "−10 to below 0", "Below −10"],
    ][Math.min(i, 2)];
    [...bins, "Trace or flagged", "Missing"].forEach((s, n) => {
      const t = el("span", s);
      t.className = ["low", "mid", "high", "flag", "blank"][n];
      $("legend").append(t);
    });
    const csvRows = [
      ["station", "date", ...fields.flatMap((f) => [f, f + "_FLAG"])],
    ];
    for (let j = Math.min(...years); j <= Math.max(...years); j++) {
      if (d > days(m, j)) continue;
      $("year").add(new Option(j, j), 0);
      const v = read(rows[j], i),
        b = el("button", j);
      b.dataset.year = j;
      b.className = v.colour;
      b.append(el("small", v.text));
      b.setAttribute("aria-label", j + " · " + v.text);
      b.onclick = () => select(j);
      $("years").append(b);
      csvRows.push([
        k,
        j + "-" + pad(m) + "-" + pad(d),
        ...fields.flatMap((_, h) => rows[j]?.[h] || [null, null]),
      ]);
    }
    $("year").disabled = false;
    if (Number.isInteger(requested) && requested >= 1800 &&
        requested <= new Date().getFullYear() && d <= days(m, requested) &&
        (requested < years[0] || requested > years.at(-1))) {
      $("year").add(new Option(requested, requested),
        requested < years[0] ? null : 0);
    }
    const exact = Array.from($("year").options).some((o) => +o.value === requested);
    select(exact ? requested : usableYears(rows, i).at(-1) || years.at(-1));
    if (requested && !exact) {
      $("choices").prepend(el("strong", "That year is unavailable for this date. Showing " + y + ". "));
    }
    if (csv) URL.revokeObjectURL(csv);
    csv = URL.createObjectURL(
      new Blob([csvRows.map((r) => r.join(",")).join("\r\n") + "\r\n"], {
        type: "text/csv",
      }),
    );
    $("csv").href = csv;
    $("csv").hidden = false;
  }
  async function load() {
    const token = ++request;
    $("search").value = names.has(k) && !saved.stations[k] ? k : "";
    choices();
    $("month").value = m;
    dates(d);
    $("metric").selectedIndex = i;
    source = resource("climate-daily", {
      CLIMATE_IDENTIFIER: k,
      LOCAL_MONTH: m,
      LOCAL_DAY: d,
      limit: 500,
    });
    $("source").href = source;
    $("heading").textContent = names.get(k)[1] + " · " + month(m) + " " + d;
    document.querySelector("h1").textContent =
      m === 12 && d === 25
        ? "Was it a white Christmas?"
        : "What was the weather on " + month(m) + " " + d + "?";
    rows = {};
    edition = "";
    render();
    $("status").textContent = "Loading station " + k + "…";
    $("metric").disabled = true;
    try {
      if (m === 12 && d === 25 && saved.stations[k]) {
        rows = saved.stations[k];
        edition = "Saved Christmas records checked " + saved.checked;
      } else {
        const data = await get(source);
        if (token !== request) return;
        rows = decode(data, k, m, d);
        edition =
          "Fetched directly from ECCC " + new Date().toISOString().slice(0, 10);
      }
      edition +=
        " · Climate ID " + k + ". Select a square for all four readings below.";
      render();
    } catch {
      if (token === request)
        $("status").textContent =
          "Could not verify this station and date. Open the ECCC records link or try a saved Christmas example.";
    } finally {
      if (token === request) $("metric").disabled = false;
    }
  }
  await load();
}
start().catch(() => {
  $("status").textContent =
    "The station list or saved Christmas records could not load. Try reloading.";
});
