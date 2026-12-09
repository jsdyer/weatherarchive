"""Refresh the December 25 station examples. Review coverage before publishing."""

import json, time, sys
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
            or not p["LOCAL_DATE"].startswith(f"{y}-12-25")
            or y in rows
        ):
            raise ValueError(k)
        rows[y] = [[p[n], p[n + "_FLAG"]] for n in fields]
    if not rows:
        raise ValueError("No dates for " + k)
    print(k, len(rows), sum(v[0][0] != None for v in rows.values()), flush=True)
    return k, dict(sorted(rows.items()))


if __name__ == "__main__":
    ids = (root / "scripts/christmas-stations.txt").read_text().split()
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
    (root / "christmas/dec25.json").write_text(
        json.dumps(out, separators=(",", ":")) + "\n"
    )
