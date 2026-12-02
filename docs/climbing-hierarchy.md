# Climbing hierarchy

This records the 30 November 2026 audit of the OpenBeta climbing catalogue and
the hierarchy/navigation changes built from it. It is a source-preserving pass:
no record was replaced, merged or re-parented, and no missing country, state or
region level was invented.

## What the source actually publishes

| Fact | Count |
|---|---:|
| Published spots | 52,627 |
| Areas (`kind: area`) | 10,026 |
| Crags (`kind: crag`) | 41,199 |
| Boulder areas (`kind: boulder_area`) | 1,402 |
| Records with a parent | 51,583 |
| Records with no parent (roots) | 1,044 |
| Missing parent records | 0 |
| Parent cycles | 0 |
| Countries | 38 |

The roots are 739 areas, 299 crags and 6 boulder areas. 696 roots have children;
348 have none. A root crag or boulder area is kept as a root because that is what
OpenBeta publishes — it is not attached to an invented area.

Depth from the published root (not from an administrative level):

| Depth | Records |
|---:|---:|
| 0 | 1,044 |
| 1 | 5,740 |
| 2 | 13,885 |
| 3 | 15,199 |
| 4 | 10,328 |
| 5 | 4,626 |
| 6 | 1,537 |
| 7 | 246 |
| 8 | 22 |

Descendant totals for roots:

| Descendants | Roots |
|---:|---:|
| 0 | 348 |
| 1–4 | 227 |
| 5–19 | 192 |
| 20–99 | 161 |
| 100+ | 116 |

Coverage is uneven: the USA holds 47,309 records and 903 roots; the other 37
countries hold the remaining 5,318 records. 141 roots have no region label at
all. The catalogue is not a complete world inventory.

There are 21 groups of roots sharing an exact coordinate (103 records) and 27
cells at 0.01° holding more than one root (115 records). These are separate
published records, not duplicates to delete. The map holds the less significant
record until a close zoom so broad views do not draw identical markers; both
keep their pages and search entries.

## Coordinate and label reliability

The 30 November 2026 snapshot publishes 52,627 records. 52,226 carry a usable
point. 398 carry a whole-degree coordinate such as `54, -2` — a regional source
default, not a surveyed crag — and 3 carry `0, 0`. Those 401 records stay in the
catalogue and keep their pages, but the app does not place them on the globe,
use them for distance or offer an OpenStreetMap link. The derived classes are
`mapped`, `coarse` and `missing`; they are inferred from the coordinate itself
and are not a field check.

Country labels are normalized for display (`USA` → United States, `Lao People's
Democratic Republic` → Laos, `Czech Republic` → Czechia); the source value stays
in the snapshot. 141 records (all roots) carry no region and 5,162 carry no
style. Both remain unknown rather than guessed, and a repeated place name is
not evidence of a duplicate record.

## Mapping to the proposed hierarchy

| Proposed level | What Terrane uses | Limits |
|---|---|---|
| Country | The source `country` string | No country page or polygon; OpenBeta publishes the string only |
| State / province | A root's `region`, or the first `›` segment of a descendant's region path | Labels are not normalized; 141 roots have none; the field is not a boundary |
| Region | A root area with published children | A source hierarchy label, not a geographic boundary |
| Climbing area | OpenBeta `area` records | An `area` can be broad or a single sector |
| Crag | OpenBeta `crag` records | 299 are roots because no parent is published |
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
- `/places` starts at the 1,044 top-level records. The result line states how
  many records are shown of the filtered set; the Browse select opens all
  52,627 records. Search always checks every record, including leaf sub-areas,
  so starting at the top does not hide them.
- Rows show the country and region (or direct parent), the recorded styles, the
  descendant count and the distance when a location is known.
- Discipline totals remain OpenBeta's aggregate. The page says when a total
  includes descendant climbs; it is not a route count for the exact wall.

## Map rendering tiers

The globe uses five clustered sources so counts and visibility stay honest at
each zoom:

| Tier | Records | First zoom |
|---|---:|---:|
| Major roots (20+ descendants) | 277 | 0 |
| Regional roots (5–19) | 192 | 4 |
| Local roots (<5) | 575 | 6 |
| Sub-area hubs (children) | 8,655 | 8 |
| Leaf records | 42,928 | 10 |

All 52,627 records are still in the catalogue and in search. The tiers only
change when the globe draws them. The source preserves latitude/longitude; no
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
- 299 roots are crags and six are boulder areas; they are not re-parented.
- The globe reaches leaf crags at zoom 10. A very dense local area can still
  cluster; the catalogue and page hierarchy remain the authoritative browse.
- No significance score is invented. Root tiering uses descendant count only.
- No OpenBeta record is deleted when it lacks a parent, region or discipline.
