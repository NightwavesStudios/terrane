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

## The pilot: Moab, Utah

Chosen because it is a single, well-documented US riding region: nine riding
areas with an official land-manager page, dense OpenStreetMap mapping with
difficulty tags, and trails that are whole, named routes rather than loose
segments. The map remains a point and line catalogue, not a route guide.

Moab is also where MTB Project is strongest, which forced the licensing
decision below.

## Sources and licences

| Source | Tier | Use | Licence | Reuse |
| --- | --- | --- | --- | --- |
| OpenStreetMap (Geofabrik Utah extract) | 2 | Trail name, line, difficulty, surface, direction | ODbL 1.0 | Yes, with attribution and share-alike |
| BLM Moab Field Office pages | 3 | Mountain biking permission and area status | US Government work | Yes |
| Utah State Parks, Dead Horse Point | 3 | Mountain biking permission and trail rules | US Government work | Yes |
| US Forest Service, Manti-La Sal | 3 | Assessed for the La Sal Mountains | US Government work | Yes |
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

The La Sal Mountains group is held back on purpose: the forest page confirms
mountain biking as a use but does not confirm each trail, and a per-trail
wilderness and closure check is still needed.

## Refresh

```bash
npm run biking:fetch -- --pbf .cache/biking/utah.osm.pbf \
  --region-id moab-utah --region "Moab, Utah" \
  --bbox 38.30,-110.05,38.85,-109.20
npm run biking:build
npm run validate:biking
```

The fetch reads the extract offline and needs `pyosmium` (`pip install osmium`).
The build and the gate read committed files and make no network call. `npm run check` runs the gate with the other data
gates.
