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

## v1.5 – source comparison (2026-12-12)
- The app includes source-by-source values, reported date, retrieval date and access status, with direct links to SnowOnline, Langlauf-Urlaub, BR regional reports and official regional pages. External portal region scopes are labeled where different. A combined open distance is displayed separately and is not assigned to Skating or Classic. Valley and mountain snow are distinguished.
- Improved official operator parsing: postponed opening at Tragöss, explicit Seefeld mountain/valley snow and Ötztal's regional aggregate (if present). The first new live run 48947033896 committed five areas with useful operator fields: Teichalm 10 cm, Ramsau 4/25 trails, Eisenerz 2 km Skating and 1 km Classic, Tragöss opening postponed, Seefeld mountain 65 cm and valley 6 cm. No explicit report dates were detected; the retrieval timestamp is not a measurement timestamp. No actual Niederthai aggregate was found.
- One-time GitHub source probe 48947360320: all seven public pages returned HTTP OK with both expected field labels, including SnowOnline Teichalm/Bad Mitterndorf, Langlauf-Urlaub Austria/Seefeld, SnowOnline widget configuration, Feratel and BR regional report. No third-party report values were copied to the repository by the probe.
- SnowOnline terms (https://www.snow-online.de/nutzungsbedingungen) require consultation for reuse of data, but permit the unmodified official widget. Langlauf-Urlaub legal notice (https://www.langlauf-urlaub.com/impressum) requires prior written permission for reuse of information. BR legal notice also restricts publication of protected content on other sites. Therefore the public app links to original reports instead of republishing those third-party feeds without approval. The existing Bergfex server import remains paused following HTTP 403. Feratel API access requires registration; no dataset for current trail status has been verified. No official widget embed code has been generated yet.
- Source comparison and scope guards are covered in the browser fixture tests. See GitHub Actions for run results. Operator and Bergfex parser assertions total 27.

## v1.6 – official SnowOnline embeds (2026-12-12)
- The public SnowOnline widget configurator expressly permits free integration of the complete generated HTML. Eight original 290 px snow/trail widgets were generated by selecting matching cross-country areas in the configurator: Teichalm, Bad Mitterndorf, Ramsau, Hebalm, Seefeld, Joglland-Hauereck, Hohentauern and Tragöss. Joglland-Hauereck is a broader area than the Jogllandloipe.
- GitHub Actions run 48951205907 confirmed HTTP 200 for all eight generated widget URLs. The original HTML including attribution is stored unchanged in data/snowonline-widgets.json. The app displays only the selected area's widget, directly from SnowOnline, and does not extract widget data for the ranking.
- Eisenerz, Niederthai and Thal had no matching result in the tested widget searches. Dachstein, Trofaiach and retired Modriach have no separate verified widget. Existing links and operator data remain available.
- The app validates the expected provider iframe and credit link before rendering the original code. No API credentials, private addresses or third-party report values are published through this integration.
- A dedicated live Pages browser test checks the actual embedded widgets, source attribution, area switching and mobile layout. HTTP availability alone does not establish that all current numerical values are present.

## v1.7 – official Tauplitz report and live widget validation (2026-12-12)
- Diagnostic run 48953931103 verified public v1.6 HTML and widget configuration return HTTP 200. Follow-up browser run 48954069222 verified all eight original SnowOnline embeds, visible snow/trail content, attribution, area switching and mobile layout.
- The Tauplitz Bergbahnen public winter report uses an Intermaps status legend. The new operator adapter compares each named cross-country row's icon against the report's own legend, excludes the placeholder "new object by Tauplitz", rejects unknown icons and never counts ski slopes or lifts. The provider report timestamp is kept separate from the import timestamp.
- Actual import run 48954174111 succeeded and reported 0 of 10 listed cross-country entries in the Tauplitz report. This is not a statement about all Bad Mitterndorf trails or a kilometre figure; other sources may differ. The app identifies the source, count scope and original report.
- Sorting by technique kilometres now prioritizes areas with a numeric technique-specific distance over areas without one. 24 operator and 7 Bergfex parser tests. A fresh v1.7 browser check is configured.
- The Österreich Werbung tourism API has CC-BY-4.0 infrastructure downloads at https://api.austria.info/ with weekly updates; the presence of real-time grooming status is not established. Feratel offers open-data access but requires a suitable verified dataset. SnowOnline's separate permission for data reuse remains necessary; widget permission does not imply permission to extract a ranking feed.


## v1.8 – regional operator trail reports (2026-12-12)
- The scheduled importer now collects 11 of the 14 configured areas with at least one source field (not necessarily current grooming distance). Import run 48955810368 succeeded: 38 operator and 7 Bergfex parser tests passed. Feed retrieved 2026-12-12 10:06 CET.
- Added Ramsau Intermaps winter report (22 non-glacier trail rows, 4 open/partial, longest 6.3 km per technique) and separate Dachstein glacier rows (0/2). Ramsau's tourism site separately reported 4/25; counts are not merged.
- Seefeld regional tables: 10/39 listed regular trail entries open/partial, longest 12.2 km per technique, reported mountain/valley snow 81/25 cm. Niederthai Tirol tourism listing: 3/6 named entries open; groomed distance and skating availability remain unknown where not stated.
- Krumpenloipe operator diary dated 11 Dec 07:30: opening postponed. Thal city notice dated 27 Nov: no operation (not a fresh report). Hebalm Kluglifte closed notice applies only to its own facility. Teichalm reports 10 cm snow; Eisenerz 2 km skating and 1 km classic. Bad Mitterndorf Tauplitz operator report 0/10 listed entries, not the entire area's network. Tragöss reports closed.
- The UI displays individual trail rows, technique filtering, source-specific report dates and a separate longest-open-route sort. It does not sum overlapping routes or infer groomed kilometres from an open status. Live Pages test 48955725227 verified eight original SnowOnline embeds, mobile layout and four trail tables (69 entries); its final sort test timed out. The test was revised to restore desktop viewport and wait for the sort option before selecting it.
- Remaining gaps: Joglland and Hohentauern have no structured operator values. The public Orthofer embedded Bergfex report returned HTTP 429; the existing Bergfex import remains paused after access restrictions. Hohentauern operator URL redirected to an unexpected host. Original SnowOnline embeds remain usable for both. Modriach is retired. No source totals or numerical grooming distances are fabricated.

## v1.9 – weather popup and further report sources (2026-12-12)
- Today's Open-Meteo forecast icon, high/low temperature, snowfall and sunshine duration are displayed in map popups; Vienna calendar date selects today's row, with missing-data fallback. Browser run 48956922020 confirmed the weather icon in both normal and fullscreen map modes, eight widgets and 69 trail entries; a later assertion failed because the browser loaded an older report feed. The app now compares its two public report mirrors and selects the newest valid timestamp. API probe showed GitHub REST rate limiting, so no additional API dependence was introduced.
- Import run 48956656123 increased automatic factual source coverage to 12 of 14 configured areas. Hohentauern's official tourism page reports its named route closed (no claim about the full network); Kulm and V1 individual status notices were added separately. The official Ausseerland two-page list now has an adapter restricted to named entries starting in Bad Mitterndorf; an open route does not establish a groomed distance or technique. Counts are not merged across reports.
- Joglland has a clearly marked researched Bergfex snapshot (19.7 km skating, 27.2 km classic, checked 12 Dec; original date unconfirmed). It does not contribute to automatic coverage. Direct server requests remain paused after access restrictions. LOIPE community platform and other operator/association pages were reviewed; no verified usable public live read API was found. Modriach remains retired.
- The full regional feed and updated browser checks are independently tracked in GitHub Actions. No new credentials, private locations or workarounds for access restrictions were added.


## v1.10 – Loipenampel and source cross-check (2026-12-12)
- Green means at least one trail is reported open, including partial opening; red means an explicit area-wide closure or the discontinued area; grey means missing, outdated or conflicting evidence. The status is independent of skating/classic selection. A recent official undated successful retrieval is accepted for up to 24 hours, with the missing report date explicitly shown; dated reports are accepted for 48 hours. A historical research snapshot, snowfall alone, failed fetch and a closed individual trail do not establish a current area closure. Dachstein's two explicitly closed glacier entries are treated as its complete configured glacier scope. A positive and a negative area-wide report produce grey. Weather overlays and popup weather are unchanged.
- 17 targeted JavaScript assertions passed prior to commit eead739 (full commit: eead739407f3b504692aabde73fdbfa39bb9c788); also evaluated all 13 active areas against the actual repository feed retrieved 12 Dec 10:22 CET, plus permanent closure fixture. Browser workflow 48985619498 triggered; do not claim completion before actual results.
- Manual source comparison on 12 Dec: Joglland Bergfex search index supports the existing snapshot 19.7 km skating / 27.2 km classic, but direct report inaccessible and original report date unconfirmed. xc-ski.de on 9 Dec reports 27 km without specifying technique, so consistent in broad order of magnitude but not a validated match. Orthofer page provides no independently accessible live rows in the current retrieval. See https://www.xc-ski.de/loipen/loipenbericht/loipenbericht-weiterer-anstieg-der-loipenkilometer-im-alpenraum/ and https://www.orthofer.at/at/natur-bewegen/langlaufen/schneebericht .
- Ramsau: Bergfex indexed report has Weltcup 2.5 km matching operator's 2.5 km; stadium 5.7 km versus operator 6.3 km, different report dates and route definitions possible. No validated aggregate equality. https://www.bergfex.at/steiermark/langlaufen/ramsau/loipenplan/ .
- Hebalm: Bergfex English indexed report dated 5 Dec shows a 1.6 km groomed value; regional press announced 3 Dec opening and approximately 2 km classic. Not comparable as same-day measurements. Official operator links to Bergfex; no new independent live feed. https://www.bergfex.com/steiermark/langlaufen/hebalm/loipen/ .
- Teichalm: Bergfex index reports no trail operation, while operator feed supplies snow depth only; source date not securely verified. Hohentauern: single official tour closed, not the full network; SnowOnline advertised season start is not grooming confirmation. No independently verified live kilometre feed. Keep grey.
- Salzkammergut regional report page loads results dynamically; no validated independent machine-readable payload found. The official Ausseerland and Tauplitz reports already in use have different scopes. loipeninfo.at covers Wechsel-Panoramaloipe, not the requested missing areas. No access restriction bypass or new external data ingestion was enabled.

## v2.0 – map-first interface (2026-12-12)
- The map fills the viewport between compact top controls and fixed bottom navigation. Karte, Rangliste, Wetter and Menü open independently. The document itself does not need to scroll; each overlay scrolls internally.
- Selecting a trail marker or ranking entry opens a compact area summary with today's weather, report status, kilometres or scoped count, snow and drive time. The detail sheet has compact, half and full states, accessible buttons and vertical handle gestures; overview, individual trails, source details and weather are separated.
- The locally saved origin is shown as a blue house marker; a map button centers the map there or opens address settings when no origin exists. No private address is published. The open-only filter and maximum drive filter affect map and ranking. Existing weather layers, sources, local imports, routing and scheduled report importer are retained. The data availability gaps from v1.10 are not solved by this UI release.
- The previous layout is recoverable from Git history (blob 41701c0382779229e102823b9992c256f35a26ad). The first v2.0 commit is bab14f5e993e66c945aa56bba75168ca069f09b4. The old browser test expected weather cards visible on the start page and timed out; tests were adapted to the new navigation. Check the actual results of the updated smoke and live checks before claiming full verification.

### Verified v2.0 deployment
GitHub Actions run 48987113677 (12 December 2026, 14:44 UTC) completed successfully. Logs confirm 43 operator and 7 Bergfex parser tests; deterministic browser fixtures for navigation, three sheet sizes, status colors, weather icons, private imports and routing; and actual public Pages v2.0 with 12 areas containing report data, live map tiles, marker weather, detail tabs, address search, house marker and mobile navigation without document scrolling. The separate eight-widget live regression run 48987019445 was still in progress at the time of this verification. This UI release does not resolve missing live grooming distances.

## v2.5 – Report freshness and regional coverage
The status map uses yellow for the last dated open report older than 48 hours and at most seven days old. A more recent closure or an equally dated conflict prevents this fallback. Yellow and unknown locations stay out of the open-only and minimum-distance filters. The selected weather day affects forecasts only.

The scheduled importer also reads the regional Langlauf-Urlaub summaries for Ausseerland, Schladming-Dachstein and Seefeld. Undated regional values appear for comparison under Loipen and Quellen and do not determine individual opening status or distance rankings. The BR reports linked for St. Jakob, Teichalm and Kluglifte may share VDS/Bergfex data. The separate daily review retains original timestamps in data/research.json. Local closures, regional totals and a missing report can leave the area status unresolved. SnowOnline supplies embedded widgets and outbound links.

## v2.6 – Teichalm, Krumpenloipe and local reports
The importer checks three named Steiermark Tourismus routes. Both Teichalm badges must be explicit in the same run to report a count. A single opening can still establish partial operation. A closure on the Krumpen tour needs an explicit closure in the latest successfully retrieved operator diary entry, at most seven days old. No date is assigned to undated badges. A failed fetch cannot refresh old evidence.

The Thal detail view links the municipal information phone when the area status is unknown. A dated city notice remains labelled with its date. Scoped local_groomed_km is for comparison only and never counts as an opening or a distance for filtering. BR and Bergfex can share a provider.

## v2.7 – Area preview and trail lists
The map opens a compact preview. Drag the handle or title, swipe the preview or toggle Details to move directly between preview and full view. Pull down at the top of a long list to return. Wind is the selected day's forecast maximum at 10 m in km/h. The strip also shows forecast high, low, sunshine and snowfall.

Reference plans for Eisenerz, Joglland, Hebalm, Thal, Tragöß and Trofaiach include original links in routePlans. These are display-only and do not supply opening counts, distances for ranking or forecasts. Unmatched entries have no individual report. An area closure is labelled separately. Eisenerz is assigned to the artificial snow track only when the operator explicitly names the stadium. Route variants and overlapping sections must not be added.

### v2.7.1
Short trail lists open automatically in the overview. The extra rows show only available values, and the total distance breakdown lives under Sources. Reduced-motion preferences disable the sheet transition. Browser checks exercise both pointer dragging and touch events on the weather strip.

### v2.7.2 – Bergfex availability and private import
The original hardcoded pause has been replaced by per-area reachability checks. No report values from these checks are published. A refusal at a single area is isolated. Refusal at robots.txt, a challenge, HTTP 429 or two denied pages pauses requests for the host. A retry time in reports.json prevents repeated requests across scheduled jobs. The default check interval is seven days. The source panel distinguishes check failures from closed trails. Operator reports and the normal refresh schedule stay independent.

The private bfBatch link supports original ISO timestamps including their time zones. The app removes the fragment, previews the values and requires confirmation for local storage. Older imports cannot overwrite a more recent local Bergfex report. No scheduled public republication is enabled. The browser test uses synthetic reports.

### v2.7.3 – Operator messages and editorial lower bounds
Recognize the Krumpenloipe diary's explicit no-operation wording and the Erzbergarena status box when both techniques are prepared outside the early-season artificial-snow loop. These technique distances must never be added. In the Austrian section of dated XC-Ski reports, preserve explicit lower bounds as minimum_km and town-level availability as local_status. A mention of St. Jakob im Walde does not establish a network distance. Use the same current distance in the preview and filter. Keep historical values in the source panel.

### v2.8 – Individual trail reports
The area preview and ranking include expandable lists with links to the original reports. Open trails come first, followed by partial openings, closures and unknowns. The optional list filter includes partial openings. Distances use the individual report, with plan lengths labelled separately. Old imports are marked unconfirmed after 48 hours for dated reports or 24 hours for undated retrievals. Failed imports are marked immediately. A network closure is distinguished from a single trail closure. Selecting a future weather day does not forecast trail openings.

### v2.8.1 – Hebalm private trail import
The Hebalm plan includes six numbered trails. The optional bfBatch field hebalmV1 is a six-character string in fixed report order (Hebalm Runde, Kampelekogel Runde, Klug Lift Runde, See Runde, Lärchenschuss, Grenzloipe). Each character is c for closed, u for unknown, o for fully open, or g for fully open in very good condition. Only use this form for unambiguous full-distance reports for both techniques. For partially open routes or unclear mappings, use the existing aggregate import instead. Enter the original dated timestamp with its time zone and the two reported distances separately. Do not infer openings from the distances. The preview requires user confirmation, and only the browser stores the report. Nothing is scheduled or published from the private import. The existing 48-hour freshness rule applies.

### v2.9 – Styria data sources
The scheduled importer shares one request for the official Gesäuse winter bulletin and reuses the Murtal report. Each entry must match its own named trail. A full-area closure requires complete coverage of the listed trails. Planned openings are informational only. The BR snow bulletin for Kluglifte Hebalm is checked for a positive grooming indication with the original report time. This derived hint is separate from network status, route-level information, opening kilometres and filters. No automatic import of the Bergfex dataset. The original source links, unsuccessful checks and retained dates remain available.

### v2.10 – Regional coverage and Hebalm
The map, ranking, weather and routing share 29 entries including the retired Modriach area. The nine Gesäuse and six Murtal entries use the existing regional bulletins. Coordinates are approximate area points. They do not designate trailhead parking. A start date alone cannot establish an opening.

“Alle” includes every area. The “Geschlossene ausblenden” checkbox hides only confirmed closures and retired areas. “Nur offen” requires current evidence of an opening. A positive distance threshold still requires confirmed kilometres. A local closure does not close an entire area.

The scheduled Hebalm check uses the specific trail report URL and retains the host cooldown. The browser only tries the private report after a successful, recent access check for that URL. It uses no credentials and stores no report in the public feed. CORS failures and refusals pause the attempt for seven days. Successful reads are throttled to six hours. Six uniquely named rows and a recent report date are required. A dash alone never implies a closure. The independent BR hint never sets kilometres or trail status. The unmodified SnowOnline widget is also visible in the Hebalm trail tab.

### v2.11 – Schneekarte
The top right checkbox controls closures. “Nur offen” remains in the Loipen menu. Select Schneehöhe or Schneefall in the map menu to view Austria and neighbouring regions. Both layers share one on-demand Open-Meteo grid. Hourly snow_depth is converted from metres to centimetres. Hourly snowfall is labelled with the preceding interval in Vienna local time. Each animation frame uses its own model hour. Map colours and tap values use bilinear interpolation on a coarse grid of 405 points. Local elevation, snowmaking and grooming can differ. This is a regional model forecast. It cannot confirm safe conditions or trail openings.

Source and units https://open-meteo.com/en/docs . The fixed grid is independent of the user's location. Responses are cached for an hour. Outside the bounds the map has no snow overlay. Missing values are hatched. See the app legend for thresholds.

### v2.12 – Sonnenstunden auf der Karte
The Sonne layer shows sunshine minutes during the displayed hour. Open-Meteo supplies hourly sunshine_duration in seconds. Zero minutes can mean night or no direct sunshine. Unavailable data is hatched. Values are forecasts on the same coarse grid as the snow layers. Local terrain shadows and individual clouds are unresolved. Tapping the map shows a model value. Changing between Sonne, Schneefall and Schneehöhe keeps the start of the selected hour, the map position and the inspected location. The existing daily totals remain under Sonne · Tag.

### v2.13 – Favoriten, Startpunkte und Schneeausblick

- Karte und Rangliste verwenden die Filter „Nur Favoriten“ und „Geschlossene ausblenden“ unabhängig voneinander. Die bisherige Mindestdistanz entfällt. Beim ersten Start werden die 29 bisherigen Gebiete ausgewählt. Eine leere Auswahl bleibt leer. Die Verwaltung unter Menü umfasst immer alle Gebiete.
- Zuhause übernimmt den vorhandenen lokalen Startpunkt. Zwei weitere Orte können gespeichert werden. Die freie Suche verwendet einen temporären Startpunkt. Eingaben gehen zur Suche an Nominatim, Startkoordinaten für die Fahrzeiten an OSRM. Es gibt keine öffentliche persönliche Standardadresse.
- Tirol erhält sechs regionale Einträge mit einer Auswahl an Strecken und Links zu den Berichten. Regionale Summen ohne Meldedatum dienen nur zum Vergleich. Der Bericht für das PillerseeTal deckt auch weitere Teile der Kitzbüheler Alpen ab.
- Die Sieben-Tage-Ansicht vergleicht auf Abruf 17 feste Orte per Open-Meteo. Ein Tagesmaximum erfordert 14 gültige Werte in cm. Die räumliche Abfolge ist ein Hinweis auf die Schneeverteilung. Sie erlaubt keine Bestimmung einer Wetterfront.

### v2.14 – Leutasch und automatischer Status

Die Seefelder und Leutascher Tabellen werden getrennt aus demselben Betreiberbericht eingelesen. Jede Ortstabelle muss zur jeweiligen Kontrollsumme passen. Bei Überlappungen wird nur eine Mindeststrecke ausgewiesen. Eingeschränkte und nur für eine Technik freigegebene Abschnitte werden kenntlich gemacht. Der Link ?gebiet=leutasch öffnet den Eintrag unabhängig vom gespeicherten Favoritenfilter. Er speichert keine Änderungen an den Favoriten.

Bei Tiroler Regionalberichten wird eine Auswahl namentlich zugeordneter Strecken mit den ausgewiesenen gespurten Längen abgeglichen. In Osttirol hat die Einzelmeldung der Tirol Werbung Vorrang. Eine Planlänge gilt nie als gespurte Länge. Bei einer Teilmenge gesperrter Strecken bleibt der Gesamtstatus unbekannt. Die Auswertung für Eisenerz erfasst auch gemeinsame Kilometer, Trofaiach liest die datierte Meldung des Vereins. Der öffentliche Bergfex-Abruf respektiert weiterhin Sperren und Wartezeiten.

Die App prüft im Vordergrund alle 30 Minuten und beim Wiederöffnen nach längerer Pause die vom bestehenden Zeitplan erzeugten Berichte. Im Menü zählt der automatische Status nur ausreichend aktuelle Öffnungs- oder Schließungsmeldungen. Private Importe, manuelle Recherche und dauerhaft eingestellte Betriebe zählen nicht zur automatischen Abdeckung.

### v2.15 – Schneeausblick

Beim Öffnen vergleicht der Ausblick 17 feste Orte für die nächsten sieben Kalendertage in Wien. Er zeigt die höchsten Tageswerte und den Verlauf in drei Zeiträumen. Ein Vergleich benötigt mindestens 14 gültige Orte. Heute werden, sofern Stundenwerte vorliegen, nur die Stunden ab der laufenden Stunde gezählt. Die Kartenebene bleibt eine Ganztagesprognose.

Der Höhenwind wird während der Schneestunden am schneereichsten Tag aus den 700-hPa-Werten von Open-Meteo bestimmt. Die Richtung erscheint nur bei ausreichender Übereinstimmung der nach Schneemenge gewichteten Windvektoren, mindestens drei Orten, mindestens 12 km/h und mindestens 65 % abgedeckter Schneemenge. Der Wind ist keine Bestimmung einer Wetterfront. Die räumliche Verlagerung wird separat aus benachbarten Tagen mit wechselndem regionalem Schwerpunkt abgeleitet. Ab Tag vier wird die Prognose als Trend dargestellt.

Der Favoritenhinweis nutzt die bereits abgerufenen lokalen Wetterdaten ab morgen. Bevorzugt werden Schneetage mit mindestens 2 cm und mindestens der Hälfte des höchsten Favoritenwerts, wenn für den Folgetag weniger als 1 cm Neuschnee und mindestens drei Stunden Sonne vorhergesagt sind. Der Hinweis verlinkt auf die Wetteransicht und bezieht sich nicht auf den Betriebsstatus der Loipe.

## Rodeln bei Innsbruck (v2.16)

Direkt über [?sport=rodeln](https://bernd8741.github.io/Apps/langlauf/?sport=rodeln) aufrufen. Mit `&gebiet=rodel-174` lässt sich z. B. der Katzenkopf auswählen. Separater Favoritenspeicher und eigene Filter. Der Startpunkt für die Vorauswahl ist Innsbruck Hbf. Ein eigener Startpunkt berechnet die Anfahrt für die bestehende Auswahl neu.

81 Strecken inklusive Varianten mit höchstens 4.200 Sekunden laut OSRM zum Parkplatz. Richtwerte ohne Live-Verkehr. Die statische Auswahl in `index.html` bleibt bei Ausfall des Routendienstes nutzbar. Änderungen an den Kandidaten in `scripts/sledding.py` lösen eine neue OSRM-Matrix aus. Für neue Ziele die geprüften Einträge aus `data/reports.json` unter `sledding.routes` in `sledData` übernehmen und Tests anpassen. Jede Zeile enthält ID, Seitentitel, Parkplatzkoordinaten, Länge in Metern, Höhenbereich, Gehzeit, Lift, Licht, Verleih, Fahrzeit, Straßenkilometer und Ort. Betreiberangaben zur Länge haben Vorrang. © OpenStreetMap-Mitwirkende, ODbL.

Streckendaten und Parkplätze nach [Winterrodeln.org](https://www.winterrodeln.org/wiki/Nordtirol) und den einzelnen verlinkten Bahnseiten der jeweiligen Autoren ([GNU FDL 1.2](https://www.gnu.org/licenses/old-licenses/fdl-1.2.html)), mit regionalen Ergänzungen. Beleuchtung und Verleih sind Ausstattungsangaben ohne Tagesgarantie. Automatische Abfragen über den vorhandenen Berichtsworkflow. Nur explizite datierte Intermaps-Statusmeldungen unter 48 Stunden werden für den Sperrfilter ausgewertet. Erfahrungsberichte der letzten sieben Kalendertage bleiben getrennt. Das Wettermodell gilt am Parkplatz.

## Graz und aktuelle Rodelmeldungen (v2.17)

[Ab Graz](https://bernd8741.github.io/Apps/langlauf/?sport=rodeln&region=graz) stehen 20 Rodelbahnen und Hänge zur Auswahl. Die 81 Einträge [ab Innsbruck](https://bernd8741.github.io/Apps/langlauf/?sport=rodeln) bleiben unverändert erreichbar. Die Auswahl der Region trennt Favoriten, Filter und Routen-Cache. Der Wechsel ändert keine gespeicherte Wohnadresse. Startpunkt für die Grazer Vorauswahl ist der Europaplatz am Hauptbahnhof. Die Grenze liegt bei 5.400 Sekunden laut OSRM. Varianten können denselben Einstieg haben. Bei Premstätten ist der Bereich des Schlosses ein Näherungswert. Navigation, Verleih, Kontakte und Bahninfos stehen im Detailfenster. Über die Anruftaste wird nur die Telefon-App geöffnet.

Die Grazer Fahrzeiten aus `sledding.graz.routes` in `data/reports.json` sind als geprüfte Grundwerte in `grazData` hinterlegt. Jeder Eintrag enthält nach dem Ortsnamen zusätzlich die Originalquelle, Aufstieg, Hinweise und die Auskunftsnummer. Fehlende Längen bleiben leer. Die Website berechnet das Wetter für den Kartenpunkt. Geänderte Startadressen werden wie bisher über OSRM geroutet.

Für beide Regionen wird die [Rodelübersicht von LiftRadar (liftradar.eu)](https://liftradar.eu/de/oesterreich/rodelbahnen) ausgewertet. Aktuelle Bedingungen laut [Intermaps](https://www.intermaps.com/), Auswahl und Normalisierung der Daten unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ein öffentlicher Abruf je Berichtszyklus, höchstens einmal pro Stunde. Nur eindeutige explizite Tagesmeldungen für die zugeordnete Bahn zählen, sofern der Datumsheader dem Wiener Tag entspricht. Der angezeigte Abrufzeitpunkt ist keine Öffnungszeit. Widersprüche am selben Tag werden als unbekannt behandelt. Für Tirol bleiben Winterrodeln und die getrennten Zustandsberichte erhalten. Ski- und Liftmeldungen sind keine Rodelmeldungen.

Die Aktualisierung läuft über Python in GitHub Actions, ohne Modellaufrufe und ohne KI-Token. Die bestehenden drei Läufe pro Tag bleiben unverändert. Kontaktdaten und Streckenangaben werden redaktionell gepflegt.
