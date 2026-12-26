# Weather Archive

Compare Canadian daily station observations from Environment and Climate Change Canada. Search by place, station name, climate ID or nearby coordinates, pick one or two stations, and query up to 30 years per comparison. The charts and CSV keep daily gaps visible. Temperature normals use the same station ID and the ECCC 1981–2010 monthly mean series where available.

Run locally with `python3 -m http.server` and open http://localhost:8000. The Canadian page makes read-only, keyless requests to the MSC GeoMet API. It requires no build or backend. Publish on GitHub Pages using GitHub Actions.

- [Climate observations, normals and station catalogue](https://eccc-msc.github.io/open-data/msc-data/climate_obs/readme_climateobs-geomet_en/)
- [ECCC Data Services End-use Licence](https://eccc-msc.github.io/open-data/licence/readme_en/)

The two name fields search a compact copy of the [ECCC climate station inventory](https://api.weather.gc.ca/collections/climate-stations) in the browser. Try `Halifax Stanfield` for 2009 and again for 2024. Matching records whose listed dates span the chosen period appear first. Different records can overlap. Check the years and choose a specific station when several match. Typing a climate ID still works, including IDs newer than the directory. Search ignores accents and apostrophes. Coordinates and observations continue to use live GeoMet queries.

Refresh the directory with `python3 scripts/import-stations.py`. The importer saves the ECCC response date plus names, province or territory, climate IDs and daily date bounds in `data/stations.json`. It rejects incomplete downloads. Review the diff and run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check` before committing. The Pages workflow publishes the saved directory. The footer shows its date.

A station archive, including a series with a listed last observation date, may have missing values or changes in equipment. The CSV includes ECCC flags for the measurements displayed in the tool.

<!-- coolcode:guide -->
Open Yarn Weather for Toronto in 1995. Honey runs short on September 16. Change 76 row colours to fit the whole year, then print the pattern.
Choose Closest in the Whitehorse and Yellowknife snow depth chart. On February 19, 2007 Whitehorse had 39 cm on the ground and Yellowknife had 40 cm. Choose Largest gap to jump to February 1, when the difference was 27 cm. Copy a link to the day or compare daylight in both city centres in Sun Ledger.
Open Across zero in Canada and choose Toronto & Victoria. In March 1970, Toronto had 17 days with temperatures on both sides of freezing and Victoria had six. Compare Halifax and Vancouver and choose First pair to see where their shared history begins.
Open Both sides of zero and select December. In 2025 Halifax Stanfield had 15 days with a low below freezing and a high above it. Vancouver International had four. Choose another pair and see which years had complete records at both stations.
Open Maple season and choose Sherbrooke & Fort Langley. Compare the same March dates and select a split square to see the high and low at each station. Try your own pair of Canadian stations.
Open Climate matches and choose Halifax Stanfield. Among stations at least 500 km away, Wiarton, Ontario has the closest monthly temperatures. Switch to precipitation or choose winter to see which places move up.
Open Was it a white Christmas? and compare December 25 at Halifax Stanfield with Fort Langley. Jump to 1996 to see the high and low. Try 2025, then follow the link to Stanfield’s later climate ID to distinguish fresh snowfall from snow already on the ground. Search for a station and choose your birthday to repeat this across its archive.
Search by place or station name. Province and archive years help distinguish stations with the same name. Compare rainfall, snowfall, snow depth, gusts, humidity and temperature on matching station dates. Explore published examples from Whitehorse and Yellowknife, Regina and Winnipeg, Halifax and St. John’s, or Toronto and Montréal. Trace and missing values stay visible in the daily tables. Explore 25 Shubenacadie Sam predictions alongside the next 42 days of highs, means, lows and snow depth at Halifax Stanfield. Weather Loom plots these observations in a 25-by-42 grid. Switch measures, then select a cell or use the arrow keys to follow daily conditions.
Choose UK weather to play a day on the map. Select Compare extremes to follow the highest and lowest stations through the same day. Switch to Global climate to compare two NOAA station records in different months, or play the monthly ERA5 temperature map and compare the same month a year earlier. In Europe maps, pair cloud cover with precipitation or choose the other run to see two forecasts for the same hour.
Open UK & Ireland rain and compare Glasgow with Edinburgh. Select a peak to see the rate in both towns at the same time, or search for Dublin and play the map. The three-hour samples show precipitation rates in mm/h. You cannot add them to get a daily total.
Choose Portugal & Canada to compare the last 24 hourly reports in Halifax and Lisbon, or search for your own pair. Pick a Canadian station and see which places in Portugal had the most similar temperatures or humidity over the same hours.
Choose Halifax Stanfield station 8202251 for December 6, 2026. Below the daily observations, open Forecast Receipt for the 11 a.m. temperature check. On longer visits, pick another date with a saved forecast.
Open Madrid & Oslo to compare daily mean temperatures at both stations. Select Closest or Largest gap to inspect a date, then use the arrows to see the surrounding days.

<!-- /coolcode:guide -->

## Exploring the Weather Archive

Select one of four saved station pairs and choose **Play month** to watch the readings day by day. Pause, select a bar or use the arrow keys on the slider to inspect the numbers. The strip under the chart counts how often each station had the higher reading and how many days were tied. Only dates with numeric measurements at both stations count. The comparison uses the same six-decimal precision for ties as the gap shortcuts. Saved examples work without an ECCC request.

Choose **Find a station** to search by name or climate ID. Use **Swap stations** to reverse the difference or **Use station A only** to clear the optional second station. Date shortcuts use the start date and fill in one day, its month or its year. When your dates extend beyond the saved station directory, **Trim to listed dates** keeps the part that falls inside the listed dates of each selected station. Directory bounds can lag and do not guarantee complete readings. You can still request any valid date range.

For two stations, the result shows higher-day counts across the selected range. If it spans several months, **Largest gap in range** and **Closest in range** jump to the relevant month in both tables. Select a tied result again to advance to the next date. Use **Copy comparison link** for the whole period or **Copy link to this day** to share one reading. The comparison URL includes station IDs, measurement and dates. Coordinates from nearby searches stay out of the link.

The Pages build includes the locally hosted fonts and their licences under `weather-loom/fonts/`. After changing the saved comparison markup in `scripts/station-pairs.mjs`, run `node scripts/build-examples.mjs`. Run `node --test weather.test.mjs tests/*.test.mjs` and `node scripts/build-examples.mjs --check` to verify the generated output and calculations. With Playwright for Python and Chromium installed, run `python3 tests/archive_browser.py` to exercise the local search, chart, links and date controls with controlled observations. Set `CHROME_BIN` to use a specific Chromium executable.

## From daily observations to an hourly forecast

[Try Halifax Stanfield on December 6, 2026](https://coolcode.ca/weatherarchive/?a=8202251&from=2026-12-06&through=2026-12-06&metric=MEAN_TEMPERATURE#results). Each station card can open a checked forecast for a date in the selected period. The comparison uses a single hourly ECCC temperature nearest local noon. The daily minimum, mean and maximum span a different interval.

The optional public schedule at `/forecastreceipt/data/station-days.json` loads once for recent periods. Matching uses the ECCC climate ID and station-local date, including at airports with older records under other identifiers. A delayed daily report can still have a usable hourly match. Missing schedule data leaves station comparisons available. The request sends no search terms or coordinates.

Choose **Compare last calendar month** to use the selected stations and the complete previous calendar month in your browser’s local calendar. The URL stores the exact dates. ECCC may still have gaps. Changing a station or date clears the old results and download controls until you compare again. When the selected measurement has no matching numeric days, the tool offers up to three other measurements with actual shared dates. For rain and snow, it offers total precipitation first when available and explains the difference.

Daily downloads follow the ECCC continuation links. A failed daily download is labelled separately from a station that returned no readings. CSV export is available after all selected stations finish successfully.

The measurement selector compares matching ECCC local archive dates. The shared URL records the metric and both station IDs. Only numeric readings without a flag or flagged E (estimated) enter the chart and arithmetic. Trace, missing and other flags remain distinct in the tables and CSV. The comparison shows both stations’ coverage and uses shared numeric dates for every reported statistic. Snow depth uses an average, snowfall and rainfall use measured totals, and gust speed uses a maximum. Normals continue to apply only to monthly mean temperatures.

The opening chart compares two stations in four saved periods across eight provinces and territories. Choose a pair, then select a day to inspect both readings and their source flags. The station table and original ECCC queries are available for each pair. An “Explore other measurements” link opens that pair and period in the live comparison. Halifax rainfall also links to the separate 25-winter Halifax Stanfield study.

Largest gap and Closest compare the absolute daily difference among numeric pairs in the saved example or selected comparison month. Choose a tied shortcut again to cycle through the dates. In a custom comparison, choose a date in the table to inspect it. The day link stores the local date, measure and station pair, or the saved example ID and date. Opening a custom comparison requests fresh station data. Expand **Check the readings at ECCC** for the two daily source queries.

Sun Ledger receives the date and the two GeoNames city IDs only when both station IDs map to distinct, verified cities. The city centres can be far from airport stations. Review the mapping in `comparisons/day-gaps.mjs` against `climate/cities/places.json` when adding examples. The gap and handoff tests run with `node --test tests/day-gaps.test.mjs`. The Playwright helper `tests/gaps_browser.py` uses saved observations to exercise both comparison paths locally.

Published station comparisons use historical values from the GeoMet climate-daily collection. The checked-in `data/station-examples.json` retains station IDs, metric, local dates, original numbers and source flags. Each page links its exact ECCC queries. Run `node scripts/build-examples.mjs` after editing the snapshot, and `node scripts/build-examples.mjs --check` to check the pages and sitemap. The main site and four historical comparisons work with the same static host. The interactive tool makes fresh requests on each station/date query.


## Groundhog Day comparison

The [25-year directory](https://coolcode.ca/weatherarchive/groundhog/) links to individual years and day-level station evidence. The [provincial predictions dataset](https://data.novascotia.ca/resource/4y37-h2yu.json) covers 1999–2023. Each year compares the February 2 prediction to February 3 and the following 41 days. We chose Halifax Stanfield as a consistent airport locality across the series; the station ID changes after 2012. Each yearly page links the original provincial record, ECCC observations and station catalogue metadata. Distance uses a great-circle calculation between the station and the wildlife park’s published GPS point.

The directory can isolate daytime high above freezing, daily mean above freezing, overnight low below freezing or numeric snow depth above zero. The numerator counts qualifying readings; the denominator counts valid numeric readings. No seasonal verdict or historical temperature normal is inferred. The fixed historical study introduces no scheduled feed or live browser requests. To recheck it, run `python3 scripts/collect-groundhog.py`, then `node scripts/build-examples.mjs`; verify the generated pages, sitemap and provenance before committing.

## Yarn Weather

[Fit a Toronto blanket](https://coolcode.ca/weatherarchive/yarn-weather/) or [compare Halifax in 1995](https://coolcode.ca/weatherarchive/yarn-weather/?station=8202250&year=1995). Enter the weight of one full-width row and the available grams of two to nine yarn colours, reserving enough for borders and changes in tension. Select swatches to change the palette. Arrange the original temperature bands from coldest to warmest. Each lower limit is inclusive. Compare the two previews, inspect individual rows with the slider and print the selected checklist, download its daily CSV or save its PNG.

The planner groups equal daily highs and chooses contiguous bands with at least one day per colour. A dynamic program over successive colour and temperature prefixes minimizes the number of dates changing colour. Each ball supplies only whole rows. If no fit exists, the original view still reports shortages. The 365-row Toronto sample moves 76 rows and uses 150, 120, 200, 190 and 70 grams respectively. The start of Honey moves from 20 to 18.9 °C and Poppy from 30 to 27.5 °C.

The fixed [Decade Box edition](https://github.com/jsdyer/decadebox/blob/708332777a6c123bd869afabd7c1bcd64a3a0a67/web/desk-2026-12-18.json) supplies 1995 daily highs for 17 Canadian climate IDs, retrieved December 18, 2026. To reproduce yarn-weather/1995.json, key each station by ID and copy its label to name, province to province and the first entry of each days triple to highs in order. Keep nulls. The selection has 13 complete years. Use a dated source and update the on-page credit for any new edition. The saved data travel with this build. Other stations and years use Weather Archive’s station lookup and the [ECCC daily collection](https://api.weather.gc.ca/collections/climate-daily?lang=en) on demand. The browser sends only the station query to ECCC. It never uploads yarn settings. MAX_TEMPERATURE must be numeric and unflagged, matching the saved series. Any missing or flagged date prevents a fitted export. Leap years include February 29. Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

For a new palette, edit sample in yarn-weather/planner.mjs and the starting limits in yarn-weather/app.mjs. Run `node --test weather.test.mjs tests/*.test.mjs` and `node scripts/build-examples.mjs --check`. Serve the project root over HTTP and call `check_yarn(browser, base)` in tests/yarn_browser.py with a Playwright Chromium browser and the root URL ending in a slash. The Pages job copies yarn-weather and the station inventory on a push to main. This tool adds no credentials, scheduled jobs or server dependencies.

## Weather Loom

[Explore 25 winters of station observations](https://coolcode.ca/weatherarchive/weather-loom/). Each cell corresponds to one ECCC local archive date after Groundhog Day. Choose the high, mean or low temperature, or snow on the ground. The canvas supports arrow keys, Home and End. Native year and day selectors provide the same selection. Copy the address bar to share a reading, such as [the February 4, 2023 mean](https://coolcode.ca/weatherarchive/weather-loom/?date=2023-02-04&metric=mean). The annual tables remain available without JavaScript.

Weather Loom and the annual pages use the same historical source in `data/groundhog.json` and the same normalization in `groundhog/model.mjs`. Pages serves that JSON beside the interface. The Loom fetches it once from the same site and makes no additional station requests when changing metrics or selecting days. The original weather station comparison continues to use live ECCC data.

## Remarkable weather days

The six links in index.html select the station IDs, exact local dates and measure for the matching CoolCode weather facts. Check new selections against ECCC daily observations and flags, then run `node --test weather.test.mjs` and `node scripts/build-examples.mjs --check`. Push main to publish through Pages. These dated examples need no scheduled collection.


## Expand or customize the calendar

[Weather on this date](https://coolcode.ca/weatherarchive/christmas/) includes a reviewed December 25 edition. Other station and date combinations query ECCC directly from the browser. A shared link includes the climate ID and selected date. The map of years keeps IDs separate and counts numeric depths, estimates and trace reports for the 2 cm threshold. The source is ECCC MSC GeoMet climate-daily under the ECCC data licence above. Local station values can differ from the published Christmas city summaries.

The December 17, 2026 edition covers 60 climate IDs. Select a year and measure to see which other saved IDs in the area have a usable reading. A link shows that exact year when available. “Latest” always includes the alternative year. Area links are editorial groupings of distinct records, sometimes from different sites. Counts, downloads and source links stay on one climate ID. Some stations only report temperatures. A blank outside an ID’s reporting years does not establish a snow-free Christmas.

Add climate IDs from data/stations.json to scripts/christmas-stations.txt and the corresponding area in christmas/model.mjs. Run `python scripts/christmas.py` after the next Christmas or when reviewing revisions. Check reported coverage, flags and christmas/dec25.json before publishing. To change the shortcuts edit christmas/date.mjs. The refresh stops if an existing station, year or usable measurement disappears. Check any flagged source revision with ECCC before accepting it. Run `node --test weather.test.mjs tests/*.test.mjs`, `python -m unittest discover -s tests -p test_christmas.py` and `node scripts/build-examples.mjs --check`, preview locally and push to main for the Pages workflow. The saved examples stay dated until a reviewed refresh.


## International weather

The top navigation keeps Canadian stations, [Compare cities](https://coolcode.ca/weatherarchive/climate/cities/), [Global climate](climate/README.md), [UK weather](https://coolcode.ca/weatherarchive/uk/), UK & Ireland rain and [Europe maps](https://coolcode.ca/weatherarchive/europe/) separate. Pages publishes the main branch on push and after a successful scheduled collection in this repository. The schedule guard covers both collectors and its own schedule.

### Portugal and Canada

[Compare hourly reports](https://coolcode.ca/weatherarchive/portugal/) from the Portuguese mainland, Madeira and the Azores with Canada or another Portuguese station. The shared URL restores stations and the measure, then loads the latest window.

The browser requests IPMA [stations](https://api.ipma.pt/open-data/observation/meteorology/stations/stations.json) and [observations](https://api.ipma.pt/open-data/observation/meteorology/stations/observations.json) and the ECCC [GeoMet SWOB](https://api.weather.gc.ca/collections/swob-realtime) station list on opening or refresh. The Canadian picker lists stations with temperature or humidity in a recent hourly report and accepts climate IDs. Only a selected Canadian station needs a day of reports. Search text stays in the browser. No credentials, polling or saved observations. GitHub Pages publishes the static comparison. Run `node --test tests/portugal.test.mjs` to check matching, ranking and missing data.

IPMA provides hourly averages. Canadian reports are taken on the hour. Match UTC labels, skip gaps, and rank Portuguese stations by mean absolute difference only when every available reference hour has a counterpart and at least 12 hours qualify. These short comparisons describe weather, not climate.

Portuguese observations and linked [logo](https://api.ipma.pt/img/www/ipma.17-vertical-logo.png) courtesy of [IPMA](https://www.ipma.pt/), Instituto Português do Mar e da Atmosfera. Keep the source link and logo with this noncommercial display under the [IPMA terms](https://api.ipma.pt/#legal). Contains information licenced under the [Data Server End-use Licence of Environment and Climate Change Canada](https://eccc-msc.github.io/open-data/licence/readme_en/).

### Hourly UK replay

Compare two places or choose Compare extremes to see how the leaders differed through the day. Searches first match the local place list or station descriptions. A submitted coordinate pair stays local. The additional place button sends the town name to [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api). Dot positions use geohash cell centres. Outlying stations in the Channel Islands, Ireland and northern France can appear in the UK's nearby results. The Natural Earth 1:50m map was generated with python scripts/met-coast.py ne_50m_admin_0_countries.geojson from the [public country geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson).

**Powered by Met Office data.** The [land observations API](https://datahub.metoffice.gov.uk/docs/o/category/observations/type/land-observations/api-documentation) returns the previous 48 hours. The daily station check normally runs at 03:46 UTC, refreshes overlapping hours and archives readings by date. It uses cached geohashes, not a claim of complete network coverage. Every 28 days a UK coordinate grid discovers locations via the nearest endpoint. The initial discovery took 92 requests plus 143 station requests, within the free 360 calls per UTC day. Do not perform another full import the same day as a discovery. Empty measurements stay empty. Wind is converted from m/s to km/h and visibility from metres to kilometres. The provider time is UTC. status.json stores the order of each observation's fields.

Configure repository secrets METOFFICE_LAND_OBS_API_KEY, METOFFICE_MAP_IMAGES_API_KEY and METOFFICE_MODELS_API_KEY. Run UK weather archive on main for a manual refresh. The first job reads the sources and produces data only. A separate job without the provider keys checks the station records, map manifest and PNG files. Station observations and the forecast manifest stay in Git. Authentication failures in the optional forecast products are reported independently. To check the forecast subscriptions only, run python scripts/met.py --models with those environment variables set locally. No forecasts replace station observations.

* [Europe maps](https://coolcode.ca/weatherarchive/europe/) reads a confirmed [Map Images order](https://datahub.metoffice.gov.uk/docs/f/category/map-images/how-to-build-your-order) for Europe. The two forecast runs start at midnight and noon UTC, and each map is valid for a specific hour from +0 to +24 in three-hour steps. Choose surface temperature, total cloud cover, total precipitation rate or mean sea level pressure. The land/sea mask provides geographical context. The comparison pairs by valid hour, avoiding comparisons of different times. A changed forecast does not establish greater accuracy.
* The 03:46 and 15:46 UTC checks reuse previously collected runs. Run **UK weather archive** with scope **models** for a maps and UK precipitation refresh, or **check** to test delivery without changing the archive. The **auto** mode skips land stations if already saved that UTC day. If only a partial model run is available, the previous complete forecast stays in place. During collection, the forecast issue time and parameter come from file metadata. File IDs ending in an absolute time duplicate the relative run entries. The lead is the hour component before the issue-time suffix, checked against the file's available steps.
* [Atmospheric models](https://datahub.metoffice.gov.uk/docs/f/category/atmospheric/overview) checks the run schedule and the availability of orders when the subscription permits access. The UK overnight collector can download one metered GRIB2 file per day from the existing subscription. It never places or changes an order. No order identifiers, credentials or signed request URLs belong in the website.

Open [model start times](https://coolcode.ca/weatherarchive/uk/#runs) to compare the completed run lists for Atmospheric Models and Map Images. Selecting a time highlights which products carried that run at the last check. The two orders and subscriptions are independent. The manual UK weather archive option `atmospheric` checks only `METOFFICE_MODELS_API_KEY`, requesting metadata for /orders and /runs, with and without the default dataSpec. For the UK standard grid it checks the latest file metadata and reports the run and available hours. It never fetches the grid in this diagnostic mode. Read the warnings and counts even when the diagnostic workflow completes. A 403 cannot establish whether there is an active order. Check the [product key](https://datahub.metoffice.gov.uk/profile/subscriptions) and [atmospheric orders](https://datahub.metoffice.gov.uk/atmospheric/orders) separately. See the [official endpoint definitions](https://datahub.metoffice.gov.uk/downloads/api-definitions/atmosphericmodel_versioned_subscriber.json).

Forecast images use a rolling archive. The UK workflow stores each checked set of PNGs in an Actions artifact for seven days, with a new artifact twice daily. The site build recovers the latest one and verifies every map against the saved SHA-256 digests before publishing. If the artifact expires, the build tries the published maps and checks the same digests. An incomplete set prevents deployment, preserving the previous site. This avoids keeping every forecast image in Git history.

For a local checkout run `python scripts/restore_met.py uk/data` and `python scripts/europe_stations.py .` to prepare the same map data. The smaller station directory combines the Met Office locations, GeoNames cities and NOAA stations inside the map. Test locally with `python tests/europe_browser.py`.

Run node --test weather.test.mjs tests/*.test.mjs and python -m unittest discover -s tests -p 'test_*.py'. The UK browser check uses Python Playwright with Chromium, via python tests/uk_browser.py. Set CHROME_BIN if needed.

### UK and Ireland precipitation forecasts

Visit https://coolcode.ca/weatherarchive/rain/ and type a town or coordinates for place A or B. Search stays in the browser. Coordinates list the nearest saved places within 100 km. Try 53.33, -6.25, then choose Dublin. Play the map, select a bar or use the slider. The two colours follow A and B through the same forecast times. Find highest picks the highest town at the selected time. The table lists every sample and links to each GeoNames location when available. The shared URL retains both places and the lead time. It flags a newer issue after the daily forecast rolls over.

The map and chart compare model estimates. They are independent of the observations under UK weather and the Map Images product under Europe maps. For example, the midnight 12 December 2026 run forecast 1.38 mm/h in Glasgow and 1.36 mm/h in Edinburgh at 12:00 UTC. The difference was 0.02 mm/h. This compares two instantaneous rates. Snow and hail count by their liquid water equivalent, and showers between samples may be missed.

Edit the default pair and quick comparisons in rain/rain.mjs. Edit the search radius in rain/model.mjs. After changing the navigation or routes run node scripts/build-examples.mjs to regenerate sitemap.xml, then node scripts/build-examples.mjs --check. Run node --test weather.test.mjs tests/*.test.mjs and python3 tests/rain_browser.py with Playwright and Chromium. Set CHROME_BIN to a local Chromium executable if needed.

### UK and Ireland precipitation collection

Powered by Met Office data. The UK weather archive workflow on main checks at 03:46 and 15:46 UTC. Its auto and models modes use the existing METOFFICE_MODELS_API_KEY Actions secret. Set up an active Atmospheric Models order for UK 2 km standard, GB and Ireland, midnight UTC, three-hour steps through +54 hours, total precipitation rate at ground, GRIB2 by level type. No order identifier is needed in this repository. The order summary can list hours through +120. The individual file definition and actual message times govern coverage.

scripts/rain.py reads /orders, /orders/{orderId}/latest and the individual /latest/{fileId} entry. It selects one matching run for the current UTC day, preferring the dated alias. Only that file's /data request passes through the metered endpoint. The short-lived signed download receives no API key. The runner rejects files over 28 MiB and does not retry downloads. A date-only Actions cache marker precedes download, while the current main branch's saved run prevents repeat requests on the same day. An incomplete or unavailable delivery leaves the last good forecast dated as before. The afternoon check can catch a late delivery. After a failed download wait for the next UTC run. Use scope atmospheric for unmetered metadata checks.

The runner decodes GRIB2 with ecCodes. The nine nearest grid centres to each town are located on a sphere using the grid's decoded positions. CoolCode averages their instantaneous surface precipitation rates, converts kg per square metre per second to liquid-equivalent mm/h by multiplying by 3,600 and rounds to two decimals. A missing cell leaves the town's estimate blank. Towns with fewer than nine grid centres within 6 km are excluded so outlying islands cannot borrow distant estimates. The GitHub writer validates uk/data/rain.json against the GeoNames UK and Ireland directory in climate/cities/places.json and additional northern locations in uk/places.json. Add towns to the appropriate source list before the next midnight collection. The delivered series carries the town names and positions so an earlier capture remains usable when these lists change.

The file contains only rounded local estimates for use in the application. Never publish the original GRIB2 file, provider request URLs, credentials or order identifiers. See https://datahub.metoffice.gov.uk/support/faqs under Data Licensing and restrictions on use, and Part IV of the linked terms. Install dependencies with python3 -m pip install -r scripts/requirements-rain.txt and run python3 -m unittest discover -s tests -p 'test_rain.py' to exercise a local GRIB2 round trip without a provider request. Publish the reviewed change on main. The UK weather archive workflow saves validated results and the Pages workflow publishes them automatically.


## Canadian climate matches

[Find a similar climate](https://coolcode.ca/weatherarchive/climate/matches/). Enter part of a station name or browse the full menu. Start with at least 500 km between stations to skip neighbours. Change the minimum distance, province, season or metric. Choose any result to see all 12 monthly values. The page uses a local file. A shared URL includes the stations and filters in the fragment. It never sends your typed search to a weather service.

The source is the [Environment and Climate Change Canada 1991–2020 national climate normals and composite inventory](https://climate.weather.gc.ca/climate_normals/). See [calculation information](https://collaboration.cmc.ec.gc.ca/cmc/climate/Normals/Canadian_Climate_Normals_1991_2020_Calculation_Information.pdf) and the [ECCC data licence](https://eccc-msc.github.io/open-data/licence/readme_en/). ECCC does not endorse this analysis. This fixed historical reference uses all composites with 12 daily average temperature normals. Precipitation comparisons require 12 published monthly precipitation normals on both sides, with no missing values imputed. The importer keeps the individual element codes. Periods of record can be shorter than 30 years.

For each selected month take the absolute difference in average daily temperature or total precipitation. Give months equal weight and rank by the mean of these differences. Combined mode adds the two ranks among eligible candidates, giving equal positions for ties. Remaining ties sort alphabetically. Distances use the haversine formula on the mean of each composite's distinct inventory coordinate pairs, so they approximate station-to-station distances. The calculation ignores wind, humidity and extremes.

Run `python3 scripts/climate_matches.py` to replace the 1991–2020 reference from both national CSV products after ECCC corrections. Review the diff and date. The file is a historical edition, independent of the UK and global schedules. Update examples in climate/matches/app.mjs if desired. Test with `node --test weather.test.mjs tests/*.test.mjs` and `node scripts/build-examples.mjs --check`. A push to main publishes the static page and the snapshot together.

## Compare a particular month

[Which other month feels like July in Halifax?](https://coolcode.ca/weatherarchive/climate/matches/#from=NS-halifax-stanfield-airport&season=July&metric=both&target=any) Use Period or month to rank station–month pairs by temperature, precipitation or the sum of their separate ranks. The best month for each station appears once. Equal totals within one station favour January over later months. Restrict the second month to compare two specific months or only the same calendar month. Two coloured rings mark the months used in the score. The slider still reads both traces for the same month. Month totals for precipitation can vary with month length.

## Climate history

[Climate history](https://coolcode.ca/weatherarchive/climate/history/) compares 2° × 2° GISTEMP v4 monthly land–ocean temperature departures starting January 1880. Enter a city or coordinates, choose a month, select a span and inspect any year on the colour strips. The base is the local 1951–1980 average for each calendar month. Whole-year departures require all 12 monthly estimates and weight them equally. Missing values appear as gaps. Use the original ERA5 Compare cities tool for recent absolute air temperatures.

GISTEMP Team, 2026. [GISS Surface Temperature Analysis version 4](https://data.giss.nasa.gov/gistemp/), NASA Goddard Institute for Space Studies. [Download date, SHA-256, source and latest included month](climate/history/index.json). [Lenssen et al., 2024, A GISTEMPv4 observational uncertainty ensemble](https://doi.org/10.1029/2023JD040179). Uses estimates with 1,200 km smoothing, including ocean temperatures in coastal cells. GeoNames places are attributed in the [climate notes](climate/README.md).

Run `python scripts/temperature_history.py` with the weekly Global climate archive dependencies. The weekly workflow checks for a new release when the most recent complete month is missing. It retains earlier months as revised by NASA. A gzip-compressed source file can also be supplied as an argument. This public feed requires no key. The importer validates the grid, time axis, scale and reference period and stores one file for each latitude row, from 89° south to 89° north. Each month has 180 little-endian signed 16-bit anomalies in hundredths of a degree Celsius from 179° west to 179° east. 32767 denotes no estimate. The browser loads at most two bands per pair.

## Both sides of zero

[Compare monthly counts](https://coolcode.ca/weatherarchive/climate/freezing/#a=halifax&b=vancouver&month=12&source=eccc) at 12 Canadian locations in 2016–2025. One qualifying day has a minimum strictly below 0 °C and a maximum strictly above it. Touching zero is insufficient. One incomplete day makes the whole month unavailable. Each pair of bars uses only years in which both locations have that month available. The year table keeps individual complete counts visible even when a pair is missing.

The baseline is a fixed extract from [ECCC GeoMet](https://api.weather.gc.ca/collections/climate-daily) under the ECCC licence linked above. Each station links to its source. Edit `scripts/freezing-locations.json` to change dates or stations, checking the climate ID and coordinates. Run `python3 scripts/freezing.py --source eccc` to rebuild. Review coverage and update examples before publishing. The station, month and source travel in the shared URL.

[Weather Data by Visual Crossing](https://www.visualcrossing.com/) is available [beside the ECCC comparison](https://coolcode.ca/weatherarchive/climate/freezing/#a=halifax&b=vancouver&month=12&source=visualcrossing) and in the [monthly JSON](https://coolcode.ca/weatherarchive/climate/freezing/visualcrossing.json). Select December and open the comparison by source. For Vancouver in December 2025, ECCC at Vancouver International records four qualifying days. Visual Crossing gives zero at the airport coordinates. Counts at a station and a nearby estimate can differ, particularly close to the threshold.

The second source uses [Visual Crossing Weather](https://www.visualcrossing.com/) at the same coordinates. It can combine nearby stations. For this non-commercial comparison, collect sequentially in a trusted environment with `VISUAL_CROSSING_API_KEY` supplied privately to `python3 scripts/freezing.py --source visualcrossing`. Check the active allowance before running. Never put the key in a command, source file, browser, log or public URL. Do not publish daily observations. Only after successful validation of the attributed monthly counts, list `"visualcrossing"` after `"eccc"` in `climate/freezing/sources.json`. Keep the credit and link on the chart, year table and in the JSON. Verify the source picker and keep the two series distinct. The station workflow remains manual. The Canadian community collection below is a separate, time-limited import.

For a manual refresh on GitHub, store `VISUAL_CROSSING_API_KEY` as an Actions secret. Choose **Review monthly freezing counts** on main. The first job reserves the full station allowance including possible retries in the same ledger as the community comparison. A separate read-only job processes one request at a time. Rerun all jobs for a fresh allowance on a retry. The initial 12 locations over 2016–2025 cover 43,836 days. The only downloadable artifact is `monthly-freezing-counts` containing the attributed JSON. Review this file before copying it to `climate/freezing/visualcrossing.json`. Compare any gaps with the previous capture. A failed request leaves the public dataset unchanged.

Run `python3 -m unittest discover -s tests -p test_freezing.py`, `node --test tests/freezing.test.mjs` and `python3 tests/freezing_browser.py`. The Pages workflow publishes the climate folder after a push to main. Verify the live page, attribution and JSON after publication.

## Maple weather

[Maple season](https://coolcode.ca/weatherarchive/climate/sap/) compares January through May in up to 30 years at one or two Canadian climate IDs. [Sherbrooke and Fort Langley in March](https://coolcode.ca/weatherarchive/climate/sap/#id=7028123&other=1102912&first=2015&last=2026&date=2024-03-08&month=3) show common dates and days classified at only one station. Totals require usable daily pairs at both stations. Streaks use all usable dates at the respective station. Split colours retain gaps and the CSV exports both sets of daily values. A day counts when its low is strictly below zero and its high is strictly above. Missing data and unusable flags break streaks. ECCC estimates count and are labelled. Daily extrema do not establish the order of events, sap flow or syrup production.

The archive action runs `python scripts/maple_days.py` for six station examples, rolling forward each July. Add `--force` to recheck earlier values. Custom requests go directly from browser to ECCC GeoMet with the chosen station and interval. Use the ECCC query link to check the rows. See the ECCC links above for API and licence details.

Run `node --test weather.test.mjs tests/*.test.mjs` and `node scripts/build-examples.mjs --check`. After installing Playwright, run `python tests/history_browser.py` locally or pass `--live` for the published views. Optionally set CHROMIUM_PATH to a local browser executable.

## AEMET and MET Norway observations and failed checks

Use the [AEMET OpenData](https://opendata.aemet.es/) API key and just the [Frost](https://frost.met.no/authentication.html) client ID for public observations. Each station needs at least 24 readings in the previous 31 days with a recent value. Madrid airport 3129 uses tmed. Oslo Blindern SN18700:0 uses mean(air_temperature P1D). Dates, units and station IDs are checked independently. Only Frost quality codes 0, 1, 2 or 4 enter comparisons. See [Frost quality codes](https://frost.met.no/dataclarifications.html).

Add `AEMET_API_KEY` and `FROST_CLIENT_ID` under Settings → Secrets and variables → Actions → Repository secrets.
Open the [comparison](https://coolcode.ca/weatherarchive/station-days/).
The Pages workflow runs `scripts/provider.py` after successful UK and global climate jobs and on main builds. After replacing a key, run
`pages.yml` manually on main. Check the workflow summary and the public
[`api-health.json`](https://coolcode.ca/weatherarchive/api-health.json) receipt. Each row reports
a secret name, status, UTC check time and last successful capture time. A missing
or rejected credential, quota limit, provider outage or invalid response produces
an error annotation. The workflow can still deploy the receipt and last validated
observations. No private value or raw error message belongs in those files.

The AEMET row also includes an advisory `expiryWindow`. During the existing
check, the runner looks for an integer [JWT expiration time](https://www.rfc-editor.org/rfc/rfc7519#section-4.1.4)
in the key. Only the smallest matching window is published (`within7`, `within14`,
`within30` or `within60` days), or `over60`, `expired` or `unknown`. The runner
discards the exact time and other claims. This unverified hint has no effect on
the API check. An opaque key or unreadable date leaves expiry unknown. A
configured key with an unknown expiry, a passed deadline or 60 days or less
remaining triggers a workflow warning. Check the provider, update the Actions
secret if needed and rerun the workflow to verify both fields.

Local builds and tests do not need the credentials. Run `python3 tests/provider_browser.py`
with Playwright and Chromium after building to check both widths and a simulated rejection.
Set `LIVE=1` to check the public comparison without simulating an outage.

### Canadian community comparison

The initial coverage check uses 19 coordinates from Natural Resources Canada’s [Canadian Geographical Names Database](https://app.geo.ca/en-ca/map-browser/record/e27c6eba-3c5d-4051-9db2-082dc6411c2c) under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). The source identifiers in `scripts/canada-pilot.json` identify community reference points. They are distinct from the airport and climate station locations in the station comparison.

[Across zero in Canada](https://coolcode.ca/weatherarchive/climate/freezing/ca/#a=FEUZB&b=JBOBQ&month=03&year=1970) uses the same strict daily test and complete-month rule as the station view. [Weather Data by Visual Crossing](https://www.visualcrossing.com/) covers January 1970 through November 2026 where available. Values are estimates at each named point, may use other stations and may be missing or inaccurate. They come without warranty. Use official sources for weather warnings and safety decisions. No daily temperatures, query URLs with credentials or raw responses are retained.

Compare [Langley and Vancouver in 2016–2025](https://coolcode.ca/weatherarchive/climate/freezing/ca/#a=JAPSJ&b=JBRIK&period=annual&years=2016-2025) for 31.2 and 15.3 qualifying days per year. Select a calendar year or season to sum the same published monthly counts in the browser. The comparison uses only pairs with every month complete. Winter uses the year of its February, so the 2016–2025 filter starts with December 2015 for winter. Spring is March to May, summer is June to August and autumn is September to November. The study covers 56 calendar years through 2025 and 56 winters ending in 1971 through 2026. No extra provider requests or additional data files are needed.

The directory has 15,966 distinct points across all 13 provinces and territories. It selects settlement types in the December 23, 2026 Canadian Geographical Names Database release and excludes duplicate features, repeated coordinates and similar names within 12 km in one province or territory. It is not a population count. The source date does not imply every place existed throughout the weather series. Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Collection order draws on [GeoNames cities500](https://www.geonames.org/) via Nightfinder under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Run `python3 scripts/freezing_places.py --output candidate.json` to review a new edition. Reconcile IDs, names and coordinates against the existing results before adopting a changed directory and updating its digest.

The [coverage index](https://coolcode.ca/weatherarchive/climate/freezing/ca/index.json) appends observed and checked month counts to each directory row. Each attributed file in `climate/freezing/ca/data/` groups IDs by their last two letters. Each ID has 683 entries from January 1970 through November 2026. Null means unavailable or pending. The block dates record when we checked each interval. Both location averages use the same years in the selected month. The pilot was reviewed once, then loaded with `python3 scripts/canada_archive.py seed --pilot monthly-pilot.json`. Do not seed a second time.

The **Canadian monthly counts** workflow takes opportunities to run after successful UK weather updates on main, including the twice-daily schedule and manual or watchdog dispatches. It also accepts direct manual dispatch. It has its own queue and does not hold up the UK publication. It fetches recent coverage first and then works backwards in date ranges. A single shared concurrency group serializes both Visual Crossing workflows. Only the collection step receives the provider secret. Each run first reserves at most 4.2 million daily rows on main, with at most 8.5 million rows reserved in a rolling day. A short manual check caps this at 160,000. A cancelled run or manual station study holds its reservation for 30 hours. The community collector counts attempted days even on failure and releases unused capacity on completion. The windows leave room for the initial checks. Avoid unrelated imports on the same account.

Only validated monthly counts and collection status are committed. New results dispatch the regular Pages checks and publication. Quota responses pause the queue. A refused credential or unexpected charge blocks automatic requests until reviewed. Check `scripts/canada-progress.json` before clearing a block or retrying any of the failed ranges. Review the account before changing the allowance or approaching the stop date. Community collection stops when all ranges are checked or retries are exhausted. Both workflows stop making new requests on March 20, 2027 UTC. A scheduled trigger after the cutoff performs no provider requests.

Run `python3 scripts/canada_archive.py validate`, `python3 -m unittest discover -s tests`, `node --test tests/*.test.mjs weather.test.mjs`, `python3 tests/canada_freezing_browser.py` and `node scripts/build-examples.mjs --check` before publication. Verify the live directory and a linked monthly file after deployment.

## Browser download size

The global station directory stores IDs, names, coordinates and coverage years in separate columns. The browser restores the original station order. The complete public JSON keeps its address and is the fallback when streaming decompression or the smaller copy is unavailable. No new service is needed.

After staging the site, run `python3 scripts/browser_copy.py dist/climate` once on the fresh copy. The build compares gzip sizes and warns if an optimized file exceeds 2,700,000 bytes. This is a project performance target. After building, run `node tests/check-downloads.mjs` to compare every decoded field with the original and exercise fallback responses.
