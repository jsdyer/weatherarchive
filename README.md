# Weather Archive

Compare Canadian daily station observations from Environment and Climate Change Canada. Search by place, station name, climate ID or nearby coordinates, pick one or two stations, and query up to 30 years per comparison. The charts and CSV keep daily gaps visible. Temperature normals use the same station ID and the ECCC 1981–2010 monthly mean series where available.

Run locally with `python3 -m http.server` and open http://localhost:8000. The site makes read-only, keyless requests to the MSC GeoMet API. It requires no build or backend. Publish on GitHub Pages using GitHub Actions.

- [Climate observations, normals and station catalogue](https://eccc-msc.github.io/open-data/msc-data/climate_obs/readme_climateobs-geomet_en/)
- [ECCC Data Services End-use Licence](https://eccc-msc.github.io/open-data/licence/readme_en/)

The two name fields search a compact copy of the [ECCC climate station inventory](https://api.weather.gc.ca/collections/climate-stations) in the browser. Try `Halifax Stanfield` for 2009 and again for 2024. Matching records whose listed dates span the chosen period appear first. Different records can overlap. Check the years and choose a specific station when several match. Typing a climate ID still works, including IDs newer than the directory. Search ignores accents and apostrophes. Coordinates and observations continue to use live GeoMet queries.

Refresh the directory with `python3 scripts/import-stations.py`. The importer saves the ECCC response date plus names, province or territory, climate IDs and daily date bounds in `data/stations.json`. It rejects incomplete downloads. Review the diff and run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check` before committing. The Pages workflow publishes the saved directory. The footer shows its date.

A station archive, including a series with a listed last observation date, may have missing values or changes in equipment. The CSV includes ECCC flags for the measurements displayed in the tool.

[Forecast Receipt](https://coolcode.ca/forecastreceipt/) compares saved forecasts with hourly readings at Langley Regional and Halifax Stanfield.

<!-- coolcode:guide -->
Open Was it a white Christmas? and compare December 25 at Halifax Stanfield with Fort Langley. Select a year to distinguish fresh snowfall from snow already on the ground. Search for a station and choose your birthday to repeat this across its archive.
Search by place or station name. Province and archive years help distinguish stations with the same name. Compare rainfall, snowfall, snow depth, gusts, humidity and temperature on matching station dates. Explore published examples from Whitehorse and Yellowknife, Regina and Winnipeg, Halifax and St. John’s, or Toronto and Montréal. Trace and missing values stay visible in the daily tables. Explore 25 Shubenacadie Sam predictions alongside the next 42 days of highs, means, lows and snow depth at Halifax Stanfield. Weather Loom plots these observations in a 25-by-42 grid. Switch measures, then select a cell or use the arrow keys to follow daily conditions.
<!-- /coolcode:guide -->

Choose **Compare last calendar month** to use the selected stations and the complete previous calendar month in your browser’s local calendar. The URL stores the exact dates. ECCC may still have gaps. Changing a station or date clears the old results and download controls until you compare again. When the selected measurement has no matching numeric days, the tool offers up to three other measurements with actual shared dates. For rain and snow, it offers total precipitation first when available and explains the difference.

Daily downloads follow the ECCC continuation links. A failed daily download is labelled separately from a station that returned no readings. CSV export is available after all selected stations finish successfully.

The measurement selector compares matching ECCC local archive dates. The shared URL records the metric and both station IDs. Only numeric readings without a flag or flagged E (estimated) enter the chart and arithmetic. Trace, missing and other flags remain distinct in the tables and CSV. The comparison shows both stations’ coverage and uses shared numeric dates for every reported statistic. Snow depth uses an average, snowfall and rainfall use measured totals, and gust speed uses a maximum. Normals continue to apply only to monthly mean temperatures.

The opening chart compares two stations in four saved periods across eight provinces and territories. Choose a pair, then select a day to inspect both readings and their source flags. The station table and original ECCC queries are available for each pair. An “Explore other measurements” link opens that pair and period in the live comparison. Halifax rainfall also links to the separate 25-winter Halifax Stanfield study.

Published station comparisons use historical values from the GeoMet climate-daily collection. The checked-in `data/station-examples.json` retains station IDs, metric, local dates, original numbers and source flags. Each page links its exact ECCC queries. Run `node scripts/build-examples.mjs` after editing the snapshot, and `node scripts/build-examples.mjs --check` to check the pages and sitemap. The main site and four historical comparisons work with the same static host. The interactive tool makes fresh requests on each station/date query.


## Groundhog Day comparison

The [25-year directory](https://coolcode.ca/weatherarchive/groundhog/) links to individual years and day-level station evidence. The [provincial predictions dataset](https://data.novascotia.ca/resource/4y37-h2yu.json) covers 1999–2023. Each year compares the February 2 prediction to February 3 and the following 41 days. We chose Halifax Stanfield as a consistent airport locality across the series; the station ID changes after 2012. Each yearly page links the original provincial record, ECCC observations and station catalogue metadata. Distance uses a great-circle calculation between the station and the wildlife park’s published GPS point.

The directory can isolate daytime high above freezing, daily mean above freezing, overnight low below freezing or numeric snow depth above zero. The numerator counts qualifying readings; the denominator counts valid numeric readings. No seasonal verdict or historical temperature normal is inferred. The fixed historical study introduces no scheduled feed or live browser requests. To recheck it, run `python3 scripts/collect-groundhog.py`, then `node scripts/build-examples.mjs`; verify the generated pages, sitemap and provenance before committing.

## Weather Loom

[Explore 25 winters of station observations](https://coolcode.ca/weatherarchive/weather-loom/). Each cell corresponds to one ECCC local archive date after Groundhog Day. Choose the high, mean or low temperature, or snow on the ground. The canvas supports arrow keys, Home and End. Native year and day selectors provide the same selection. Copy the address bar to share a reading, such as [the February 4, 2023 mean](https://coolcode.ca/weatherarchive/weather-loom/?date=2023-02-04&metric=mean). The annual tables remain available without JavaScript.

Weather Loom and the annual pages use the same historical source in `data/groundhog.json` and the same normalization in `groundhog/model.mjs`. Pages serves that JSON beside the interface. The Loom fetches it once from the same site and makes no additional station requests when changing metrics or selecting days. The original weather station comparison continues to use live ECCC data.

## Remarkable weather days

The six links in index.html select the station IDs, exact local dates and measure for the matching CoolCode weather facts. Check new selections against ECCC daily observations and flags, then run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check`. Push main to publish through Pages. These dated examples need no scheduled collection.


## Expand or customize the calendar

[Weather on this date](https://coolcode.ca/weatherarchive/christmas/) includes a reviewed December 25 edition. Other station and date combinations query ECCC directly from the browser. A shared link includes the climate ID and selected date. The map of years keeps IDs separate and counts numeric depths, estimates and trace reports for the 2 cm threshold. The source is ECCC MSC GeoMet climate-daily under the ECCC data licence above. Local station values can differ from the published Christmas city summaries.

Add climate IDs from data/stations.json to scripts/christmas-stations.txt. Run `python scripts/christmas.py` after the next Christmas or when reviewing revisions. Check reported coverage, flags and christmas/dec25.json before publishing. To change the shortcuts edit christmas/date.mjs. Run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check`, preview locally and push to main for the Pages workflow. The saved examples stay dated until a reviewed refresh.
