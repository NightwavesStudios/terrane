# Climbing data

Terrane's climbing catalogue starts with the **hierarchy**: countries, regions,
areas, crags, sectors and boulders. Routes, problems and grades are deliberately
out of scope for this pass. The schema accepts them later; no route row is
imported now.

This page describes what is collected, how it is verified, and what is still
missing. The numbers live in `src/data/climbing/meta.json` and
`reports/climbing/coverage.md`, never in prose that can go stale.

## Ferrata and alpine layers

The climbing map also draws individual via ferrata routes and alpine objectives
from `src/data/ferrata/` and `src/data/alpine/`. They are separate points and are
never merged into a crag row. The Via Ferrata and Alpine counts, the Climbing
category total and the climbing nav totals come from the rows those layers draw.
The old via-ferrata activity rows are no longer shipped.

## Sources

| Source | Role | Licence | Method |
| --- | --- | --- | --- |
| [OpenBeta](https://openbeta.io/) GraphQL API | Primary hierarchy | CC0 1.0 | `areas` walked by offset, 500 per page, every page cached |
| [OpenBeta Parquet export](https://github.com/OpenBeta/parquet-exporter) | Count cross-check only | CC0 1.0 | latest release downloaded, read with DuckDB |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/) | Global expansion | ODbL 1.0 | leaf `.osm.pbf` extract, `osmium tags-filter`, pyosmium, two passes |
| [Natural Earth](https://www.naturalearthdata.com/) admin-0/admin-1 | Country and region lookup | Public domain | offline point-in-polygon, 50m |

Mountain Project, theCrag and 27 Crags are link targets, not sources. No crawler
touches them. A Mountain Project id is stored only when OpenBeta publishes one
(`Area.metadata.mp_id`).

## What the sources do and do not provide

- OpenBeta has a complete named area tree with coordinates, a Mountain Project
  id, a description, a total climb count, and discipline totals
  (`sport`, `trad`, `bouldering`, `tr`, `ice`, `mixed`, `alpine`, `snow`, `aid`).
- OpenBeta **does not** provide a pitch distribution at area level and the
  Parquet export has no pitch column. Multi-pitch membership therefore comes
  from OSM tags only. This is a named gap, not a guessed value.
- The Parquet export is route-level and its `pathTokens` columns are truncated
  to five levels by the exporter's own SQL. It is used to check the climb count,
  never to build an area.
- `OpenBeta/climbing-data` says its raw route files are unavailable.
- OSM carries the tree in `site=climbing` relations. The relation comes after
  its members in the file, so the reader scans each extract twice: first for
  relations and membership, then for node and way geometry.
- A country extract holds tens of millions of objects and only a few hundred
  climbing ones. `osmium tags-filter` (the `osmium-tool` binary) cuts the file
  to the climbing keys and their referenced members in C++ before pyosmium sees
  it. On Switzerland this took 7 s and left a 0.1 MB file from 553 MB; the whole
  extract parsed in 10 s. Without the binary the harvester still runs, but the
  two Python passes read the full extract and a world pass is not practical.
- An OSM tag is evidence. Its absence is not evidence of absence.
- OSM data can state a capability that OpenBeta does not. The full pass of 439
  extracts produced 34,844 parsed rows, of which 31,900 have a name and a
  location and enter the store. Every one of the 553 multi-pitch entities has the
  basis `osm:climbing:multipitch` from `osm_climbing`; none comes from a length
  tag or a missing pitch count.
- The world pass is resumable across days. The ledger is written after each
  extract, so the list of finished extracts never depends on a clean shutdown.

## Discipline and segment rules

An area can hold several disciplines. Membership is many-to-many.

A published child is never left pointing at an unpublished parent. The export
walks up to the nearest published ancestor, keeps the original id in
`sourceParent`, and sets `hierarchy: "unresolved"` when no published ancestor
exists. Depth follows the exported tree. This flattens a container that failed
its own checks; it does not promote it.

| Discipline | Accepted evidence |
| --- | --- |
| `bouldering` | `climbing=boulder`, `climbing:boulder`, OpenBeta bouldering climbs, `metadata.isBoulder` |
| `sport` | `climbing:sport`, OpenBeta sport climbs |
| `trad` | `climbing:trad`, OpenBeta trad climbs |
| `top_rope` | `climbing:toprope`, OpenBeta top-rope climbs |
| `multi_pitch` | `climbing:multipitch` only — never route length, never a missing pitch count |
| `ice` | `climbing:ice`, OpenBeta ice climbs |
| `mixed` | `climbing:mixed`, OpenBeta mixed climbs |
| `dry` | `climbing:dry` |

The four segments map from those disciplines:

- **Bouldering** — `bouldering`
- **Single-Pitched Climbing** — `sport`, `trad` or `top_rope`
- **Multi-Pitch Climbing** — `multi_pitch`
- **Ice** — `ice`, `mixed` or `dry`

This is a claim about an **area**. It is not a claim that a route is
single-pitch. No route is classified here. Areas with no evidence get no
segment, not a default.

OpenBeta `alpine` is not ice. Alpine is a route style; it stays unclassified
until a source states an ice or mixed quality.

## Canonical model

One SQLite store (`.cache/climbing/climbing.sqlite`, gitignored) holds the
normalized tables. It is rebuilt from the raw rows on every run, so a bug in the
build cannot destroy evidence.

| Table | Holds |
| --- | --- |
| `data_sources` | Source, licence, endpoint, version, fetch time |
| `source_records` | One row per source feature, raw JSON preserved |
| `canonical_entities` | The deduplicated hierarchy and publication state |
| `entity_names` | Every source name for an entity |
| `entity_disciplines` | Many-to-many discipline evidence with a count and a basis |
| `entity_relationships` | Source-level parent links, including absorbed rows |
| `entity_sources` | Which source rows make up an entity, and how they matched |
| `geometries` | GeoJSON point, line, polygon or bbox per source |
| `external_links` | Mountain Project and official links |
| `verification_events` | Every check, score and reason |
| `match_candidates` | Auto, review and separate decisions |

The schema is plain SQL. Moving it to PostgreSQL/PostGIS later is a loader port,
not a redesign. This is a deliberate deviation from the brief: Terrane has no
server database, and the build must stay offline and reproducible.

## Matching

No universal distance threshold is used. Two crags 80 m apart can be different
crags, and one crag can sit 900 m apart in two datasets.

1. The same Mountain Project id is the same place.
2. Identical normalised name, within 300 m, compatible kind, parent agreement.
3. Identical name, within 150 m, identical kind, some parent information.
4. Score 0.90 or more within 1 km is a **review** candidate, never a merge.
5. Everything else stays separate.

The score combines name similarity (45%), distance (30%), parent agreement
(15%), kind (8%) and discipline overlap (2%). One-to-one assignment is greedy by
score. A conflicting auto match is demoted to review.

An absorbed OSM row keeps its source record and its provenance. Its children are
re-parented to the OpenBeta entity that absorbed it.

## Publication states

| State | Rule |
| --- | --- |
| `verified` | Name, coordinate, country and discipline evidence, plus either two independent lineages or an OpenBeta area with climbs and a Mountain Project id |
| `corroborated` | Same basics with one lineage and one corroborating detail (climb count, two or more climbing tags, a boulder, or a resolved parent) |
| `unconfirmed` | Anything else. Kept in the store and counted, never published |

Two mirrored copies of one dataset are one lineage. OpenBeta is one lineage even
when the Parquet file agrees with the API.

Existence is not access. No published row makes a claim about permission,
season, closure or conditions.

## Commands

```bash
npm run climbing:openbeta   # walk and cache the area tree, fetch the Parquet check
npm run climbing:osm        # the world pass, resumable, one extract on disk at a time
npm run climbing:build      # canonical + verify + export + reports
npm run validate:climbing
```

Calibrate first:

```bash
python3 scripts/climbing/run.py osm --only europe/andorra,europe/luxembourg,europe/switzerland
```

The three-extract calibration, measured on 2026-12-09:

| Extract | Bytes on disk | Rows | Crags | Boulders | Areas | Parse time |
| --- | --- | --- | --- | --- | --- | --- |
| Andorra | 3.5 MB | 13 | 13 | 0 | 0 | under 1 s |
| Luxembourg | 48 MB | 10 | 10 | 0 | 0 | under 1 s |
| Switzerland | 553 MB | 1,509 | 1,011 | 465 | 33 | 10 s |

Download speed is the limit for the world pass, not parsing. At about 1.3 MB/s
from Geofabrik, the planned 76.6 GB is roughly 16 hours of download time. The
harvest writes the ledger after every extract, so a stopped run resumes at the
next extract and never downloads a finished one again.

A finished extract is never downloaded again. `--refresh` re-reads cached
OpenBeta pages and Geofabrik sizes; `--force` re-parses extracts already done.

## Outputs

| Path | Committed | Contents |
| --- | --- | --- |
| `src/data/climbing/catalog.json` | yes | Index of shards and the published count |
| `src/data/climbing/areas/<key>.json` | yes | Published hierarchy rows, sharded by first slug character |
| `src/data/climbing/links.json` | yes | Mountain Project and official links |
| `src/data/climbing/meta.json` | yes | Counts, per-segment coverage, source versions, gaps |
| `reports/climbing/baseline.md` | yes | Source audit before the import |
| `reports/climbing/coverage.md` | yes | Per-segment coverage and gaps |
| `reports/climbing/match-candidates.json` | yes | Auto, review and separate decisions |
| `.cache/climbing/logs/` | no | Per-run log, including calibration timings |
| `.cache/climbing/raw/` | no | Raw OpenBeta pages, Parquet file, OSM rows |
| `.cache/climbing/climbing.sqlite` | no | Working canonical store |

## The app catalogue

The site's climbing layer is built from this export, not from the old OpenBeta
snapshot. Source version: the 439-extract store built on 2026-12-09.

```bash
python3 scripts/climbing/app_spots.py   # store -> spot source rows
node scripts/climbing/apply-spots.mjs   # audit, shards, meta, report, prunes
node scripts/climbing/check-spot-counts.mjs --write
```

What the audit does, unchanged from the OpenBeta sync:

- a row needs a name and a stable key (`<Mountain Project id>` or
  `ob<12 hex>`), and it must not be a known closure, private-land rule,
  facility, tour product, placeholder or duplicate identity;
- a synthetic key needs its exact OpenBeta area page, so a reader can open the
  source. A row with no citable page is blocked, not published;
- a tier-1 row must pass the doability manifest (a recorded climb or a live
  public-access source). A tier-2 row is listed from its OpenStreetMap element
  page and skips that manifest; the approved decision below covers it.

Result on 2026-12-10: 49,652 published (36,164 tier 1, 8,294 tier 2 and 5,194
tier 3 rows), 222
blocked, after 7,155 sector, sub-area, boulder and single-problem rows were
folded into their parents. Blocked: 111 duplicate identities, 47 children of a
closed parent, 44 known closures, 14 synthetic source rows, 4 with no activity
evidence and 3 placeholder names. `reports/climbing/app-catalogue.json` holds
the counts for the current build.

The site shows 9,182 of them as map points (1,022 tier 1, 7,440 tier 2 and 720
tier 3). The globe places all 9,182 of those rows. The other 40,273 published
rows are sections: they keep their page but are not map points and are not
counted.
The four
activity counts on the site come from that set:

| Activity | Places | Source styles folded in |
| --- | ---: | --- |
| Bouldering | 3,010 | `bouldering`, deep-water solo |
| Single-Pitched Climbing | 6,658 | `sport`, `trad`, top rope |
| Multi-Pitch Climbing | 463 | `multipitch` (OSM tag), aid |
| Ice | 247 | `ice`, `mixed` |

These are "areas you can do X" counts. Each area counts once per activity, so
no count can exceed the 9,182 shown map points, and none of them is a share.

Two runs of `apply-spots.mjs` write byte-identical shards, meta and report.
With the merge, attach and recovery stages fixed, two consecutive spot builds
are also byte-identical: the merge ledger, the Mountain Project match ledger
and the recovery report are committed inputs, so the second run has nothing to
change. `reports/climbing/app-catalogue.json` records the counts and the
blocked rows for this build.

## Citation tiers and weighted disciplines

A row needs a page a reader can open. Two tiers now count:

- **tier 1** is a guidebook or area page: the OpenBeta area page, or the
  Mountain Project area page built from the numeric key. A tier-1 map point
  ships whether or not it passed the live access check; a row without a
  verdict keeps its source page, carries the "OSM only" badge and ranks below a
  verified row. The check still decides the badge and the rank, not the row.
- **tier 2** is the OpenStreetMap element page for the node, way or relation
  the row came from. OpenStreetMap is ODbL, so the link is a real citation, but
  it ranks below a guidebook page. A tier-2 row is shown with an "OSM only"
  badge and never claims a doability check it did not pass.

The ingest writes the tier on every row (`row[14]`). The audit accepts either
host as the source page and blocks a row only when neither exists. No row is
blocked for a missing source URL any more.

The rendered set is 9,182 map points: 1,022 tier 1, 7,440 tier 2 and 720 tier 3,
out of 49,652 published. **All 9,182 are drawn**. The remaining 40,273 published
rows are sections with a page but no map point. 222
rows stay blocked: 111 duplicate identity, 47 parent closure, 44 known closure,
14 synthetic source record, 4 no activity evidence, 3 placeholder name.

### Scope fix for depth-1 rows

The first A1 build reported multi-pitch rising only from 1 to 100. The cause was
the scope rule, not the citation: `is_published_place` dropped every row with
`depth < 2` to remove country nodes, and 453 OSM crags that carry multi-pitch
evidence sit at depth 1 with no parent. The rule now identifies a country by
its kind. Every other place at depth 1 is kept; US state rows at depth 2 stay
excluded.

Multi-pitch evidence resolves as 553 OSM entities: 514 shown points after the
merge folded 9 multipitch child rows into parents that already carried the
style, 1 duplicate identity blocked and 38 rows outside the published set.
Multi-pitch is still OSM-only; see the named gap below.

## One point per crag

The catalogue used to list a sector, a sub-area, a boulder and a single problem
beside the crag that contains them. They are now one point. The rule is in
`scripts/climbing/merge-subareas.mjs` and is deliberately narrow and auditable:

| Rule | Child | Parent | Distance | Name |
| --- | --- | --- | ---: | --- |
| `boulder` | kind `boulder_area` | any published place | ≤ 2,000 m | any |
| `single_problem` | leaf, exactly 1 recorded climb | any published place | ≤ 300 m | any |
| `sector_or_sub_area` | leaf | any published place | ≤ 300 m | normalized child name contains the parent name or is contained by it |

"Leaf" means the child has no published children of its own. A merge walks up
to the nearest surviving ancestor, so a boulder inside a sector inside a crag
lands on the crag. The child's styles add to the survivor's weights; the
routes are still counted, on the point a person would go to.

A true parent that is a different climbing place keeps its own point. A crag
inside a mountain is not folded unless its name is the mountain's name (or is
contained by it) and it is a leaf within 300 m. A group row with published
children is never folded, because it is not a sector.

The merge runs after the audit as well, because the audit can unblock a parent;
it repeats until a pass finds no merge. A parent that shares its normalized
name and point with another row is never a merge target, so a pass cannot
strand styles on a copy the audit may drop as a duplicate identity.

Result: **7,155 rows merged into 3,441 parents** (878 sector or sub-area, 5,180
single-problem, 1,097 boulder). Published rows fell from 56,578 to 49,430.
Top-level areas are 7,738, three more than before because the re-audit
unblocked six rows and three of them are roots; no root was merged. Every
merged key, its target, rule, distance and weights are in
`reports/climbing/merges.json`; no row is dropped silently. Two rows merged
into a parent that a later audit pass blocked as a duplicate identity of the
same named point; both remain recorded in the ledger.

## Showing the hidden rows

About 33,500 published rows never reached the site because the live doability
manifest held no positive verdict for them. Per reason:

| Reason the row was held back | Rows | What it means |
| --- | ---: | --- |
| `recorded_climbs_below_minimum` | 22,814 | The row has recorded climbs but fewer than five, so it never entered the live expansion batch. This is an internal batch threshold, not access evidence. |
| `no_doability_source` | 9,397 | No exact, accepted doability page; usually only the OpenBeta UUID page, which is a client-rendered shell. |
| `source_blocked` | 1,224 | The exact source page was rate-limited or blocked during the live run. |
| `source_dead` | 60 | The exact source page returned 404. |
| `no_doability_verdict_recorded` | 48 | No verdict row for the key. |

A total of **5,844 of those rows were folded into a parent** by the merge rule,
so they no longer need their own verdict. **15,508 rows were recovered** on
exact Mountain Project area evidence, and **12,191 are still held back**:
11,492 have no Mountain Project id at all, 385 have an id whose slug does not
name the place, and 314 have an id that the directory lists without a slug.

Recovery evidence is the Mountain Project published area sitemap: one URL per
area, with its id and slug. A row is recovered only when its id is listed and
the slug names the same place. All 15,508 rows recovered this way. An earlier partial pass also
rechecked 862 exact area pages with HEAD, before the sitemap became the primary
evidence; those rows are inside the 15,508. The verdict is written into the committed
manifest `public/data/verification.json`. The live verifier that produced it now
lives on the branch `backup/activity-data-2026-12-10`. No access page is invented
and the gate is not removed. The per-reason and per-country
detail is in `reports/climbing/recovery.json`.

Tier-2 rows need no manifest verdict: they cite their exact OpenStreetMap
element page, carry the "OSM only" badge and rank below a verified row. The
build gate now ships them, which it previously did not; the client loader
already had the rule. That is why the built site and the rendered counts
agree at 8,294 OSM-only rows.

## Mountain Project directory

Mountain Project is used as a directory only: area id, name, location and area
type. No route name, grade, description or photograph is read or stored.

- `scripts/climbing/fetch-mp-directory.mjs` fetches the published XML sitemap
  index and the 84 area sitemaps. It stores `data/climbing/mp-areas.json`:
  **83,062 area ids and slugs**. It reads no area page.
- `scripts/climbing/attach-mountain-project.mjs` uses the OpenBeta (CC0 1.0)
  mirror for name, point and area type, because the sitemap has no coordinate.
  It matches a row to a directory area only when the country is the same, the
  normalized names are identical and the points are at most 300 m apart; one
  id attaches to at most one row and the nearest candidate wins. A boulder-
  typed area adds `bouldering` when our own source recorded no style; no other
  discipline is inferred from area type.

**34,992** directory areas have a mirrored name, point and type; **48,480** are
listed without a country. **33,733** of 49,652 rows carry a Mountain Project
id, 55 of them by this name-plus-location match (the rest came from OpenBeta
or the International harvest below). **49,660** directory areas have no row.
`reports/climbing/mp-coverage.md` has the per-country table: rows, mirrored
directory areas, matched, unmatched on our side and unmatched on theirs, plus
the countries with thin coverage.

### International directory (second source)

The sitemap is global, but the OpenBeta mirror behind the name-plus-point match
is US-only. `scripts/climbing/fetch-mp-international.mjs` walks the public
International area pages from a continent root, and
`scripts/climbing/apply-mp-international.mjs` turns the facts into normal rows.

- Directory fields only: id, name, slug, point, breadcrumb and child links. No
  route, grade, description, photograph or topo is read or stored.
- robots.txt is read first and its `Crawl-delay` is obeyed: **60 seconds per
  page** today. Every page is cached under `.cache/mp-international/`. The
  queue and facts live in `data/climbing/mp-international-ledger.json`, so a
  later run continues where the last one stopped.
- A batch is `npm run climbing:mp-intl -- --limit 30`. Batch 1 took **31m 15s**
  for 30 pages. It covered Italy and the Dolomites: 28 areas with facts, 28
  rows added, 0 matched to an existing crag, and 132 pages left queued.
- An area matches a published row by Mountain Project id, then by normalized
  name within 200 m. Only a miss becomes a row, so a crag never gets a second
  point. A new row is tier 1, source-only (code 3, no invented access verdict)
  and takes the normal badge and lower rank; the final fold decides its point.
- The page does not publish an area-type field. The row kind comes from the
  child list and the name (`area`, `crag`, `boulder_area`); the report labels
  this as derived.
- After each batch run `climbing:mp-intl:apply`, `climbing:dedupe`,
  `audit:climbing-spots`, `climbing:finalize`, `check-spot-counts --write`,
  then `climbing:mp-intl:apply -- --report`.
- A published directory parent becomes the row's hierarchy parent. The final
  fold uses that edge, so a late-added parent cannot leave its children holding
  the pins.

Result after seven 30-page batches plus a retry: **221 rows added, 1 matched**;
published rows 49,430 → 49,652. Batch 1 was 30 pages in 31m 15s (28 rows).
Batch 2 was 30 pages in 30m 25s, plus 14 areas saved when the cloud runner
restarted, for 44 more rows. Batch 3 was 30 pages in 30m 13s: 30 rows, 0
failures, 30 network fetches and 0 cache hits. Batch 4 was 30 pages in 30m 15s:
30 rows, 0 failures, 30 network fetches and 0 cache hits. Batch 5 was 30 pages
in 30m 19s: 30 rows, 0 failures, 30 network fetches and 0 cache hits. Batch 6
was 30 pages in 30m 22s: 28 rows plus 2 failures (`fetch failed` and `HTTP
500`). Batch 7 was 30 pages in 30m 17s: 30 rows, 0 failures, 30 network fetches
and 0 cache hits. The two failures from batch 6 were last in the FIFO queue, so
I moved them to the front and retried them in a 2-page pass: 2 pages in 2m 3s,
1 row added and 1 matched, 0 failures. Directory areas: 222; queue: 117. The
final hierarchy pass folds all 222 into the Dolomites family: **1 point and 221
sections**; the last pass added 6 exact-coordinate siblings. After all passes,
map points are 9,142 and 9,109 are drawn; sections are 40,312.
`reports/climbing/mp-international.md` has the per-country table and the 21
countries that are still thin, with the reason.

At about 62 seconds per page, the 23,924 Europe areas need about 17 days of
requests. A 30-page batch takes about 31 minutes, so the crawl is the limit,
not the build.

### Hierarchy fold: one map point per crag

The hierarchy edge is the truth. A published row whose parent is a published
climbing place is a section of that place, with **no distance limit, no name
test and no climb-count test**. It keeps its page and its own styles, loses its
map point, and its styles add to the crag. The crag is the highest ancestor
whose own parent is a region, state or country. A region, state or country row
is never a climbing point.

A region is a root whose name is its own region breadcrumb (Georgia,
California), a row whose name equals its region, or a row named with an
administrative word (Metro, Region, County, Province) whose parent is a root or
another region. A root named High Sierra is a climbing area, not an
administrative row. "Area" and "Country" alone are not administrative words: a
crag can be named "Bob Callan Trail - Bridge Area" or "Wine Country", and
those rows keep the family point. A real state or country is caught by the
breadcrumb rule.

A land-manager row at the top of a family is administrative too: a national
park, state park, forest, wilderness, preserve, reservation or management area
is not a crag. The point goes to the highest climbing place below it. A park
nested inside a crag is a section of that crag, not a new family top. A
land-manager row with no published child is a standalone crag named after the
land unit, so it keeps its point.

Worked example, exactly as the source reads it:

```
United States › Georgia › Metro-Atlanta Area › Palisades, The › Trump's Wall Area
```

Georgia is a state, Metro-Atlanta Area is a region, Palisades, The is the crag,
and Trump's Wall Area is a section. The map shows one point at the Palisades;
Trump's Wall Area keeps its page.

Map points within 0.25° of each family, before and after:

| Family | Before | After |
| --- | ---: | ---: |
| Palisades, The (Atlanta) | 69 | 17 |
| Palisades & Surrounding Peaks (Sierra) | 194 | 2 |
| Chopping Block | 527 | 13 |
| Middle Earth (High Desert) | 271 | 1 |

First-pass result: **9,274 published map points**, 39,952 sections under 1,079
crags and 204 region rows without a point, before the near-duplicate pass and
late parent admission below. The first-pass ledger is
`reports/climbing/hierarchy-fold.json`.

### Final hierarchy pass

The first fold can run before a parent row exists. Parent admission and the
International apply can add a parent later, and the children then keep the
pins. `npm run climbing:finalize` runs after every pass that can add or
re-parent rows. It uses the same `foldHierarchy` rule and the final edges, so
the crag takes the point back from its sections.

The pass is idempotent: a second run with no moved row leaves the shards and
`reports/climbing/hierarchy-final.json` unchanged.

Result on 2026-12-10: **9,160 → 8,839 map points**, **40,161 → 40,482
sections**, **81 families changed**. 397 rows became sections (382 with a
distinct coordinate, 15 sharing their parent's exact coordinate) and 76 crags
gained the point. Bob Callan Trail - Bridge Area now holds one point; Smyrna
Wall, Bridge Block and Teddy's Rock keep their pages and become sections. The
next International batch added 44 sections and no point. The land-manager
pass then moved 59 family points from parks and forests to 362 crags below
them: map points 8,839 → 9,142, drawn 8,806 → 9,109, sections 40,526 → 40,163,
421 families changed. Later International batches then added 149 sections. The
data-audit fixes moved 33 false whole-degree points to real source points,
fixed the duplicate Cedar Bluff id, reordered 64 inverted names, and folded 40
rows that shared one coordinate into their crags: map points 9,142 → 9,102,
drawn 9,109 → 9,102, sections 40,312 → 40,353, published 49,651 → 49,652.
Batch 9 added no rows but promoted 83 crags: map points 9,102 → 9,183,
drawn 9,102 → 9,183, sections 40,353 → 40,272. The regional-default guard
then suppressed 3 false pins and kept one source-exact point: map points
9,183 → 9,182, sections 40,272 → 40,273. Yosemite National Park now holds no point; Yosemite
Valley holds its own point and its four child sections hold none. The 59
families are listed before and after in
`reports/climbing/land-manager-families.json` (table:
`reports/climbing/land-manager-families.md`).

`npm run validate:climbing` fails if any published map point has a published
climbing ancestor. A point may still have a region, state or country parent.
It also fails if a published map point sits on a whole degree or a coordinate
with a zero decimal. The fold suppresses that pin; the row stays published
without one. A source-exact point passes only with an entry in
`data/climbing/coordinate-point-allowlist.json` that matches its source URL
and both numbers.

### Near-duplicate points

Two published map points that share a normalized name and sit within **200 m**
of each other are the same crag listed twice. The most trustworthy row keeps
the point: verified, then source, then OSM-only; a fuller row breaks the tie and
the stable key breaks the last one. Every other row in the group becomes a
section under the kept row: it keeps its page and its own styles, loses its map
point, and its styles add to the kept row.

Result on 2026-12-10: **124 groups**, **266 rows**, **142 rows became sections**,
with no row removed: **9,274 → 9,132 map points**. The group-by-group ledger is
`reports/climbing/near-duplicate-merges.json`. `npm run climbing:dedupe` runs
after `npm run climbing:fold`, and a rerun is a no-op because a merged row is no
longer a map point.

### Display names

The source writes some names as "Palisades, The". The label moves a trailing
", The" to the front ("The Palisades") and changes nothing else; "Parent, Child"
names stay as they are. The URL still comes from the source name, so old links
keep working. 77 map points carry this pattern.

### Parent admission (tier 3)

A parent row can be published and still not ship: it has no access verdict of
its own. Its sections ship, so the map showed a heap of sections with no crag
above them. `scripts/climbing/admit-parents.mjs` admits such a parent at tier 3
when it holds at least two published direct children that already ship on their
own evidence (tier 1 verified or tier 2 OSM-only). The row keeps its own name,
point, style totals and citation. Nothing is copied from the children, no climb
total is invented and no check is claimed. The page shows the "Source only"
badge. A parent admitted by this rule cannot pull its own parent in: only a
section that ships on its own evidence counts, so the rule cannot walk up to a
continent.

The Mountain Project directory supplies an id when it can: a mirrored name and
point within 300 m, or a sitemap name that is unique. An ambiguous name attaches
no id, because two areas can share it.

Mountain Project area **107134105** (`the-palisades`) is the worked example:

- It is **not** in the mirrored directory (the 34,992 OpenBeta-linked areas).
  Only the published sitemap lists its id and slug, so there is no directory
  point or area type to copy.
- Our own row for the place is **Palisades, The** (`obd440e0c68a70`) at
  33.89129, -84.4413, with 104 recorded climbs and no Mountain Project id. The
  access gate hid it, so its ten sections (Bamboo Forest Area, Mangler Area,
  Palisades North, Riverside Cliffs Area, ...) shipped without a parent point.
- `the-palisades` is shared by two sitemap areas: 107134105 (Greater Atlanta)
  and 123911131 (San Francisco Bay). Attaching either id would be a guess, so
  the row is admitted on its own OpenBeta page and carries no Mountain Project
  id.

Result: **4,914 parent areas admitted**, covering **27,366 shown sections**:
17 with a directory id, 7 with a directory name, 3,561 with a unique sitemap
name, 957 with an ambiguous name (no id attached) and 372 on their own source
page only. The ledger is `reports/climbing/parent-admission.json`.

A merge target must now ship (tier 1 verified, tier 2 OSM-only or tier 3
admitted). A hidden parent would take the child's styles off the map, so the
child keeps its own point; the merge ledger counts those as
`keptForHiddenParent`.

### Named gap: multi-pitch and ice

Multi-pitch cannot be inferred from an area type. Mountain Project does not
publish a pitch count at area level and its directory has no multi-pitch type;
OpenBeta has no pitch distribution either. The only evidence the catalogue
accepts is the OpenStreetMap `climbing:multipitch` tag, and every tier-2 row
that carries it is already shown. Multi-pitch therefore stays at 514 points
and does not grow with the recovery.

Ice is 151 map points: the hierarchy fold kept ice weights on the crag, and
recovery exposed 57 numeric-key rows whose only missing evidence was the
unchecked area page. The 692 ice rows still held back have no Mountain Project
id, so no exact directory page exists for them. The next harvest must target
OSM `climbing:ice` and `climbing:multipitch` tags and national ice inventories
rather than Mountain Project area types.

### Approved decision: tier-2 rows do not pass the doability manifest

The user approved this on 2026-12-09. These rows are listed from OpenStreetMap
alone and are not checked for access. A tier-1 row is still shown only when the
live doability manifest holds its key. A tier-2 row is shown on its
OpenStreetMap element page, with the "OSM only" badge, and never claims a
doability check it did not pass.

The badge does work in discovery. A verified row ranks above an OSM-only row
when the two are otherwise equal, and the "Verified only" filter on `/climbing`
keeps just the rows that passed the manifest. OSM-only rows stay in the default
view: they are never hidden to make the catalogue look stricter. Both tiers
count towards the four "areas you can do X" numbers in the table above.

## Weighted disciplines

A spot carries its styles with a weight. The weight is the number of routes or
problems the source records for that style; when the source only states that a
discipline is present, the weight is 1. `src/lib/climbingActivities.ts` folds
the styles into the four activities and exposes two separate numbers:

- **Areas you can do X** counts each spot once when X appears at all. This is
  the headline count on every discipline row. It is the only site-wide number:
  there is no site-wide share, so the panel cannot suggest that one aggregation
  is the climbing world's split.
- **A spot's own pie**, on its page and its card, divides its own weights by
  their own sum and always totals 100%.

Current counts and shares are in `reports/climbing/app-catalogue.json`.

## Marker colours

Every climbing place on the map is drawn in one colour, `#e39b73`. Disciplines
have no colour of their own, so the marker key lists the climbing family once.
Via ferrata routes (`#0072b2`) and alpine objectives (`#f0e442`) keep a colour
each: they are their own catalogues, not crags, and a group pie shows them beside
the climbing colour. A group never splits climbing into disciplines.

A spot with one discipline is a solid dot in that colour. A spot with two or
three is still one place, drawn as one marker of that many shades of the same
colour, in the same weights and the same order as its own pie:
`src/lib/spotMarker.ts` calls `spotSlices` and does no weighting of its own, and
the place card and place page paint the same segments. The disciplines are named
on the place's page, under "Share of this area", which is where a reader learns
them now that the marker is one colour.

A single place draws at one constant diameter (`POI_PLACE_DIAMETER`) at every
zoom, with no zoom floor on its layer. Below the clustering ceiling it is drawn
as its own dot whenever it is outside every group, so only the grouping changes
with zoom. The first click on a marker moves to the place and opens its card; a
second click on that marker opens the page.

The split is drawn as a generated pie image per share split, in the same way as
the group pies. MapLibre asks for `spot-marker-<codes>/<percents>` the first
time that split is drawn, and the image is cached after that, so only splits on
screen cost anything. A group keeps a category pie and its count: a group holds
many places, so it has no single share of its own to draw.

## Known gaps

- OpenBeta has no pitch distribution at area level; multi-pitch is OSM-only.
  Mountain Project's area directory does not type multi-pitch either, so the
  merge and the Mountain Project pass cannot close this gap.
- The OpenBeta Parquet export has no pitch column and truncates `pathTokens`.
- OpenBeta's raw route files are unavailable.
- Mountain Project, theCrag and 27 Crags have no authorized bulk access here.
- OSM climbing tagging is uneven. Absence is not absence of climbing.
- The world OSM pass is large (439 extracts, 76.6 GB) and runs at the speed of
  the Geofabrik download. Progress is in `.cache/climbing/raw/osm/state.json`;
  move that ledger to see what is done and what remains.
- Areas outside OpenBeta's country roots cannot join its hierarchy. They are
  kept with `hierarchy: "unresolved"`, not attached to an invented parent.
- No route, problem, grade, pitch or descent row is imported in this pass.
