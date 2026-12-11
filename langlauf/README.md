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
