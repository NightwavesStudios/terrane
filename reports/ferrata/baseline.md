# Via ferrata baseline

Written 2026-12-09 before the canonical build.

## What exists in Terrane today

- There is no server database. The app is static; data is committed JSON plus the R2 cell store.
- `src/data/categories.json` has no ferrata category, and no ferrata source feeds a map cell.
- Published via ferrata rows in the repository: **0**.
- `scripts/climbing/osm.py` drops ferrata rows from the climbing catalogue and counts them as
  `indoor_or_via_ferrata`. That count is the only trace of ferrata data before this pipeline.

## Measured OSM volume

Source: the OSM taginfo API, read 2026-12-09.

| Tag | Elements |
| --- | ---: |
| `highway=via_ferrata` | 5,173 (5,063 ways, 106 nodes) |
| `route=via_ferrata` | 334 (327 relations) |
| `via_ferrata_scale` | 5,839 |
| `via_ferrata` key | 555 |
| `via_ferrata:start` | 0 (the tag does not exist) |

The mapping is section-based: a route is usually several ways, and only 327 route
relations name one. The canonical unit is therefore a route assembled from its
sections, never a single OSM element.

## Directories and their terms

| Source | Routes | Terms | Use |
| --- | ---: | --- | --- |
| klettersteig.de | 2,597 | copyright reserved; no bulk reuse | link target only |
| Via Peaks | 1,200 | CGU forbids automated extraction | link target only |
| Pick a Peak | 1,637 | terms not verified (HTTP 403) | link target only |
| Ferrata GO | 941 | no licence found | link target only |
| bergsteigen.com | 1,140 | AGB reserves reuse | link target only |
| Outdooractive | 6,100 | API terms forbid redistribution | link target only |
| SAT Trentino cadastre | 69 | ODbL 1.0 | permitted: seed list |

No directory in the table above may be copied in bulk. They are discovery and
link-out targets. A route found there is published only when a permitted source
confirms its name and position.

## OpenStreetMap

- Extracts parsed: 0 of 0 planned.
- Raw ferrata-tagged features: 0.
- Rows kept: 0.
- Rejected, by reason: {}.

## Named gaps before any import

- An OSM tag is evidence. Its absence is not evidence of absence.
- A world pass cannot keep the planet on disk. The reader deletes each extract after two passes.
- A route without a name cannot publish. An unnamed mapped section stays unconfirmed.
- No specialist directory grants bulk reuse, so a directory route that OSM lacks waits for a
  permitted official page before it can be published.
- Existence is not access.
