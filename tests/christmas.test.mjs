import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {areas, fields, read, nearby, usableYears, decode} from "../christmas/model.mjs";

const load = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const saved = JSON.parse(load("../christmas/dec25.json"));
const directory = new Map(JSON.parse(load("../data/stations.json")).stations.map((s) => [s[0], s]));
const data = saved.stations;

test("every Christmas station is listed once and every row keeps four values and flags", () => {
  const configured = load("../scripts/christmas-stations.txt").trim().split(/\s+/).sort();
  assert.deepEqual(saved.fields, fields);
  assert.deepEqual(Object.keys(data).sort(), configured);
  assert.deepEqual(areas.flatMap(([, ...ids]) => ids).sort(), configured);
  for (const [k, rows] of Object.entries(data)) {
    assert.ok(directory.has(k), k);
    assert.ok(usableYears(rows, 3).length || usableYears(rows, 0).length, k);
    for (const [year, row] of Object.entries(rows)) {
      assert.match(year, /^\d{4}$/);
      assert.equal(row.length, fields.length);
      for (const pair of row) {
        assert.equal(pair.length, 2);
        assert.ok(pair[0] === null || Number.isFinite(pair[0]));
        assert.ok(pair[1] === null || /^[A-Z]$/.test(pair[1]));
      }
    }
  }
});

test("Halifax 1996 stays on the historical ID, later Christmas depths link to a second ID", () => {
  assert.equal(read(data["8202250"][1996], 2).value, -7.6);
  assert.equal(read(data["8202250"][1996], 3).value, 13.1);
  assert.equal(read(data["8202250"][2025], 0).kind, "missing");
  assert.equal(read(data["8202251"][2025], 0).kind, "trace");
  assert.equal(read(data["8202251"][2025], 1).value, 3.2);
  assert.deepEqual(nearby(data, "8202250", 0, 2025)[0],
    {id: "8202251", same: true, year: 2025});
  assert.equal(nearby(data, "8202251", 3, 1996)[0].id, "8202250");
});

test("a blank nearby reading stays blank and a different year is explicitly identified", () => {
  assert.equal(read(data["2101303"][2025], 0).kind, "missing");
  assert.equal(read(data["2101310"][2025], 0).value, 38);
  assert.equal(nearby(data, "2101303", 0, 2025)[0].id, "2101310");
  assert.ok(nearby(data, "1108447", 0, 2025).every((o) => !o.same && o.year < 2025));
  assert.equal(read(data["8103201"][2025], 1).value, 7.4);
});

test("reject mismatched calendar dates, duplicates and missing source fields", () => {
  const row = {CLIMATE_IDENTIFIER: "station", LOCAL_YEAR: 2000, LOCAL_MONTH: 2,
    LOCAL_DAY: 29, LOCAL_DATE: "2000-02-29 00:00:00", ...Object.fromEntries(
      fields.flatMap((f) => [[f, 0], [f + "_FLAG", null]]))};
  const source = (...rows) => decode({numberMatched: rows.length,
    features: rows.map((properties) => ({properties}))}, "station", 2, 29);
  assert.equal(source(row)[2000][0][0], 0);
  assert.throws(() => source(row, row));
  assert.throws(() => source({...row, LOCAL_DATE: "2000-03-29"}));
  assert.throws(() => source({...row, SNOW_ON_GROUND: undefined}));
  assert.throws(() => source({...row, TOTAL_SNOW: "0"}));
});
