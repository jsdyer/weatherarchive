"""Refresh the December 25 station examples. Review coverage before publishing."""

import json, time, sys, math
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
from datetime import datetime, timezone

root = Path(__file__).resolve().parents[1]
fields = ["SNOW_ON_GROUND", "TOTAL_SNOW", "MIN_TEMPERATURE", "MAX_TEMPERATURE"]


def one(k):
    url = (
        "https://api.weather.gc.ca/collections/climate-daily/items?CLIMATE_IDENTIFIER="
        + k
        + "&LOCAL_MONTH=12&LOCAL_DAY=25&limit=500&f=json"
    )
    for i in range(3):
        try:
            with urlopen(url, timeout=60) as f:
                data = json.load(f)
            break
        except OSError:
            if i == 2:
                raise
            time.sleep(2 + i)
    rows = {}
    if data["numberMatched"] != len(data["features"]):
        raise ValueError("Incomplete " + k)
    for f in data["features"]:
        p = f["properties"]
        y = p["LOCAL_YEAR"]
        if (
            p["CLIMATE_IDENTIFIER"] != k
            or not isinstance(y, int)
            or p["LOCAL_MONTH"] != 12
            or p["LOCAL_DAY"] != 25
            or not p["LOCAL_DATE"].startswith(f"{y}-12-25")
            or y in rows
        ):
            raise ValueError(k)
        for n in fields:
            value, flag = p[n], p[n + "_FLAG"]
            if value is not None and (type(value) not in (int, float) or not math.isfinite(value)):
                raise ValueError(f"{k} {y} {n}: invalid value")
            if flag is not None and not isinstance(flag, str):
                raise ValueError(f"{k} {y} {n}: invalid flag")
        rows[y] = [[p[n], p[n + "_FLAG"]] for n in fields]
    if not rows:
        raise ValueError("No dates for " + k)
    print(k, len(rows), sum(v[0][0] != None for v in rows.values()), flush=True)
    return k, dict(sorted(rows.items()))


def check_history(old, new):
    """Make station, year or measurement loss visible before replacing the file."""
    if old["fields"] != fields:
        raise ValueError("Review changes to field order")
    for k, history in old["stations"].items():
        if k not in new:
            raise ValueError(f"Removed station {k}")
        for year, row in history.items():
            now = new[k].get(int(year))
            if now is None:
                raise ValueError(f"{k}: missing Christmas {year}")
            for i, (value, flag) in enumerate(row):
                current, current_flag = now[i]
                if (flag == "T" or (value is not None and flag in (None, "E"))) and not (
                    current_flag == "T" or (current is not None and current_flag in (None, "E"))
                ):
                    raise ValueError(f"Review lost reading for {k} {year} {fields[i]}")


if __name__ == "__main__":
    ids = (root / "scripts/christmas-stations.txt").read_text().split()
    if len(set(ids)) != len(ids):
        sys.exit("Duplicate station in Christmas list")
    names = {
        r[0] for r in json.loads((root / "data/stations.json").read_text())["stations"]
    }
    if set(ids) - names:
        sys.exit(str(set(ids) - names))
    with ThreadPoolExecutor(4) as pool:
        stations = dict(pool.map(one, ids))
    out = dict(
        checked=datetime.now(timezone.utc).date().isoformat(),
        fields=fields,
        stations=stations,
    )
    dest = root / "christmas/dec25.json"
    if dest.exists():
        check_history(json.loads(dest.read_text()), stations)
    dest.write_text(
        json.dumps(out, separators=(",", ":")) + "\n"
    )
