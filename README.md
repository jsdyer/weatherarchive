# Weather Archive

Compare Canadian daily station observations from Environment and Climate Change Canada. Explore the station catalogue by coordinates, pick one or two station IDs, and query up to 30 years per comparison. The charts and CSV keep daily gaps visible. Temperature normals use the same station ID and the ECCC 1981–2010 monthly mean series where available.

Run locally with `python3 -m http.server` and open http://localhost:8000. The site makes read-only, keyless requests to the MSC GeoMet API. It requires no build or backend. Publish on GitHub Pages using GitHub Actions.

- [Climate observations, normals and station catalogue](https://eccc-msc.github.io/open-data/msc-data/climate_obs/readme_climateobs-geomet_en/)
- [ECCC Data Services End-use Licence](https://eccc-msc.github.io/open-data/licence/readme_en/)

A station archive, including a series with a listed last observation date, may have missing values or changes in equipment. The CSV includes ECCC flags for the measurements displayed in the tool.

[Forecast Receipt](https://coolcode.ca/forecastreceipt/) compares saved forecasts with hourly readings at Langley Regional and Halifax Stanfield.

<!-- coolcode:guide -->
Compare rainfall, snowfall, snow depth, gusts, humidity and temperature on matching station dates. Explore published examples from Whitehorse and Yellowknife, Regina and Winnipeg, Halifax and St. John’s, or Toronto and Montréal. Trace and missing values stay visible in the daily tables.
<!-- /coolcode:guide -->

Daily downloads follow the ECCC continuation links. A failed daily download is labelled separately from a station that returned no readings. CSV export is available after all selected stations finish successfully.

The measurement selector compares matching ECCC local archive dates. The shared URL records the metric and both station IDs. Only numeric readings without a flag or flagged E (estimated) enter the chart and arithmetic. Trace, missing and other flags remain distinct in the tables and CSV. The comparison shows both stations’ coverage and uses shared numeric dates for every reported statistic. Snow depth uses an average, snowfall and rainfall use measured totals, and gust speed uses a maximum. Normals continue to apply only to monthly mean temperatures.

Published station comparisons use historical values from the GeoMet climate-daily collection. The checked-in `data/station-examples.json` retains station IDs, metric, local dates, original numbers and source flags. Each page links its exact ECCC queries. Run `node scripts/build-examples.mjs` after editing the snapshot, and `node scripts/build-examples.mjs --check` to check the pages and sitemap. The main site and four historical comparisons work with the same static host. The interactive tool makes fresh requests on each station/date query.
