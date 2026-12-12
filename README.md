# Weather Archive

Compare Canadian daily station observations from Environment and Climate Change Canada. Search by place, station name, climate ID or nearby coordinates, pick one or two stations, and query up to 30 years per comparison. The charts and CSV keep daily gaps visible. Temperature normals use the same station ID and the ECCC 1981–2010 monthly mean series where available.

Run locally with `python3 -m http.server` and open http://localhost:8000. The Canadian page makes read-only, keyless requests to the MSC GeoMet API. It requires no build or backend. Publish on GitHub Pages using GitHub Actions.

- [Climate observations, normals and station catalogue](https://eccc-msc.github.io/open-data/msc-data/climate_obs/readme_climateobs-geomet_en/)
- [ECCC Data Services End-use Licence](https://eccc-msc.github.io/open-data/licence/readme_en/)

The two name fields search a compact copy of the [ECCC climate station inventory](https://api.weather.gc.ca/collections/climate-stations) in the browser. Try `Halifax Stanfield` for 2009 and again for 2024. Matching records whose listed dates span the chosen period appear first. Different records can overlap. Check the years and choose a specific station when several match. Typing a climate ID still works, including IDs newer than the directory. Search ignores accents and apostrophes. Coordinates and observations continue to use live GeoMet queries.

Refresh the directory with `python3 scripts/import-stations.py`. The importer saves the ECCC response date plus names, province or territory, climate IDs and daily date bounds in `data/stations.json`. It rejects incomplete downloads. Review the diff and run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check` before committing. The Pages workflow publishes the saved directory. The footer shows its date.

A station archive, including a series with a listed last observation date, may have missing values or changes in equipment. The CSV includes ECCC flags for the measurements displayed in the tool.

[Forecast Receipt](https://coolcode.ca/forecastreceipt/) compares saved forecasts with hourly readings at Langley Regional and Halifax Stanfield.

<!-- coolcode:guide -->
Open Was it a white Christmas? and compare December 25 at Halifax Stanfield with Fort Langley. Select a year to distinguish fresh snowfall from snow already on the ground. Search for a station and choose your birthday to repeat this across its archive.
Search by place or station name. Province and archive years help distinguish stations with the same name. Compare rainfall, snowfall, snow depth, gusts, humidity and temperature on matching station dates. Explore published examples from Whitehorse and Yellowknife, Regina and Winnipeg, Halifax and St. John’s, or Toronto and Montréal. Trace and missing values stay visible in the daily tables. Explore 25 Shubenacadie Sam predictions alongside the next 42 days of highs, means, lows and snow depth at Halifax Stanfield. Weather Loom plots these observations in a 25-by-42 grid. Switch measures, then select a cell or use the arrow keys to follow daily conditions.
Choose UK weather to play a day on the map. Select Compare extremes to follow the highest and lowest stations through the same day. Switch to Global climate to compare two NOAA station records in different months, or play the monthly ERA5 temperature map and compare the same month a year earlier. In Europe maps, pair cloud cover with precipitation or choose the other run to see two forecasts for the same hour.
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


## International weather

The top navigation keeps Canadian stations, [Compare cities](https://coolcode.ca/weatherarchive/climate/cities/), [Global climate](climate/README.md), [UK weather](https://coolcode.ca/weatherarchive/uk/) and [Europe maps](https://coolcode.ca/weatherarchive/europe/) separate. Pages publishes the main branch on push and after a successful scheduled collection in this repository. The schedule guard covers both collectors and its own schedule.

### Hourly UK replay

Compare two places or choose Compare extremes to see how the leaders differed through the day. Searches first match the local place list or station descriptions. A submitted coordinate pair stays local. The additional place button sends the town name to [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api). Dot positions use geohash cell centres. Outlying stations in the Channel Islands, Ireland and northern France can appear in the UK's nearby results. The Natural Earth 1:50m map was generated with python scripts/met-coast.py ne_50m_admin_0_countries.geojson from the [public country geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson).

**Powered by Met Office data.** The [land observations API](https://datahub.metoffice.gov.uk/docs/o/category/observations/type/land-observations/api-documentation) returns the previous 48 hours. The daily station check normally runs at 03:46 UTC, refreshes overlapping hours and archives readings by date. It uses cached geohashes, not a claim of complete network coverage. Every 28 days a UK coordinate grid discovers locations via the nearest endpoint. The initial discovery took 92 requests plus 143 station requests, within the free 360 calls per UTC day. Do not perform another full import the same day as a discovery. Empty measurements stay empty. Wind is converted from m/s to km/h and visibility from metres to kilometres. The provider time is UTC. status.json stores the order of each observation's fields.

Configure repository secrets METOFFICE_LAND_OBS_API_KEY, METOFFICE_MAP_IMAGES_API_KEY and METOFFICE_MODELS_API_KEY. Run UK weather archive on main for a manual refresh. The first job reads the sources and produces data only. A separate job without the provider keys checks the station records, map manifest and PNG files. Station observations and the forecast manifest stay in Git. Authentication failures in the optional forecast products are reported independently. To check the forecast subscriptions only, run python scripts/met.py --models with those environment variables set locally. No forecasts replace station observations.

* [Europe maps](https://coolcode.ca/weatherarchive/europe/) reads a confirmed [Map Images order](https://datahub.metoffice.gov.uk/docs/f/category/map-images/how-to-build-your-order) for Europe. The two forecast runs start at midnight and noon UTC, and each map is valid for a specific hour from +0 to +24 in three-hour steps. Choose surface temperature, total cloud cover, total precipitation rate or mean sea level pressure. The land/sea mask provides geographical context. The comparison pairs by valid hour, avoiding comparisons of different times. A changed forecast does not establish greater accuracy.
* The 03:46 and 15:46 UTC checks reuse previously collected runs. Run **UK weather archive** with scope **models** for a maps refresh, or **check** to test delivery without changing the archive. The **auto** mode skips land stations if already saved that UTC day. If only a partial model run is available, the previous complete forecast stays in place. During collection, the forecast issue time and parameter come from file metadata. File IDs ending in an absolute time duplicate the relative run entries. The lead is the hour component before the issue-time suffix, checked against the file's available steps.
* [Atmospheric models](https://datahub.metoffice.gov.uk/docs/f/category/atmospheric/overview) checks the run schedule and the availability of orders when the subscription permits access. This tool does not initiate purchases or download metered GRIB files. No order identifiers, credentials or signed request URLs belong in the website.

Open [model start times](https://coolcode.ca/weatherarchive/uk/#runs) to compare the completed run lists for Atmospheric Models and Map Images. Selecting a time highlights which products carried that run at the last check. The two orders and subscriptions are independent. The manual UK weather archive option `atmospheric` checks only `METOFFICE_MODELS_API_KEY`, requesting metadata for /orders and /runs, with and without the default dataSpec. For the UK standard grid it checks the latest file metadata and reports the run and available hours. It never fetches the grid in this diagnostic mode. Read the warnings and counts even when the diagnostic workflow completes. A 403 cannot establish whether there is an active order. Check the [product key](https://datahub.metoffice.gov.uk/profile/subscriptions) and [atmospheric orders](https://datahub.metoffice.gov.uk/atmospheric/orders) separately. See the [official endpoint definitions](https://datahub.metoffice.gov.uk/downloads/api-definitions/atmosphericmodel_versioned_subscriber.json).

Forecast images use a rolling archive. The UK workflow stores each checked set of PNGs in an Actions artifact for seven days, with a new artifact twice daily. The site build recovers the latest one and verifies every map against the saved SHA-256 digests before publishing. If the artifact expires, the build tries the published maps and checks the same digests. An incomplete set prevents deployment, preserving the previous site. This avoids keeping every forecast image in Git history.

For a local checkout run `python scripts/restore_met.py uk/data` and `python scripts/europe_stations.py .` to prepare the same map data. The smaller station directory combines the Met Office locations, GeoNames cities and NOAA stations inside the map. Test locally with `python tests/europe_browser.py`.

Run node --test weather.test.mjs tests/*.test.mjs and python -m unittest discover -s tests -p 'test_*.py'. The UK browser check uses Python Playwright with Chromium, via python tests/uk_browser.py. Set CHROME_BIN if needed.
