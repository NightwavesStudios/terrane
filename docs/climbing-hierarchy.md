# Climbing hierarchy

This records the 30 November 2026 hierarchy audit and the 5 December admission
pass over the OpenBeta climbing catalogue. It is source-preserving: no record
was deleted or merged, and no missing country, state or region level was
invented. Five empty facility containers were blocked and their published
source-only children were reparented to the nearest published ancestor.

## What the catalogue now publishes

| Fact | Count |
|---|---:|
| Source records checked | 52,627 |
| Published spots | 52,464 |
| Blocked by admission | 163 |
| Areas (`kind: area`) | 10,004 |
| Crags (`kind: crag`) | 41,081 |
| Boulder areas (`kind: boulder_area`) | 1,400 |
| Records with a parent | 51,448 |
| Records with no parent (roots) | 1,018 |
| Missing parent records | 0 |
| Parent cycles | 0 |
| Countries | 38 |
| Independently verified (English Wikipedia/Wikidata) | 628 |
| With a recorded climb under the area or a descendant | 47,366 |
| Activity containers (no recorded climb of their own) | 182 |
| Source-only (no recorded climb, no verification) | 4,916 |
| Activity-unresolved, reported and left source-only | 4,916 |

The roots are 736 areas, 295 crags and 6 boulder areas. 692 roots have children;
345 have none. A root crag or boulder area is kept as a root because that is what
OpenBeta publishes — it is not attached to an invented area.

The hierarchy keeps the same levels after admission. The evidence pass adds a
row label rather than a new level: **Verified** (628), **Recorded climbs**
(47,366, including verified rows), **Activity containers** (182, of which 162
are verified) or **Source only** (4,916). A source-only record is still a real
hierarchy node with a page and search entry; the label says OpenBeta records no
climb total and no active sub-area, not that the place is fake. Verification
means the name, article and mapped point agree and the article is categorised as
a climbing area or climbable landform. It is not an access or route check. See
[climbing-verification.md](climbing-verification.md).

Depth from the published root (not from an administrative level):

| Depth | Records |
|---:|---:|
| 0 | 1,018 |
| 1 | 5,725 |
| 2 | 13,837 |
| 3 | 15,140 |
| 4 | 10,318 |
| 5 | 4,623 |
| 6 | 1,537 |
| 7 | 246 |
| 8 | 22 |

Descendant totals for roots:

| Descendants | Roots |
|---:|---:|
| 0 | 345 |
| 1–4 | 225 |
| 5–19 | 190 |
| 20–99 | 161 |
| 100+ | 116 |

Coverage is uneven: the USA holds 47,205 published records and 896 roots; the
other 37 countries hold the remaining 5,280 records. 141 roots have no region
label at all. The catalogue is not a complete world inventory.

There are 21 groups of roots sharing an exact coordinate (103 records) and 27
cells at 0.01° holding more than one root (115 records). These are separate
published records, not duplicates to delete. The map holds the less significant
record until a close zoom so broad views do not draw identical markers; both
keep their pages and search entries.

## Coordinate and label reliability

The 5 December 2026 published set has 52,464 records. 52,064 carry a usable
point. 397 carry a whole-degree coordinate such as `54, -2` — a regional source
default, not a surveyed crag — and 3 carry `0, 0`. Those 400 records stay in the
published catalogue and keep their pages, but the app does not place them on the
globe, use them for distance or offer an OpenStreetMap link. The derived classes
are `mapped`, `coarse` and `missing`; they are inferred from the coordinate
itself and are not a field check.

Country labels are normalized for display (`USA` → United States, `Lao People's
Democratic Republic` → Laos, `Czech Republic` → Czechia); the source value stays
in the snapshot. 141 records (all roots) carry no region and 5,101 carry no
style. Both remain unknown rather than guessed, and a repeated place name is
not evidence of a duplicate record.

## Mapping to the proposed hierarchy

| Proposed level | What Terrane uses | Limits |
|---|---|---|
| Country | The source `country` string | No country page or polygon; OpenBeta publishes the string only |
| State / province | A root's `region`, or the first `›` segment of a descendant's region path | Labels are not normalized; 141 roots have none; the field is not a boundary |
| Region | A root area with published children | A source hierarchy label, not a geographic boundary |
| Climbing area | OpenBeta `area` records | An `area` can be broad or a single sector |
| Crag | OpenBeta `crag` records | 295 are roots because no parent is published |
| Sub-area | Any published descendant, including nested areas and boulder areas | Depth varies from 1 to 8 |

The UI role labels (`Regional climbing area`, `Climbing area`, `Crag`, `Crag
group`, `Bouldering area`, `Climbing destination`) are derived from source kind,
root status and child count. They are navigation aids, not an official OpenBeta
classification.

## Navigation changes

- A spot page loads its declared parent chain only. Breadcrumbs run country →
  published ancestors → current spot. A missing ancestor stops the chain.
- Parent pages group direct children by source kind, show the count and link to
  each page. They state that the list is direct source records, not every wall or
  sector.
- `/places` starts at the 1,018 top-level records. The result line states how
  many records are shown of the filtered set; the Browse select opens all
  52,464 published records. Search always checks every published record,
  including leaf sub-areas, so starting at the top does not hide them.
- Rows show the country and region (or direct parent), the recorded styles, the
  descendant count and the distance when a location is known.
- Discipline totals remain OpenBeta's aggregate. The page says when a total
  includes descendant climbs; it is not a route count for the exact wall.

## Map rendering tiers

The globe uses five clustered sources so counts and visibility stay honest at
each zoom:

| Tier | Records | First zoom |
|---|---:|---:|
| Major roots (20+ descendants) | 274 | 0 |
| Regional roots (5–19) | 177 | 4 |
| Local roots (<5) | 482 | 6 |
| Sub-area hubs (children) | 8,523 | 8 |
| Leaf records | 42,629 | 10 |

All 52,464 published records are still in the catalogue and in search. The tiers
only change when the globe draws them; the 400 coarse or missing points keep
their pages but are not placed. The source preserves latitude/longitude; no
point is moved to reduce overlap. A root that shares an exact coordinate with a
more significant root starts in the leaf tier.

## Validation

The hierarchy is checked by the catalogue tests: every declared parent exists,
every parent lists the child shard, every key and slug is unique, coordinates are
valid, and no cycle is followed. Focused tests cover descendant counts, role
labels, breadcrumb splitting and map tiers. The full suite and production build
must pass before the change is pushed.

## Remaining limits

- OpenBeta publishes a graph, not administrative geography. There is no
  canonical country, state or region record to link to.
- The source `kind` is a schema code, not a promise that an `area` is a
  destination or that a `crag` is a single wall.
- 295 roots are crags and six are boulder areas; they are not re-parented.
- The globe reaches leaf crags at zoom 10. A very dense local area can still
  cluster; the catalogue and page hierarchy remain the authoritative browse.
- No significance score is invented. Root tiering uses descendant count only.
- No OpenBeta record is deleted when it lacks a parent, region or discipline.
  Admission-blocked rows keep code 0 in the shards and have no public page.
