# Via ferrata data

Terrane's via ferrata catalogue is a set of **individual routes**: an established
route for protected climbing with fixed safety equipment. It is not a trail
layer and not a climbing-area hierarchy.

This page describes what is collected, how a route is verified, and what is still
missing. The numbers live in `src/data/ferrata/meta.json` and
`reports/ferrata/coverage.md`, never in prose that can go stale.

## Shipped in the app

The app loads this catalogue from `src/data/ferrata/` at runtime. `catalog.json`
lists the shards, `routes/<key>.json` holds the published routes, and `meta.json`
holds the counts and the sources. There is no second ferrata source. The older via-ferrata activity rows are no
longer shipped; they and their data remain unchanged on the branch
`backup/activity-data-2026-12-10`.

`npm run validate:ferrata` reads these shards through the same row rules as the
client loader and spot-checks one published route against its OpenStreetMap
element.

Licence: OpenStreetMap data is ODbL 1.0 (© OpenStreetMap contributors). The SAT
Trentino extract is ODbL 1.0. The source table below has the links.

## Sources

| Source | Role | Licence | Method |
| --- | --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/) | Primary | ODbL 1.0 | leaf `.osm.pbf` extract, `osmium tags-filter -R`, pyosmium, two passes |
| [SAT Trentino](https://www.sat.tn.it/sentieri/catasto/) | Trentino cross-check | ODbL 1.0 | committed extract of the official vie ferrate list |
| [Natural Earth](https://www.naturalearthdata.com/) admin-0/admin-1 | Country and region lookup | Public domain | offline point-in-polygon, 50m |

klettersteig.de, Via Peaks, Pick a Peak, Ferrata GO, bergsteigen.com,
Outdooractive and alpenvereinaktiv are **link targets, not sources**. None grants
bulk reuse, and two forbid automated extraction. A directory can show that a
route exists; it cannot supply a row. That route publishes only when a permitted
source confirms its name and position.

`via_ferrata:start` is not used: the OSM key has zero uses. It was in the brief,
not in the data.

## What OSM provides, and what it does not

- `highway=via_ferrata` is a **section**. 5,173 elements carry it, and only 327
  relations use `route=via_ferrata`. A route is therefore assembled, not read.
- `via_ferrata_scale` is the grade, as the mapper wrote it. The values are mostly
  numbers (`1`–`6`), with a few letters (`A`–`F`) and some junk.
- `length` and `duration` exist on a minority of elements. `ele`, `access`,
  `seasonal`, `opening_hours`, `operator` and `fee` appear occasionally.
- `bridge`, `tunnel`, `ladder` and `zipline` are rare and are copied only when a
  mapper recorded them.
- An OSM tag is evidence. Its absence is not evidence of absence.

## The canonical unit

One row is one route. The rules, in order:

1. A `route=via_ferrata` relation is one route. Its member ways are absorbed and
   their geometry is assembled with the shared gap-aware assembler: a gap starts
   a new part and is never bridged.
2. A free `highway=via_ferrata` way joins another free way only when an end of
   each is within 25 m **and** the names agree (or one is unnamed).
3. A node with a ferrata tag is a point route, kept only when it has a name.
4. No route is split by a source boundary. Geometry is clipped by the extract,
   and the row with more points wins when two extracts carry the same element.
5. Two rows with the same name in one 100 m cell are one route, also when a
   mapper left a gap between its sections. The survivor keeps every section as
   its own part of the line, so the gap stays a gap. The count is in
   `reports/ferrata/build.json` as `mergedSamePlace`.
6. The fold pass takes the duplicates the build still leaves: two rows on one
   exact coordinate, one name on two rows under 200 m apart, and a row whose
   whole line lies on another row's line within 25 m. The parent keeps its own
   name, point, geometry, grade and source; the child stays on it under
   `foldedRoutes`, and its address resolves to the parent. Two rows with
   different names are never folded, because they can be two real routes.
   `reports/ferrata/duplicate-pairs.md` lists every fold and every pair left.

An unnamed section cannot publish. The canonical name must come from a source.

## Official operator and land-manager rows

A route may also enter the catalogue from the page of the operator or the land
manager that runs it. Such a row keeps the page it came from in `links` and in
`sources`, and its evidence basis starts with `official:`. The page supplies
the facts: length, elevation gain, duration, grade, season, opening status,
fee, minimum age, whether a guide is required, and the point.

Two rules apply to these rows:

1. **No guessed point.** A row publishes only with a point the page states. The
   point may be the route itself, or, under the entrance exception, the place
   the route starts from: a stated trailhead, a stated parking area, the stated
   station the route starts at, or a stated street address. Such a row carries
   `pointBasis: "entrance"` and a short `pointNote` in plain words ("Point is
   the stated trailhead, not the route"), shows an **Entrance point** badge, and
   ranks below a row whose point is the route. A town centre, a county
   centroid, a meet-up point somewhere else, or a resort base the route does
   not start from is held. Every new point must pass the same regional-default
   guard as a climbing row; `validate:ferrata` fails on a whole-degree or
   zero-decimal point.
2. **No copied prose.** Only the stated facts are stored. A page's description,
   beta or photographs are not copied.

A row with an OpenStreetMap element and an official page has two independent
lineages and may be `verified`; a row with the official page alone is
`corroborated`.

## What qualifies

Accepted evidence, by strength:

| Basis | Strength |
| --- | --- |
| `highway=via_ferrata` | strong |
| `route=via_ferrata` | strong |
| `via_ferrata=*` (not `no`) | strong |
| `sport=via_ferrata` | strong |
| `via_ferrata_scale` | medium |
| `climbing=route` | medium |

Rejected and counted, never published: indoor walls, ziplines and ropes courses,
abandoned or disused installations, a cable on a plain path with no scale tag, and
anything else that carries no ferrata evidence.

A name is not evidence. A path called "Klettersteig" without a ferrata tag is not
in the catalogue.

## Fields

| Field | Source |
| --- | --- |
| Name, alternate names | OSM `name`, `alt_name`; SAT list |
| Country, region | Natural Earth lookup on the route centroid |
| Coordinate | Route centroid, or the mapped point |
| Geometry | Assembled member ways, simplified to 10 m and 300 points |
| Grade | `via_ferrata_scale`, raw value and system |
| Length | `length`, or the measured geometry |
| Equipped length | `via_ferrata:length` (rare) |
| Elevation gain, high point | `elevation_gain` only. No value is inferred from `ele` |
| Duration, approach | `duration`, `via_ferrata:approach` |
| Descent | `via_ferrata:descent` |
| Season, access, status, construction | `seasonal`, `access`, `opening_hours`, `construction` |
| Features | `bridge`, `tunnel`, `ladder`, `zipline`, `rungs`, `steps` |
| Website | `website`, `contact:website`, `url` |
| Description | `description`, only when the source is licensed (OSM is ODbL) |
| Stated length, duration, season, status, fee, minimum age, guided | The operator or land-manager page, as written |

Every stored fact keeps its `basis` string in `route_attributes`. A value with no
basis is not written. Missing stays missing: no distance, grade, time or
difficulty is derived from another field.

Numeric and letter grades are **not converted**. No source states an
equivalence, so the row keeps the raw value and the system name.

## Publication states

| State | Rule |
| --- | --- |
| `verified` | Name, coordinate, country and ferrata evidence, plus either two independent source lineages or a route relation with two or more member ways |
| `corroborated` | The same basics with one lineage and one corroborating detail: a grade, a length, a duration, a description, an official link, or two or more members |
| `unconfirmed` | Anything else. Kept in the store and counted, never published |

Two copies of one dataset are one lineage. There is no second lineage for
OpenStreetMap data in this pass; the SAT list is the only one.

Existence is not access. No published row makes a claim about permission,
season, closure or conditions.

## Commands

```bash
npm run ferrata:baseline   # audit what exists before an import
npm run ferrata:osm        # the yield order: alpine countries first, resumable
npm run ferrata:sat        # read the committed SAT list
npm run ferrata:build      # canonical + verify + export + fold + reports
npm run ferrata:fold       # the duplicate fold pass alone (-- --dry-run to plan)
npm run ferrata:all
npm run validate:ferrata
```

Calibrate first:

```bash
python3 scripts/ferrata/run.py osm --only europe/andorra,europe/liechtenstein,europe/slovenia
```

`osm` keeps one extract on disk, writes the ledger after each extract, and never
downloads a finished extract again. `--refresh` re-reads the Geofabrik sizes;
`--force` re-parses extracts already done.

### The harvest ledger

Every leaf extract has one status in `.cache/ferrata/raw/osm/state.json`:

| Status | Meaning |
| --- | --- |
| `parsed` | Read, and its rows are in `.cache/ferrata/raw/osm/<leaf>.ndjson` |
| `skipped` | The disk guard stopped it. The reason is in `state.json` and `skips.log` |
| `failed` | Two attempts failed. The reason is in `state.json` and `failures.log` |
| absent | Pending: the next run reads it |

`reports/ferrata/coverage.md` prints the counts and every skipped or failed leaf
with its reason. A leaf is not dropped in silence.

The world plan is 513 leaves. A run reads the yield order in
`.cache/ferrata/only.txt`: the alpine and Mediterranean leaves where ferrata are
mapped. The ledger counts pending leaves inside that selection, and states the
world total next to it.

### Two rules the harvest depends on

- The Geofabrik plan keeps a leaf extract at **any depth**. Germany's alpine
  states are nested (`europe/germany/bayern/oberbayern`). A depth limit of two
  silently drops Bavaria, Baden-Württemberg and North Rhine-Westphalia.
- Pass 2 uses the `sparse_mem_array` location index, not the default
  `flex_mem`. OSM node ids span billions, so `flex_mem` grows by id range and
  needs gigabytes on a small extract.

Without the SAT seed file, `ferrata:sat` reports 0 rows and the manifest shows
0 fetched. It does not invent rows.

## Outputs

| Path | Committed | Contents |
| --- | --- | --- |
| `src/data/ferrata/catalog.json` | yes | Index of shards and the published count |
| `src/data/ferrata/routes/<key>.json` | yes | Published routes, sharded by first slug character |
| `src/data/ferrata/links.json` | yes | Official and source links |
| `src/data/ferrata/folded.json` | yes | Folded slug to parent route, so an old address stays live |
| `src/data/ferrata/meta.json` | yes | Counts, country coverage, source versions, gaps |
| `reports/ferrata/baseline.md` | yes | Source audit before the import |
| `reports/ferrata/coverage.md` | yes | Country-by-country coverage and gaps |
| `reports/ferrata/match-candidates.json` | gitignored | Auto, review and separate decisions |
| `.cache/ferrata/` | no | Raw rows, extracts, the working SQLite store and logs |

The output files are committed, so a fresh clone builds without the network.
`npm run build` does not run the harvest; it runs the validator over the
committed files.

## Known gaps

- OSM ferrata mapping is section-based and uneven. Austria, Italy, Switzerland,
  Germany and France are dense; most other countries are sparse.
- Only 327 route relations exist, so most published rows are assembled from ways.
- A route with no name in OSM publishes only when a permitted source names it.
- No specialist directory grants bulk reuse, so directory-only routes need an
  official page or written permission.
- The SAT list needs the official register. No seed file is committed, so
  `ferrata:sat` reports 0 rows and Trentino contributes only its OSM rows. A
  machine-readable export from SAT, or a transcribed copy of the official PDF,
  would fill this gap.
- Grades keep the source scale. A user-facing A–F conversion needs a published
  mapping that this pipeline does not have.
- Close pairs with different names stay two rows, because a name cannot prove
  they are one route. `reports/ferrata/duplicate-pairs.md` lists each one and
  the reason.
- Counts of 2,500 routes need the official-source phase. OSM alone is smaller.
