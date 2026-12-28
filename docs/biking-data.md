# Mountain biking data

The biking catalogue is the second activity beside climbing. It follows the
caving pattern: reviewed region worksheets in, a built index plus one file per
region out, a gate in front of the build. Since the world crawl it is also a
queue: many regions, each one collected the same way, worked in batches.

## What a record is

One record is **one whole trail**. A trail split across map ways is joined into
one line before it is counted, so a record is never a segment or a sector. A
**riding area** and a **bike park** are separate records of their own kind; a
parent area never takes a trail's place and is never counted as a trail.

Fields on a trail: name, slug, region, country, parent riding area, access kind,
trail type, difficulty as the source gives it, length, ascent, descent, surface,
direction, status, access note, our own one-line summary, start point, source
name, URL, tier and licence, plus the full line in a separate geometry file.

`activities` holds the category. It accepts `mountain-biking`,
`gravel-cycling` and `road-cycling`. **Only mountain biking is collected now**:
the gate fails if a gravel or road record publishes.

## Files

| Path | What it is |
| --- | --- |
| `data/biking/crawl/queue.json` | The drained world queue: one riding region per entry, with its country, bbox and Geofabrik extract. Kept as it is. |
| `data/biking/crawl/queue-admin3.json` | The current queue the crawl runner points at: admin-3 France (320 arrondissements) and Germany (401 districts), from geoBoundaries gbOpen used only to set each bbox; no boundary geometry is stored or published. |
| `data/biking/crawl/ledger.json` | The crawl ledger: regions done with their counts, regions failed with the reason, and what is still queued. |
| `data/biking/crawl/access.json` | The access decision for each crawled region: `official` with the page, or `map-only` with the reason. |
| `data/biking/curation/<region>.json` | The reviewed part: which riding areas have an official page, the evidence for each status, the region page where one covers every trail, the overrides and the exclusions. |
| `data/biking/records/<region>.json` | The worksheet: one entry per whole trail, no line. Written by the collector via the crawl, then reviewed. |
| `data/biking/geometry/<region>.json` | One compact `[lon, lat]` line per trail id. Kept apart so a record diff stays readable. |
| `data/biking/sources.json` | Source registry: tier, licence, attribution, retrieval date and whether reuse is allowed. |
| `data/biking/trails/index.json` | Built: metadata, the source registry, overall counts and the list of region files with their counts. |
| `data/biking/trails/<region>.json` | Built: published trails, riding areas and withheld records for one region. |
| `data/biking/meta.json` | Built: counts of trails, areas, access, status, difficulty, length and region. |

The app reads the index, the region files it lists, `meta.json` and the geometry
shards. Nothing else.

## The crawl

The crawl is a queue of riding regions that covers the world. A run takes the
next batch, collects each region, and writes the result to the ledger after
every region. **A later run starts where the last one stopped**: a region in
`ledger.done` is skipped.

```bash
npm run biking:crawl -- --batch 15          # the next 15 regions
npm run biking:crawl -- --batch 15 --retry  # the next 15, failed ones included
npm run biking:crawl -- --list              # what the next batch would be
npm run biking:crawl -- --ids bend-oregon,sedona-arizona
```

The runner works 15 regions per batch. Each batch spends most of its source
work on official land-manager and government trail pages and uses map data to
fill gaps; map-only trails stay published below the official ones. The runner
makes sure the region's Geofabrik extract is in `.cache/biking/crawl`, then runs
the collector on it. Extracts are cache, never committed. A region that fails
is recorded with its error and the batch continues, so one bad bbox cannot stop
the others.

`ledger.json` says what is still queued, by name, so a person can read the
progress without opening the queue. `counts` sums the trails, the official
trails, the map-data-only trails, the withheld records and the areas. If a built
region file passes 8 MB, the build marks that region in the ledger as
`needsSplit`; stop adding trails to it and split it further.

Per region the collector keeps an OpenStreetMap way when it carries a
mountain-bike signal: `mtb:scale`, `mtb:scale:imba` or `mtb:type`; `mtb=yes`
or `mtb=designated`; or `bicycle=yes` or `bicycle=designated` on a path or a
track. `highway=path` with a difficulty tag reads as singletrack. Ways closed to
bicycles are dropped, unnamed ways are dropped, and the ways of one name are
joined into one line.

## Access: official, or map data only

Every trail says how its access was checked.

| Access kind | What it means | Status | Rank |
| --- | --- | --- | --- |
| `official` | A land-manager or operator page on the manager's own domain states that mountain biking is allowed or available for the area. The page is in `sources.json` and the trail cites it. | `open` or `seasonal`, as the page states | Above map data only |
| `map-only` | No such page. The name, line and tags come from OpenStreetMap only. | `unverified`, which the app shows as "Not confirmed" | Below every official trail |

The app shows the difference: the cycling list prints "Map data only" under such
a row, the trail page carries an access badge, and the list puts verified areas
first. `meta.access` counts both.

A page that names one trail only does not verify a region. Those regions stay
`map-only` until the per-trail pass, and `access.json` records why. The same
holds for a manager page that blocks a read: it is not counted as read.

### The per-trail wilderness and closure check

The deep check, one trail at a time, against the wilderness boundary and the
current closure notice, is still a later pass. Every trail that needs it stays
in the withheld worksheet with its reason, as the twenty La Sal trails do.

## The regions

Every region is chosen on the same test: OpenStreetMap maps its trails with a
mountain-bike tag, so there is a whole named line to publish. Access is then
either verified on a page or shown as map data only.

The four reviewed regions came first, one at a time:

| Region | Riding areas published | Trails | Why it was chosen |
| --- | --- | --- | --- |
| Moab, Utah | 10 | 117 | Nine BLM and state park systems with their own pages, plus three La Sal trails with a per-trail forest page. |
| Hurricane, Utah | 3 | 27 | BLM pages for Hurricane Cliffs, Gooseberry Mesa and Guacamole, all built for mountain biking. |
| Park City, Utah | 1 | 25 | The Deer Valley bike park page states the summer season, lift access and trail count. |
| Fruita, Colorado | 1 | 36 | The BLM 18 Road page states 33 miles of singletrack mountain bike trail at the Book Cliffs. |

The rest come from the crawl. `meta.json` holds the count for every region and
`ledger.json` holds the trail, official, map-data-only and withheld count for
every finished region, with the access reason.

### The first crawl batch

The first batch finished 30 regions and no region failed: 15 in the United
States, 3 in Tasmania, 3 in Scotland, 2 in Wales, 3 in New Zealand, 2 in
Switzerland and 2 in South Africa. With the four reviewed regions the
catalogue now holds **2,080 published trails in 34 regions**, 3,972.9 km of
line, 1,178 withheld records and 76 riding areas.

| Access | Trails | Status |
| --- | --- | --- |
| Official page | 932 | 638 open, 89 seasonal, 205 in the four reviewed regions |
| Map data only | 1,148 | `unverified`, shown as "Not confirmed" |

Ten crawled regions were verified against a page: Durango, Bentonville, Bend,
Afan Forest, Tweed Valley, Fort William, Lenzerheide, Verbier, Stellenbosch and
Derby. The other twenty stay map data only: ten had no page checked, four had a
page for one trail only, and four had a manager page that blocks this machine.
`access.json` names the reason for each.

### What was refused, and why

| Candidate | Refused because |
| --- | --- |
| Park City Mountain Resort | Its own biking and trail-map pages would not load, so no official trail list or status could be read. Its 68 mapped trails stay in the worksheet. |
| Lost Prospector, Park City | No official page for the system was found, and the city trail page does not name it. |
| Jordanelle Ridge | State park land outside the city trail page, with no manager page naming the trails. |
| Grafton Mesa, Hurricane | No official page covers the system, and a published guide describes its trails as unsanctioned. |
| Boy Scout Trails, Hurricane | No official page names the trails or states mountain biking as a use. |
| Kokopelli Loops, Fruita | The extract has no mountain-bike-tagged ways for the loops, so there was nothing to publish even though BLM has a page. |
| MTB Project, Trailforks | Licence: no crawlers, no substantial download, no bulk import. See below. |

## Sources and licences

| Source | Tier | Use | Licence | Reuse |
| --- | --- | --- | --- | --- |
| OpenStreetMap (Geofabrik extracts) | 2 | Trail name, line, difficulty, surface, direction | ODbL 1.0 | Yes, with attribution and share-alike |
| BLM, Utah State Parks, US Forest Service | 3 | Mountain biking permission and area status | US Government work | Yes |
| Municipal, national forest and national park pages | 3 | Region access evidence for crawled regions | Government work, attributed | Yes, facts only |
| Resort and trail-association pages | 3 | Region access evidence where the operator runs the riding | Operator page, facts only | Yes, facts only |
| MTB Project | 1 | Discovery reference only | Proprietary | **No** |
| Trailforks | 5 | Supplemental reference only | Proprietary | **No** |

**MTB Project is not imported.** Its Terms of Use grant personal,
non-commercial use only, and section 8(g) forbids crawlers, scrapers and any
substantial download or reproduction of the service. Facts read from a page by
a person are not a licence to republish a catalogue. Until onXmaps grants a
written licence, no MTB Project record, length, rating or description is stored.
Trailforks is in the same position and is not stored either.

## What publishes

A trail publishes only when it has a line of at least two points and 0.35 km, a
stated access kind with its evidence, a source whose licence allows reuse, and a
parent riding area that the collector made from the region, the OSM `network`
tag or the curation file. Everything else is withheld and counted. A withheld
trail keeps its worksheet entry and has no page.

The build refuses a trail whose length does not match its line, a start point
that is not the first point of the line, and a name that publishes twice at the
same point. The collector refuses a line that sits on the exact centre of its
bbox, which is what a hand-placed regional pin looks like.

The La Sal Mountains are published one trail at a time. A trail goes in only
when its own forest trail page states that mountain biking is allowed and gives
the current condition: Burro Pass, Hazard County and the Upper Porcupine
Singletrack. The other twenty La Sal trails stay in the worksheet with the
reason, because no page confirms them and the wilderness boundary is not
checked for them.

## Curation keys

| Key | What it does |
| --- | --- |
| `areas` | The riding areas that publish, each with its status, the evidence for that status, an access note and a source id. |
| `regionAccess` | One verified page for a whole crawled region, with its status, status basis and access note. |
| `parentOverrides` | Puts a trail in an area where OSM has no `network` tag but the manager names the trail. |
| `trailOverrides` | Per-trail source, status, status basis and access note, for a trail whose own page differs from its area. |
| `excludeTrails` | Holds back one named trail and records the reason in the worksheet. |
| `excludeAreas` | Holds back a whole OSM `network` value and records the reason. |
| `excludeNamePattern` | Drops names that say road or motor route. |

## Refresh

```bash
npm run biking:crawl -- --batch 15   # collect the next regions
npm run biking:build                 # build the trail index, region files and meta.json
npm run validate:biking              # the gate
```

One region by hand, from an extract already on disk:

```bash
npm run biking:fetch -- --pbf .cache/biking/crawl/north-america-us-utah.osm.pbf \
  --region-id moab-utah --region "Moab, Utah" --bbox 38.30,-110.05,38.85,-109.20
```

The fetch reads the extract offline and needs `pyosmium` (`pip install osmium`).
The build and the gate read committed files and make no network call. `npm run
check` runs the gate with the other data gates.
