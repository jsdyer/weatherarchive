"""Rebuild the bounded 1999–2023 Shubenacadie Sam historical source receipt."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request,urlopen
import json
import os
import time
ROOT=Path(__file__).resolve().parents[1]
API="https://api.weather.gc.ca/collections/"
PREDICTIONS="https://data.novascotia.ca/resource/4y37-h2yu.json"
FIELDS=["MAX_TEMPERATURE","MEAN_TEMPERATURE","MIN_TEMPERATURE","SNOW_ON_GROUND"]
IDS=["8202250","8202251"]


def get(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url,headers={"User-Agent":"CoolCode historical station comparison"}),timeout=35) as response:
                return json.load(response)
        except OSError:
            if attempt==2:raise
            time.sleep(1+attempt)


def endpoint(collection,params):
    return API+collection+"/items?"+urlencode({**params,"f":"json"})


def collect():
    source=get(PREDICTIONS+"?"+urlencode({"$limit":1000,"$order":"year"}))
    rows=[r for r in source if 1999<=int(r["year"])<=2023]
    if [int(r["year"]) for r in rows]!=list(range(1999,2024)):raise ValueError("Expected one published prediction per pilot year")
    stations={}
    for climate in IDS:
        u=endpoint("climate-stations",{"CLIMATE_IDENTIFIER":climate})
        station=get(u)["features"]
        if len(station)!=1 or station[0]["properties"]["CLIMATE_IDENTIFIER"]!=climate:raise ValueError("Station record mismatch")
        stations[climate]={"name":station[0]["properties"]["STATION_NAME"],"coordinates":station[0]["geometry"]["coordinates"],"url":u}
    def window(r):
        year=int(r["year"]);climate=IDS[0] if year<=2012 else IDS[1]
        start=date(year,2,3);end=start+timedelta(days=41)
        u=endpoint("climate-daily",{"CLIMATE_IDENTIFIER":climate,"datetime":f"{start}/{end}","limit":100,"sortby":"LOCAL_DATE"})
        daily=get(u)
        if any(link.get("rel")=="next" for link in daily["links"]) or len(daily["features"])!=daily["numberMatched"]:raise ValueError("Truncated daily source")
        days=[]
        for f in daily["features"]:
            p=f["properties"];d=p["LOCAL_DATE"][:10]
            if p["CLIMATE_IDENTIFIER"]!=climate or not start.isoformat()<=d<=end.isoformat():raise ValueError("Unexpected source record")
            days.append([d,*[v for key in FIELDS for v in (p.get(key),p.get(key+"_FLAG"))]])
        if len({x[0] for x in days})!=len(days) or not days:raise ValueError("Missing series or duplicated local date")
        return {"year":year,"prediction":r["prediction"],"station":climate,"from":str(start),"through":str(end),"source":u,"days":days}
    with ThreadPoolExecutor(3) as pool:records=list(pool.map(window,rows))
    output={"retrieved":datetime.now(timezone.utc).date().isoformat(),"predictions":PREDICTIONS,
            "parkSource":"https://wildlifepark.novascotia.ca/plan-your-visit","park":[45+5.570/60,-(63+23.576/60)],
            "stations":stations,"fields":FIELDS,"windows":records}
    path=ROOT/"data/groundhog.json";tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(output,separators=(",",":"))+"\n");os.replace(tmp,path)
    print(f"Saved {len(records)} provincial predictions with {sum(len(r['days']) for r in records)} daily station records.")
if __name__=="__main__":collect()
