---
name: loipenradar-maintenance
description: Maintain the Loipenradar cross-country skiing app and its verified report sources.
---

# Loipenradar maintenance workflow

Repository: bernd8741/Apps, directory langlauf/. Never change Scullking or other apps. Always fetch existing file and current SHA before writing. Do not publish a private address, keys, or browser-local reports.

## Source and data rules
- Preserve the original 14 areas, mark retired ones; add new areas only from verified source and approximate vs precise trailhead coordinates.
- Skating is default; keep classic separate. Open/prepared kilometres are distinct from advertised total network. Unknown is null, not zero. Never sum overlapping trail sections.
- Prefer official operator reports and authorized APIs. Keep Bergfex original links and private local input; do not activate automatic public Bergfex republication without clarified rights.
- Record source URL, original report timestamp, retrieval timestamp and attempt status separately. Mark undated reports unconfirmed and reports older than 48 hours stale.
- Separate operator snow measurements from weather-model natural snow depth and snowfall.
- Preserve last known reports when a fetch fails; never disguise a failed request as an up-to-date report.

## Change and test
1. Inspect README.md, existing HTML, importer and feed schema.
2. Verify requested source facts and URLs. Keep source-specific adapters small; include real-shape and negative test fixtures.
3. Make scoped commits only. Update version and README with changes and unresolved points.
4. Check the report-refresh workflow run and the actual committed JSON. Run deterministic browser tests and inspect live Pages check logs; report precise success/failure, no claims based merely on code written.
5. Provide the public Pages URL, distinguish successful deployment from unverified code, and list blockers clearly.

## Commands
- Python parser: python3 langlauf/scripts/refresh_reports.py --test
- Refresh: python3 langlauf/scripts/refresh_reports.py (only approved operator sources).
- Browser tests: see .github/workflows/langlauf-checks.yml.
- Live import workflow: .github/workflows/langlauf-reports.yml.
