# Mountain biking data

The biking catalogue is the second activity beside climbing. It follows the
caving pattern: reviewed region worksheets in, one built file out, a gate in
front of the build.

## What a record is

One record is **one whole trail**. A trail split across map ways is joined into
one line before it is counted, so a record is never a segment or a sector. A
**riding area** and a **bike park** are separate records of their own kind; a
parent area never takes a trail's place and is never counted as a trail.

Fields on a trail: name, slug, region, country, parent riding area, trail type,
difficulty as the source gives it, length, ascent, descent, surface, direction,
status, access note, our own one-line summary, start point, source name, URL,
tier and licence, plus the full line in a separate geometry file.

`activities` holds the category. It accepts `mountain-biking`,
`gravel-cycling` and `road-cycling`. **Only mountain biking is collected now**:
the gate fails if a gravel or road record publishes.

## Files

| Path | What it is |
| --- | --- |
| `data/biking/curation/<region>.json` | The reviewed part: which riding areas have an official page, the evidence for each status, the small overrides where a manager names a trail, and the exclusions. |
| `data/biking/records/<region>.json` | The worksheet: one entry per whole trail, no line. Written by the collector, then reviewed. |
| `data/biking/geometry/<region>.json` | One compact `[lon, lat]` line per trail id. Kept apart so a record diff stays readable. |
| `data/biking/sources.json` | Source registry: tier, licence, attribution, retrieval date and whether reuse is allowed. |
| `data/biking/trails.json` | Built: published trails, riding areas, withheld records and the source registry. |
| `data/biking/meta.json` | Built: counts of trails, areas, status, difficulty, length and region. |

The app reads `trails.json`, `meta.json` and the geometry shards. Nothing else.

## The regions

Every region is chosen on the same three tests: dense OpenStreetMap mapping
with difficulty tags, an official land-manager page that states mountain biking
is a use of the area, and trails that are whole named routes rather than loose
segments. The map remains a point and line catalogue, not a route guide.

| Region | Riding areas published | Trails | Why it was chosen |
| --- | --- | --- | --- |
| Moab, Utah | 10 | 117 | Nine BLM and state park systems with their own pages, plus three La Sal trails with a per-trail forest page. |
| Hurricane, Utah | 3 | 27 | BLM pages for Hurricane Cliffs, Gooseberry Mesa and Guacamole, all built for mountain biking. |
| Park City, Utah | 1 | 25 | The Deer Valley bike park page states the summer season, lift access and trail count. |
| Fruita, Colorado | 1 | 36 | The BLM 18 Road page states 33 miles of singletrack mountain bike trail at the Book Cliffs. |

Moab is also where MTB Project is strongest, which forced the licensing
decision below.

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
| OpenStreetMap (Geofabrik Utah extract) | 2 | Trail name, line, difficulty, surface, direction | ODbL 1.0 | Yes, with attribution and share-alike |
| BLM Moab Field Office pages | 3 | Mountain biking permission and area status | US Government work | Yes |
| Utah State Parks, Dead Horse Point | 3 | Mountain biking permission and trail rules | US Government work | Yes |
| US Forest Service, Manti-La Sal | 3 | La Sal trail pages, one per trail | US Government work | Yes |
| BLM Utah and Colorado field offices | 3 | Hurricane Cliffs, Gooseberry Mesa, Guacamole, 18 Road, Fruita | US Government work | Yes |
| Deer Valley Resort | 3 | Bike park season, lift access and trail count | Operator page, facts only | Yes, with attribution |
| MTB Project | 1 | Discovery reference only | Proprietary | **No** |
| Trailforks | 5 | Supplemental reference only | Proprietary | **No** |

**MTB Project is not imported.** Its Terms of Use grant personal,
non-commercial use only, and section 8(g) forbids crawlers, scrapers and any
substantial download or reproduction of the service. Facts read from a page by
a person are not a licence to republish a catalogue. Until onXmaps grants a
written licence, no MTB Project record, length, rating or description is stored.
Trailforks is in the same position and is not stored either.

## What publishes

A trail publishes only when it has a line of at least two points and 0.35 km,
and a stated
status with the official page that supports it, a source whose licence allows
reuse, and a parent riding area that is in the curation file. Everything else is
withheld and counted. A withheld trail keeps its worksheet entry and has no page.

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
| `parentOverrides` | Puts a trail in an area where OSM has no `network` tag but the manager names the trail. |
| `trailOverrides` | Per-trail source, status, status basis and access note, for a trail whose own page differs from its area. |
| `excludeTrails` | Holds back one named trail and records the reason in the worksheet. |
| `excludeAreas` | Holds back a whole OSM `network` value and records the reason. |
| `excludeNamePattern` | Drops names that say road or motor route. |

## Refresh

```bash
npm run biking:fetch -- --pbf .cache/biking/utah.osm.pbf \
  --region-id moab-utah --region "Moab, Utah" \
  --bbox 38.30,-110.05,38.85,-109.20
# Utah extract: park-city-utah 40.58,-111.60,40.72,-111.42
#                hurricane-utah  37.05,-113.40,37.35,-113.05
# Colorado extract: fruita-colorado 39.15,-108.90,39.45,-108.55
npm run biking:build
npm run validate:biking
```

The fetch reads the extract offline and needs `pyosmium` (`pip install osmium`).
The build and the gate read committed files and make no network call. `npm run check` runs the gate with the other data
gates.
