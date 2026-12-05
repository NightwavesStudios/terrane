# POI verification gate

Every place the app can find must be a real, specific place where the advertised
activity can actually be done. A raw map feature is not enough. This page defines
the evidence each category must carry, the deterministic script that applies it,
and the quarantine rule that keeps an unevidenced record out of search, category
listings and direct routes.

The gate does not fetch anything. It reads the source snapshots and the audited
shards that the weekly and daily syncs already produce. That makes a run
reproducible and lets the workflow compare it with the previous run.

```sh
npm run verify:pois
```

The command rewrites the published activity bundles, then writes:

- `data/poi-verification.json` — a compact per-record verdict (`published` or
  `quarantined`) with the reason code, for every record in the catalogue. It is
  about 13 MB, so it is generated locally and git-ignored; the weekly workflow
  uploads it as the `poi-verification` artifact;
- `data/poi-verification-report.json` — totals, the reason breakdown, six
  published spot checks, three quarantined examples and any regression against
  the previous run.

`--fail-on-regression` makes the command exit non-zero when the published count
falls or the quarantine count rises. The weekly verification workflow uses it so
drift opens a failure rather than silently shrinking the catalogue.

## Publishing rule

A record is published only when all four questions have a positive answer:

1. **Is the name a specific place?** `Dive Site`, `Surf spot`, `Island`,
   `Horse Trail #1` and `Canoe Trail #4` are feature classes or tag values, not
   identities. They are quarantined even when the underlying map element exists.
2. **Is the feature the right kind for the activity?** A generic lake is not a
   paddling destination; a settlement, campsite, parking area or rental desk is
   not an activity.
3. **Is there activity evidence?** At least one of: a Wikipedia, official or
   specialist source that describes the place and the activity; an
   OpenStreetMap tag that directly encodes the activity; or, for via ferrata, a
   mapped via ferrata structure.
4. **Is the location usable?** Coordinates must be finite, in range and not
   `0,0`. A missing summit coordinate stays explicitly unknown rather than being
   invented; it is not treated as a mapped location.

Anything that fails is **quarantined**, not deleted. It remains in the raw
snapshot and, for climbing and caves, in the audit shard with code `0` so the
decision can be reproduced. The client loaders filter code `0`; activity
bundles, the cross-category search index and the slug index are generated only
from accepted records.

## Per-category evidence

### Climbing

- Verified: an exact English Wikipedia article, a Wikidata point within 2 km, a
  non-settlement item and a climbing-area or climbable-landform category.
- Recorded: OpenBeta aggregates at least one climb under the area or a
  descendant.
- Activity container: no climb total on the row, but a published recorded or
  verified child.
- Source-only: a numeric Mountain Project directory id with no recorded climb.
  This is directory evidence, not a route count and not a verification claim.
- Quarantined: known closure, private land or explicit no-access; facility,
  lodging, rental, parking or tour product; synthetic OpenBeta UUID leaves with
  no recorded climb and no active child; unusable rows. A synthetic UUID that
  is an active hierarchy container stays published as a container, not as a
  verified crag.

### Hiking and trails

Specific named trails, long-distance routes and wilderness destinations are
published when a Wikipedia, official or specialist source describes the route
and the walking/hiking or backpacking use. A generated record needs an
OpenStreetMap hiking route tag. A generic `trail`, a beach, a lake, a park
boundary, a campsite or a trailhead parking area is not a trail record.
Trails remain a curated selective layer; there is no bulk Hiking Project or
Trailforks copy.

### Via ferrata

A named protected route with a mapped via ferrata structure, or a Wikipedia,
official or specialist source. The structure itself is evidence of the
activity; a generic cliff or rock is not. The page always keeps the access and
equipment caveat.

### Kayak and paddle

A named paddle destination or mapped canoe/kayak route with a source that
describes paddling. A generic river, lake, reservoir, bay or beach is
quarantined. Whitewater and tubing are separate activity memberships; a named
rapid or managed tubing stretch needs its own source evidence.

### Diving

A named dive site, wreck or reef, or a source that identifies the site for
diving. A bare OpenStreetMap `dive_site` node named `Dive Site` is quarantined:
the tag proves a mapped feature, not a checkable destination identity. Scuba
records never link OpenStreetMap as an outbound destination.

### Surf

A named surf break, reef or reserve. A generic `Surf spot` node is quarantined;
a named break with a relevant source is published. The record is a destination,
not a forecast or a conditions claim.

### Horse riding

A named bridleway, riding route or destination with source evidence of horse
use. `Horse Trail`, `Horse Trail #1` and similar tag tokens are quarantined; an
official or mapped named riding route is published.

### Caves

- Specific, non-generic cave name.
- Stable OpenStreetMap element id or Wikidata/Wikipedia identity.
- Positive public-access evidence: Wikidata's show-cave class or explicit
  visitor text in the source.
- Quarantined: unnamed and generic cave terms, mines/quarries/tunnels, duplicates,
  sensitive or closed records, uncertain groupings and any system with no
  public-access evidence.

Grouped entrances remain one record. Access evidence is not a current
opening-hours check or permission to enter; the cave page says so.

### Peaks and ranges

A summit is published when it has a specific name, a named publisher-list or
Wikidata source, and either a usable coordinate or an explicitly missing one.
The global index is a sourced summit index, not a survey. Fourteen records with
no coordinate remain published and explicitly unplaced; they are not given an
invented point.

A range is a label shared by at least two sourced, mapped summits. It is a
derived browse grouping, not an independent POI and not a surveyed boundary.

## Evidence and outbound links

OpenStreetMap is audit evidence. It is never rendered as the outbound
destination for a place, and no OSM element link is offered as a planning link.
Curated activity records use Wikipedia, official, specialist or guide links.
Caves link the Cave World Map source and Wikidata/official pages. Climbing
records may link Mountain Project for direct numeric ids and Wikipedia for
verified records. No Mountain Project, Hiking Project or Trailforks bulk data is
copied.

## Current snapshot

Run on 5 December 2026. These are generated values, not hand-maintained counts;
read `data/poi-verification-report.json` for the latest run.

| Category | Seen | Published | Quarantined |
|---|---:|---:|---:|
| Climbing | 52,627 | 51,580 | 1,047 |
| Activities | 18,986 | 18,976 | 10 |
| Caves | 71,278 systems | 502 systems | 70,776 systems |
| Peaks | 6,328 | 6,328 | 0 |
| Ranges (derived) | 682 | 682 | 0 |
| **All records** | **149,901** | **78,068** | **71,833** |

The largest quarantine reasons are cave records with no public-access evidence
(41,398), cave names or features that fail identity (22,038), caves needing
review (7,317), climbing synthetic source leaves with no activity evidence
(884), and known climbing closures (68). The 10 quarantined activity records are
generic names such as `Dive Site`, `Island`, `Surf spot` and `Horse Trail #1`;
all 10 are absent from the activity search index, category bundles and slug
index.

Climbing has 628 independently verified records, 47,366 with a recorded climb
and 4,032 source-only records. Caves publish 502 systems / 554 entrances across
57 countries. The activity layer has 18,976 published places across 12
activities and 126 countries: 1,132 curated and 17,844 generated records.

## Weekly workflow

`.github/workflows/verify-pois.yml` runs after the Sunday activity sync. It
re-runs the climbing audit, runs `npm run verify:pois -- --fail-on-regression`,
runs the test suite, writes the counts to the job summary and commits the
regenerated report, bundles and metadata. A published-count drop or a
quarantine-count rise fails the job and the existing failure issue workflow
reports it.

## Limits

This is deterministic source triage, not a field visit, legal-access check,
route guide, booking check or safety rating. A source can be stale; a mapped
feature can be mis-tagged; a closure can be missing. The gate removes records
whose evidence cannot support publication, and states the evidence and limits on
the page. Unknown remains unknown.
