# ohm-events — working guide

## Goal
Show (and edit) historical events (`type=event` relations) linked to an OpenHistoricalMap (OHM) node, way or relation.

This package is the **semantic layer**: data, parsing, validation, dates, editing, osmChange, upload. The UI lives in ohm-website (from review on ohm-website PR #473).

## Rules
1. Data-oriented public API: `EventsEditor.load({ type, id }, { apiUrl })` returns events as plain data; editing goes through `EventsEditor` + `upload`.
2. Do not generate HTML/CSS for ohm-website. `src/ui.js` and `src/ohm-website.js` stay only for the demo/other contexts, or get removed.
3. No dependency on `OSM.*`, Leaflet or Bootstrap in the core (`editor`, `dates`, `osmchange`, `upload`).
4. Pure, testable functions. Every logic change comes with a test in `test/` (`npm test`).
5. Dates: reuse `dates.js` (`parseDate`, `compareDates`, `toFullDate`); do not duplicate date logic in ohm-website.
6. User-facing strings do NOT live here: ohm-website passes or translates them.
7. Use semver; breaking the API = major version.
