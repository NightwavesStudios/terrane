# Via ferrata coverage

Generated 2026-12-09 by `python3 scripts/ferrata/run.py build`.

One row is one route. A published row states that an established via ferrata exists and
where it is; it states nothing about access, closures or conditions.

## Sources

| Source | Licence | Rows | Note |
| --- | --- | ---: | --- |
| OpenStreetMap via Geofabrik | ODbL 1.0 | 8,220 rows from 48 extracts | `highway=via_ferrata`, `route=via_ferrata`, `via_ferrata_scale` |
| SAT Trentino | ODbL 1.0 | 0 | committed extract of the official vie ferrate list |

## Result

- Discovered canonical routes: **3,985**
- Published (verified + corroborated): **2,018**
- Verified: 675
- Corroborated: 1,343
- Unconfirmed (kept, not published): 1,924
- Countries with a published route: 13
- Rows with geometry: 2,018
- Unnamed rows: 977

## Build

- Route relations: 524
- Absorbed member ways: 3,014
- Free ways grouped into routes: 2,136
- Sections merged onto one named route: 23
- Second-source rows merged: 0
- Duplicate rows folded into a parent: 43
- Match decisions written: 0

## Country coverage

| Country | Discovered | Published | Verified | Corroborated | Sources |
| --- | ---: | ---: | ---: | ---: | --- |
| Austria | 1,220 | 793 | 220 | 573 | osm_ferrata |
| Italy | 1,021 | 455 | 149 | 306 | osm_ferrata |
| France | 766 | 240 | 162 | 78 | osm_ferrata |
| Spain | 207 | 155 | 35 | 120 | osm_ferrata |
| Germany | 264 | 126 | 28 | 98 | osm_ferrata |
| Switzerland | 232 | 113 | 37 | 76 | osm_ferrata |
| Slovenia | 88 | 47 | 19 | 28 | osm_ferrata |
| Slovakia | 85 | 46 | 14 | 32 | osm_ferrata |
| Croatia | 64 | 25 | 2 | 23 | osm_ferrata |
| Romania | 27 | 12 | 6 | 6 | osm_ferrata |
| Andorra | 5 | 3 | 1 | 2 | osm_ferrata |
| Poland | 4 | 2 | 2 | 0 | osm_ferrata |
| Hungary | 1 | 1 | 0 | 1 | osm_ferrata |

## Harvest ledger

- Leaves in the world plan: 513
- Leaves selected for this harvest (`only.txt`): 66
- Parsed: 48
- Failed: 0
- Skipped by the disk guard: 0
- Pending inside the selection: 21
- Pending in the world plan: 465

21 selected leaves are still pending. They are listed in
`.cache/ferrata/raw/osm/state.json` and are harvested by the next run.

## Gaps

- OSM ferrata mapping is section-based: 5,173 highway=via_ferrata elements but only 327 route=via_ferrata relations, so the grouping rule decides the route count.
- An unnamed mapped section is not published: the canonical name must come from a source.
- No specialist directory is bulk-reusable. klettersteig.de, Via Peaks, Pick a Peak, Ferrata GO and bergsteigen are link targets, not sources.
- The SAT Trentino list is a committed manual extract of the official ODbL register; without it Trentino contributes only its OSM rows.
- Existence is not access: no row makes a claim about permission, closure or conditions.
- Grades keep the source system. Numeric and letter values are not converted because no source states an equivalence.
- Duplicate rows under 200 m: 43 rows that were one route on two rows are folded into their parent; the close pairs that stay two rows are listed with a reason in `reports/ferrata/duplicate-pairs.md`.

## What is not here

- Directory routes that no permitted source confirms. The directory is used to find
  a route, never to publish a name, a grade or a description from it.
- Anything without a coordinate, a country or a name.
