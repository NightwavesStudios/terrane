# Alpine data

Terrane's alpine catalogue is separate from the climbing hierarchy. The climbing
pipeline collects **places** (countries, regions, areas, crags, boulders). The
alpine pipeline collects **objectives** (mountains) and **ascent routes** (the
ways up them).

One mountain is one objective. A normal route, a north ridge and a south face are
three routes under that objective, never three mountains.

The numbers live in `src/data/alpine/meta.json` and `reports/alpine/`, never in
prose that can go stale.

## Shipped in the app

The app loads this catalogue from `src/data/alpine/` at runtime: `catalog.json`,
`objectives/<key>.json` and `routes/<key>.json`. There is no second alpine
source, and no older alpine activity rows are shipped. When an objective matches
an existing peak record by name and coordinates, its page links to that peak
page instead of creating a second record of the same mountain.

The catalogue-wide POI gate (`npm run verify:pois`) reads these shards through
the same row rules as the client loader, counts them in its totals and
spot-checks one published objective against its Wikidata item and Wikipedia
page. The field rules stay in `npm run validate:alpine`.

Licences: Wikidata is CC0 1.0, OpenBeta is CC0 1.0, and Wikipedia text is
CC BY-SA 4.0. The source table below has the links.

## Sources

| Source | Role | Licence | Method |
| --- | --- | --- | --- |
| [Wikidata](https://www.wikidata.org/) | Candidate base: mountains, countries, ranges, articles, first ascents, glaciers | CC0 1.0 | SPARQL, paged and cached per offset; QLever for bulk, WDQS as fallback |
| [OpenBeta](https://openbeta.io/) | Route-level alpine climbs and alpine area totals | CC0 1.0 | the area pages and Parquet file the climbing pipeline already cached; no new request |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/) | Deferred: peaks, glaciers, ridges, climbing features near objectives | ODbL 1.0 | opt-in stage, one extract at a time, own ledger |
| [Natural Earth](https://www.naturalearthdata.com/) | State or province for published rows | Public domain | offline point-in-polygon, 50m |

Not ingested, and why:

| Source | Reason |
| --- | --- |
| Himalayan Database | The licence allows one personal copy and forbids giving or distributing the data. Manual reference only. |
| Camptocamp.org | Substantial extraction for reuse needs prior written permission. Link target only. |
| American Alpine Club / AAJ | Copyrighted articles. Link target only. |
| Mountain Project, theCrag, 27 Crags, Peakbagger | No authorized bulk access. A Mountain Project id is stored only when OpenBeta publishes one. |

## What each source does and does not give

- Wikidata gives the mountain, its coordinate, elevation, prominence, range,
  country, English article and, where recorded, a first-ascent statement with its
  date and participant. It also gives glacier coordinates, which is the only
  global glaciated-terrain evidence in this build.
- Wikidata does **not** give a route. A first ascent is a documented event, not a
  route record.
- OpenBeta gives individual alpine climbs with their own grade, length,
  first-ascent text and coordinate. Its alpine coverage is almost entirely the
  United States and Canada: 7,138 alpine routes of 232,034, with 2,703 areas that
  report alpine climbs.
- An OpenBeta area total is a claim about the area, not a route. It is evidence
  only and never becomes a route row.
- OSM is discovery and terrain evidence. Its absence is not evidence of absence.
  The OSM stage is deferred because a second world pass is about 76 GB and would
  compete with the climbing harvest.

## Heights and units

A height without its unit is not a height. Wikidata writes some United States
peaks in feet, so the import states every published height in metres in two
steps:

1. **Bulk pass.** The base query reads the truthy value without its unit. A value
   above 8,848.86 (the height of Everest) cannot be metres, so it is read as feet
   and divided by 3.28084. That covers 872 elevations and 3 prominences.
2. **Exact pass.** The statement-with-unit form is too slow for QLever at world
   scale, so a second, small query asks only for the objects near the gate
   (score 50 or more). It reads `P2044` and `P2660` with their own unit and
   rewrites each height from that unit. The answers are cached in
   `.cache/alpine/raw/wikidata/units.json`, so a rebuild is offline and
   identical.

The value as written and its unit are kept in `evidence_json` as
`elevation_source` and `prominence_source` (for example `14159 ft` or `4421 m`).
No published row holds a height without a stated unit: a value the source leaves
unitless keeps the source number, is marked `(bound)` in its evidence, and stays
out of publication.

This matters: many United States prominences were three times too large when
read as metres. After the correction 463 objectives publish instead of 564, and
tier 1 fell from 237 to 160.

## Scoring

Every candidate is scored out of 100. The score and its five criteria are stored
with the raw evidence, so a score can be re-derived without a new import.

| Criterion | Weight | Evidence accepted |
| --- | ---: | --- |
| Genuine alpine environment | 25 | a glacier within 2 km (16) or 5 km (9); alpine climbs in the area (9); an attached alpine route (20); a summit in a classified alpine range (12) |
| Mountaineering character | 30 | a stated route grade (22), an alpine route (14), an alpine or ice/mixed area total (14/4), or a documented first ascent on glaciated terrain or in a classified alpine range (14) |
| Established, documented objective | 20 | first ascent (10), English article (6), prominence of 300 m (2), elevation of 3000 m (2) |
| Credibility of sources | 15 | Wikidata base (8), citable article (4), OpenBeta (3) |
| Meaningful independent objective | 10 | prominence 1000 m (10), 300 m (7), 100 m (4), isolation 1 km (2) |

No criterion is read from height alone. A high, undocumented hill scores nothing
for environment or technical character.

## Range classification

`scripts/alpine/alpine-ranges.json` lists the ranges that count as alpine ground:
Alps, Andes and Cordillera, Himalaya, Karakoram, Hindu Kush, Pamir, Tian Shan,
Kunlun, Caucasus, Pyrenees, Scandes, Carpathians, Southern Alps, Rocky Mountains,
Coast Mountains, Cascades, Sierra Nevada, Alaska Range, Ellsworth Mountains,
Ruwenzori and Mount Kenya.

The list is a classification, not a source fact, so it is reviewed by hand and
bounded. It also names the sub-ranges that the Wikidata range name uses for the
same ground: Baltoro Muztagh under the Karakoram, Mont Blanc massif under the
Alps, Tengritau under the Tian Shan, East African mountains, and the well-known
sub-ranges of the Rockies, the Cascades and the Alaska ranges. A summit matches
when its Wikidata range name contains a listed name,
ignoring case: `Pennine Alps` matches `alps`, `Mahalangur Himal` matches `himal`.
A match adds 12 environment points when there is no route and no alpine area, and
it lets a documented first ascent score 14 technical points when no glacier was
found. The list never adds points on its own, never overrides an exclusion and
never changes a coordinate, a name or a country. A sub-range that is not named in
the list gets no range points.

Hard exclusions run first and override the score:

- no usable name;
- no usable coordinate;
- no country;
- no documented ascent, no route and no alpine evidence;
- a duplicate of a higher-scored record.

Publication gates:

| Score | Meaning |
| --- | --- |
| 80–100 | Strong alpine qualification. |
| 70–79 | Qualifies, subject to evidence review. Published only when verified or corroborated. |
| 50–69 | Research candidate. Never published. |
| Below 50 | Excluded. |

## Tiers

- **Tier 1** — three or more attached routes, or 500 or more alpine climbs in the
  area, or elevation of 5000 m with prominence of 1000 m.
- **Tier 2** — published with a score of 80 or more.
- **Tier 3** — published with a score of 70 or more.

A tier is a catalogue position, not a quality claim about the mountain.

## Verification

| State | Rule |
| --- | --- |
| `verified` | Name, coordinate, country, environment evidence and technical evidence, plus either two independent lineages or an article, a first ascent and glaciated or classified alpine ground |
| `corroborated` | The same basics with one lineage and a corroborating detail |
| `unconfirmed` | Anything else. Kept and counted, never published |
| `rejected` | A hard exclusion applies |

Wikipedia and Wikidata are one lineage, not two. OpenBeta is the second lineage.
Many websites that repeat the same original listing are not corroboration.

## Routes

A route is attached to an objective only when the source places it there:

1. the route's area, crag or region name equals the objective name, within 50 km;
2. or the route lies within 1000 m of the objective coordinate.

Everything else stays in `reports/alpine/routes-unattached.json`. No parent is
invented.

A route publishes only under a published objective: 1,331 routes publish, and
280 more stay with their unpublished objectives. When an objective falls
below the gate, its routes are kept in the store and in
`reports/alpine/routes-unattached.json`, but they do not publish.

A route is dropped only when it repeats another route on the same objective with
the same name, type and grade. The source sometimes holds one climb twice with a
slightly different first-ascent note or a few metres apart; that is one route, and
the row with the fuller first-ascent and length is kept. A different grade or
type is a different route and both rows stay.

Route styles are stored as a list, never forced to one value: `alpine`, `rock`.
A style or grade is never inferred from the mountain's elevation. The source's
grade string and grading system are kept as written.

## Canonical model

One SQLite store (`.cache/alpine/alpine.sqlite`, gitignored) is rebuilt from the
raw caches on every run. A bug in the build cannot destroy evidence.

| Table | Holds |
| --- | --- |
| `data_sources` | Source, licence, endpoint, version, fetch time |
| `source_records` | One row per source feature, raw JSON preserved |
| `alpine_objectives` | The mountain: identity, position, evidence, score, tier, state |
| `alpine_routes` | One row per ascent route, with the source's own grade |
| `alpine_route_variants` | Reserved for a source that documents a distinct variant |
| `qualification_assessments` | The score, criteria and evidence per objective |
| `mountain_ranges`, `mountain_relationships` | Range and parent links |
| `entity_sources` | Which source rows make up an objective, and how they matched |
| `external_links` | Wikidata and Wikipedia links |
| `route_geometries` | Route geometry where a source states it |
| `verification_events` | Every check, score and reason |
| `match_candidates` | Duplicate and review decisions |

The schema is plain SQL. Moving it to PostgreSQL/PostGIS later is a loader port,
not a redesign. Terrane has no server database and the build stays offline.

## Commands

```bash
npm run alpine:audit      # audit the existing summit data first
npm run alpine:wikidata   # global candidate base, resumable and cached
npm run alpine:openbeta   # cached areas and alpine routes, no network
npm run alpine:osm        # deferred, opt-in; --only or --region
npm run alpine:build      # canonical + score + verify + export + reports
npm run alpine:all        # audit, wikidata, openbeta, build (not osm)
npm run validate:alpine
```

A stopped `alpine:wikidata` resumes at the next uncached page. `--refresh`
re-fetches pages.

## Outputs

| Path | Committed | Contents |
| --- | --- | --- |
| `src/data/alpine/catalog.json` | yes | Index of shards, objective and route counts |
| `src/data/alpine/objectives/<key>.json` | yes | Published objectives, sharded by first slug character |
| `src/data/alpine/routes/<key>.json` | yes | Published routes, same shard key as their objective |
| `src/data/alpine/links.json` | yes | Wikidata and Wikipedia links |
| `src/data/alpine/meta.json` | yes | Counts, tiers, scores, countries, ranges, sources, gaps |
| `reports/alpine/baseline.md` | yes | Existing summit audit, written before the import |
| `reports/alpine/coverage.md` | yes | Country and range coverage, tier counts, route counts |
| `reports/alpine/qualification.md` | yes | Score distribution, gates and exclusion counts |
| `reports/alpine/verification.md` | yes | Verification states, rules and source independence |
| `reports/alpine/sources.md` | yes | Source registry, including sources not ingested |
| `reports/alpine/dedupe.json` | yes | Duplicate and review decisions |
| `reports/alpine/unconfirmed.json` | yes | Research candidates, capped at 5,000 rows |
| `reports/alpine/excluded.json` | yes | Excluded candidates with reasons, capped at 5,000 rows |
| `reports/alpine/routes-unattached.json` | yes | Routes with no objective; never published |
| `.cache/alpine/` | no | Raw pages, extracts and the working store |

## Known gaps

- Route-level evidence is North-America-heavy: OpenBeta is the only permitted
  route source with volume.
- The Himalaya has no route layer in this build because its only bulk source is
  licence-blocked. Himalayan peaks with a first ascent and glaciated terrain can
  still qualify from Wikidata.
- The OSM evidence stage is deferred, so environment evidence comes from
  Wikidata glacier points at 50m Natural Earth precision.
- Region is resolved after publication, for published rows only.
- Heights are metres. A value above Everest's height is treated as feet; a
  value below that bound keeps the number Wikidata states, even when Wikidata
  itself stored it in feet.
- The range list is bounded by design, so a summit in an unnamed sub-range gets
  no range points. K2 (68, no permitted route source covers the Karakoram) and
  Aconcagua (57, no first-ascent statement in Wikidata) are research candidates,
  not published rows.
- A mountain with no documented ascent, no route, no glacier within 5 km and no
  alpine-range match cannot qualify.
- Existence is not access. No row states permission, closure or conditions.
