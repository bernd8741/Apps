# Loipenradar

Private hobby project with a publicly accessible, static test interface. No personal address, API key, or automated Bergfex dataset is published.

## Structure
- index.html: self-contained frontend, map, rankings, weather, routing, address lookup, local JSON import.
- README.md: current architecture and development notes.
- Planned: data/areas.json, js/map.js, js/weather.js, js/routing.js, js/reports.js, css/app.css, docs/sources.md and docs/skill.md when the interface stabilizes.

## Sources
- Bergfex, local operators, webcams: outbound links only; trail reports can be imported locally.
- Leaflet + OpenStreetMap: map with a schematic fallback.
- Open-Meteo: five-day point forecasts, model snow depth (not measured depth).
- Nominatim: explicit address search only; chosen address stored locally. Address search is transmitted to the service.
- OSRM public server: approximate driving time, no traffic; coordinates transmitted, local seven-day cache.

## Next steps
1. Test GitHub Pages on phone and desktop and verify network access to third-party services.
2. Verify actual trailhead coordinates and links. Unknown values stay unknown; old reports are flagged after 48 hours.
3. Improve weather overlay (currently labels at individual areas, not continuous weather layers).
4. Confirm permitted live trail report sources, access control for private data, and extend regions.
5. Split stable modules and document reproducible workflows for a future skill.

No full live browser or automated test has yet been confirmed for this online version. Existing Scullking files are untouched.

## v0.8 scheduled operator feed
- `scripts/refresh_reports.py`: dependency-free importer, checks robots.txt, rejects challenge pages and unexpected redirect hosts, extracts only explicitly labelled factual values.
- `data/reports.json`: public feed with per-source retrieval and report timestamps, unknowns preserved.
- `.github/workflows/langlauf-reports.yml` at repository root: runs at 06:17, 12:17, 18:17 UTC; supports manual workflow dispatch. Embedded seven parser assertions run before fetch. First successful live execution has not yet been verified.
- Frontend reads the raw repository JSON on opening and on refresh (scheduled commits may not trigger a Pages rebuild).
- Source publication dates and retrieval dates are separate. Missing dates do not imply freshness. Site snow depth is not necessarily measured at the trail.
- Bergfex remains linked and supported by local JSON import; no automated Bergfex download is enabled because reuse terms are unresolved.
- The strict parser currently supports explicit aggregate kilometres and Teichalm's general snow-depth label; Orthofer's per-trail table needs a validated adapter, and Hebalm's operator points to Bergfex. No inferred totals or invented statuses.
- No live browser check or test execution has been confirmed for v0.8.

## v1.1 – 2026-12-11
- Restored the original 14 destinations. Modriach is marked permanently discontinued per Gemeinde Edelschrott: https://www.edelschrott.gv.at/tourismus/langlaufen/
- Approximate area coordinates, not all exact trailhead/parking coordinates. Dachstein weather and road destination are separated.
- Five-day forecast cards, min/max temperature chart, natural model snow cover, snowfall, sunshine, precipitation and wind. Batch Open-Meteo queries; 30-minute forecast reuse; six-hour offline cache. Optional 24-cell weather raster, explicitly coarse model samples, not radar.
- Road time matrix dynamically includes every area, with local seven-day cache and no live traffic. Address lookup remains explicit and local storage is browser-specific.
- Private Bergfex input: enter or paste a visible original report, review extracted values and source date, then save locally. A URL fragment can offer a private import, requiring user confirmation. No automated Bergfex download is published; its data-use terms still require consultation.
- Official source refresh expanded to 12 destinations; strict parser accepts only explicit facts and preserves last usable values on failure. First confirmed GitHub Actions run 48862206254 succeeded on 11 December 2026: 10 cm general operator snow depth for Teichalm; 4 of 25 trails open or partially open for Ramsau; remaining sources no validated values or unavailable. No publisher report timestamp was detected for these two values. Retrieval time is not equivalent to a measurement/report time.
- GitHub Actions schedule: three times daily and on importer changes; raw feed is loaded on app open and refresh. User-triggered frontend refresh reloads the feed, not the server-side importer.
- 11 Python parser tests and deterministic Playwright smoke tests passed (run 48862861986). Test fixtures cover 14 areas, fallback map, 5-day weather cards, temperature chart, report display, paste import, local persistence, style toggle, address and routing, mobile layout. Separate live Pages integration check is best-effort and results are visible under Actions.
- Remaining gaps: permission/official Bergfex feed, trustworthy per-technique aggregates and per-trail counts for all areas, exact parking coordinates, independent live-service reliability, OneNote source-list reconciliation, authentication for any future private server-side data. Public Pages contains no personal address.

### Verified deployment
GitHub Actions run 48863066173 completed successfully on 11 December 2026. Logs explicitly confirm the public Pages version v1.1, two live operator metrics visible, five forecast cards, real Leaflet tile loading, the optional weather grid, and the live address and road-route matrix. The deterministic browser checks and eleven parser tests also passed. This is a point-in-time integration test; external data services can change or become unavailable.

The reusable maintenance workflow is saved in docs/SKILL.md. It is a repository document, not an installed ChatGPT skill.

## v1.2 – Kartenbedienung und Quellen
- Fixed oversized inline attribution SVG: only the fallback SVG directly inside #map uses full map dimensions; Leaflet's attribution SVG is small. OpenStreetMap attribution stays intact.
- Screen-space marker clusters split as zoom increases; names appear from zoom 10 and colliding label boxes are suppressed. Clicking a cluster zooms to its members.
- Full-viewport map mode with exit button/Escape, weather controls, and a compact clickable area popup (status, technique kilometres, trail count, reported/model snow, temperature, driving time, original report and webcam).
- Weather heading names the selected area; rankings use clearly labelled model snow depth if no operator measurement is available.
- Added Erzberg Arena explicit winter status adapter; rejects summer roller-track descriptions. Report run 48870871646 succeeded at 20:38 UTC, with Teichalm 10 cm, Ramsau 4/25 trails, Eisenerz 2 km skating and 1 km classic. No explicit operator report timestamp was found, so retrieval time is not presented as measurement time.
- Live run 48870871722 confirmed v1.2 on Pages, attribution size, marker clusters, zoom labels, full-map popup, location-specific weather, actual map tiles, weather raster and routing. 13 parser tests passed.
- Actual automated trail values remain missing for other areas; no invented zeroes. The later collision-label refinement uses the same browser test suite.

## v1.3 – private Bergfex integration
- App panel offers direct, browser-side requests to 12 mapped Bergfex reports. No backend proxy, no cookies, no public republication; access failures stop the batch early and are identified.
- Parses explicit Skating/classic totals, conditions, original date, explicitly marked snow depth and identifiable prepared trail rows. Relative date is resolved only against a live retrieval or a user's fresh pasted report; saved HTML does not assume a date. Advertised network lengths and "keine Meldung" are never counted as open.
- Alternative import supports multiple locally saved HTML reports and a private batch URL fragment with user confirmation. Imported data stays in browser localStorage. The discontinued Modriach and the Dachstein glacier without a separate verified aggregate report are excluded from direct import, to avoid duplicate/incorrect data.
- Operator and Bergfex values are selected field by field; independent source counts and snow can still be shown when Bergfex has kilometres only.
- Public Bergfex API not identified. Terms require consultation regarding use of data. Direct import is user-triggered; no scheduled public Bergfex scraper has been enabled. A full automatic integration depends on source authorization and actual cross-origin connectivity.
- Browser parser checks include relative and explicit report dates, decimal values and missing-report handling. Dedicated browser smoke fixtures test the private importer; live network results must be checked separately.

### v1.3 test evidence
GitHub Actions run 48872429144: 13 operator parser assertions passed; deterministic browser smoke test including private Bergfex import of twelve synthetic reports, missing-value handling and local persistence passed. Public Pages v1.3 loaded. Live direct Bergfex import returned zero imported reports (browser requests failed; cause not conclusively diagnosed as CORS vs source rejection). No bypass or public proxy was added. The separate live map check subsequently timed out waiting for a zoom label, so the complete live integration suite is not green; prior v1.2 successful checks remain historical evidence only.

## v1.4 – server-side Bergfex adapter
The app owner reports permission for noncommercial use. No personal contact details are published. The adapter now supports 12 area reports, separate skiing techniques, explicit report dates and snow depths, and identified prepared trail rows. It retains source attribution and last known data. Modriach is retired and the Dachstein glacier is not assigned the Ramsau aggregate.

Verified run 48874165898: 13 operator and 7 Bergfex parser assertions passed, but the first live Bergfex request returned HTTP 403. Remaining Bergfex requests were not attempted. The exact rejecting endpoint was not captured in that run. Automatic Bergfex network calls are therefore paused in scripts/bergfex_reports.py (ACCESS_PAUSED=True); the regular operator workflow continues. A provider-approved API/feed or technical access authorization for the Loipenradar server requests is needed. Resume only once access is enabled. No public proxy, evasion or guessed values.

A queued-run git conflict was corrected by checking out the current main branch. Run 48874419078 successfully committed the report feed, including the paused status for all twelve Bergfex areas. The UI shows the actual automatic coverage and source status; existing browser-local data remains separate.
