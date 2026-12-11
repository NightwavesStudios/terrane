# Terrane POI Guidelines

**Status:** definitive admission rules for the catalogue. They apply to every
climbing layer and to every future climbing import. A record that fails a hard
rule is quarantined, not padded into the published count.

**Last enforcement run:** 10 December 2026, against the published climbing, via
ferrata and alpine payloads.

## 1. What a POI is

A POI is the **base unit of discovery**: a specific real-world place where a
person can climb. A POI is not an experience, a route plan, a guided trip, a
tour product, a booking, a rental desk, a shop or a hotel.

The test is deliberately stricter than "there is an OSM element here":

> **Could a person travel to this named place and climb there, with public
> access supported by a source, without the record being a business, facility,
> route plan or duplicate of another record?**

For a destination page, if the answer is not clearly yes, do not publish it.
Source-only climbing directory rows are the labelled exception described below.

## 2. The admission test

Every destination-tier record must pass all six parts. Source-only climbing
directory rows pass identity, naming and source rules but do not claim
recorded-climb evidence; the page states that gap.

1. **Specific place.** A named crag, boulder area, via ferrata route or alpine
   objective. Not a country, province, broad range, settlement, postcode or
   "near X".
2. **Named.** A real name that a person could search for. "Unknown", "N/A", a
   bare number with no identity, or a placeholder is not a name. A short source
   designation is allowed when it is the established name of a crag or sector.
3. **The activity is actually possible there.** The source must connect the
   place to climbing: a documented crag or boulder area, a protected line with
   fixed cables, or a documented first ascent. A generic "outdoor" or "park"
   record is not enough.
4. **Public and legal access is supported.** The source must support access by
   the public. A permit, quota, fee or seasonal opening is acceptable when it is
   a public process. Private land, `access=no/private`, a known closure or a
   "keep out" record is not.
5. **Not a facility, product or generic label.** No lodge, hotel, campground,
   hostel, restaurant, shop, rental, school, guide service, tour, charter,
   parking area, trailhead, visitor centre, rescue station or activity business.
   A named crag such as "Campground Boulder" is reviewed because the crag may be
   the destination.
6. **One identity, one record.** A usable coordinate (or an explicit unplaced
   state for the records the source cannot place), a country and a region (or an
   explicitly unknown region for a valid source record), at least one public
   source and a checked date. Duplicate and alias rules in section 5 apply.

A record may be source-only. Source-only is still an admission tier, not a
promise that the place is open today. The page must say which evidence tier it
has and must not present a map tag as a field check.

## 3. Hard rejections

These are never published as destination records. A climbing area without a
usable source point may remain as an explicitly unplaced record; it is not
rendered as a map POI.

| Rejection | Why | Examples |
| --- | --- | --- |
| Facility or business | The reader cannot climb there as a destination; it is a service or building | a climbing gym, a guide service, a rental desk |
| Lodging or tour product | A place to sleep, eat or buy a guided trip is not the climbing destination | lodge, campground, hotel, guesthouse, charter, "tours" |
| Private, closed, no-access or restricted | A map presence is not permission; a closure is disqualifying | `access=no`, `access=private`, "no public access", "keep out", a known climbing closure |
| Generic or placeholder | There is no discoverable place to send a reader to | `Unknown`, `N/A`, `TBD`, a blank name, a name that is only an ID |
| Facility-like access point | A trailhead or parking area is a way in, not the destination | "Parking", "Trailhead", "Access Point" |
| Duplicate identity | It fragments search and double-counts one place | the same normalized crag name at the same point under two parents |
| Unsourced access claim | A line on a map is not a right of way | a route across private land with no public-access evidence |
| Bad coordinate | A 0,0 point or a country centroid is not a destination location; a whole-degree source default is never used for distance or map placement | a source coordinate at 0,0; records labelled unplaced are not mapped |

A hard rejection is **quarantined** with a reason in the audit report. It is not
silently deleted, and it does not stay in a public bundle "for coverage". The
only retained exceptions are the unplaced records noted above; they are not
presented as destination records.

### Legality is evidence, not inference

- **Climbing:** known closures, private land and no-access rules are blocked by
  the climbing admission audit; a Mountain Project or OpenBeta record is not
  proof that the land is open. A repeated identity — the same normalized name at
  the same point under a different parent or kind — is suppressed, with the
  strongest row kept and the suppressed row's children reparented.
- **Future layers:** legal access is checked before a source is adopted, not
  after the bulk import.

This is not legal advice and cannot replace a current land-manager check.

## 4. Naming rules

A published name must be the place, not the thing beside it.

**Reject or review**

- `Unknown`, `Unnamed`, `N/A`, `TBD`, `Test`, `Placeholder`, `Closed`,
  `Construction`.
- A facility/activity business: `Dive Centre`, `Bike Rental`, `Reitstall`,
  `Lodge`, `Campground`, `Visitor Centre`, `Rescue Station`.
- A direction, access point or facility used as the whole name: `Parking`,
  `Trailhead`, `Access Point`.
- A pure route/product code with no place identity, or a bare coordinate.
- A settlement, region or country used as if it were a destination.

**Allow**

- A named bouldering area, a named via ferrata or a numbered sector.
- A crag named after a nearby feature, such as `Campground Boulder`: the crag,
  not the campground, is the destination. This is a review name, not an
  automatic facility rejection.
- A ridge, wall or sector named after its destination, when the source publishes
  it as one climbing place.

## 5. Duplicate, alias and nearby rules

### 5.1 Hard duplicate (merge or quarantine)

A record is a duplicate when any of these is true:

1. The same slug, source element or stable source id already exists.
2. The same normalized full name **and shared discipline** occur within **2 km**
   in the same country.
3. One record has a bare name and the other has the same base name plus a
   **location qualifier** in parentheses, shares a discipline, is in the same
   country and is within **2 km**.
4. Name, coordinate and discipline are effectively identical, regardless of the
   surrounding record.

The surviving record is the one with the stronger identity: a curated record,
then a verified record, then the record with the richer discipline/source
evidence. Merge compatible disciplines into the survivor. Do not keep two pages
for one place.

### 5.2 Review, not duplicate: variants and neighbours

These are **not** automatic duplicates:

- Two records with different names and the same discipline within **100 m**.
  Distinct sectors, walls and boulders routinely sit this close.
- Two records whose names differ only by a **variant qualifier**:
  `(East)`/`(West)`, `(Tour 1)`/`(Tour 2)`, `(Boot)`, `(zkratka)`,
  `(variant)`, `(connector)`, `(Einstieg)` or `(wenslijn)`. Review the source
  identity; do not collapse them by string matching.
- Two records with the same name more than 2 km apart, or in different
  countries. They may be genuinely different places.
- A parent area and a named child crag, sector or section. Keep the hierarchy;
  do not count the child as a separate top-level destination if the parent is
  the useful browse unit.

### 5.3 Grouping in the product

Nearby records are a **display** problem before they are a deletion problem. If
several records belong to one named system, show one parent and its children. If
they are genuinely distinct destinations, keep separate POIs and let
proximity/region browse group them. Never merge distinct features just to make a
map cluster look tidy.

## 6. Evidence tiers and labels

| Tier | Meaning | Page treatment |
| --- | --- | --- |
| `verified` | Independent climbing identity evidence: exact English Wikipedia title, Wikidata item within 2 km, not a settlement, and a climbing-area or climbable-landform category. This term is reserved for climbing. | Show the verification source and checked date; call it identity verification, not a field check |
| `recorded` | Climbing has a recorded climb under the area or a descendant | Say "recorded climbs", not "verified access" |
| `source-only` | A named climbing directory row with a numeric Mountain Project id and no recorded climb | Say "source checked"; do not imply a field visit or verified activity |
| `quarantined` | Failed a hard rule | No public page or search entry; keep the audit reason |

No tier means "legal right of way", "open today", "safe", "bookable" or
"conditions checked". A photo is evidence of appearance, not access.

## 7. Required record fields

| Field | Requirement |
| --- | --- |
| `name` | Specific, searchable place name |
| `slug` | Stable, unique, lower-case words |
| `disciplines` | One or more recorded climbing styles; the first is primary |
| `country` | Named country (or a sourced cross-border value) |
| `region` | Named source region; unknown is allowed only with a reason |
| `lat`, `lon` | Usable, non-zero, in-range point; a whole-degree or missing point is not used for distance |
| `sources` | At least one public source with label, https URL and licence |
| `checkedAt` | ISO date of the source check |
| `summary` | A short, specific orientation to the place, not a provenance note |
| `access` | A factual access caveat; not a promise and not proof of permission |

A page/record without these fields is incomplete. Missing name, country or
source is a hard violation. A destination needs a usable coordinate; records the
source cannot place are explicitly unplaced and are not used for distance or map
placement.

## 8. Current enforcement

Run:

```bash
npm run validate:climbing
npm run validate:ferrata
npm run validate:alpine
npm test
```

Exit code is non-zero when a hard violation remains. Review items do not fail the
command, but they are the curation queue. The validators read the published
shards and never edit data.

**Baseline: source snapshots checked 10 December 2026**

- 49,652 published climbing rows, including 40,273 sections. A further 222
  rows are blocked by the audit. 9,182 map points, all drawn. 2,018 via ferrata
  routes and 463 alpine objectives.
- 38 climbing duplicate identities suppressed by the audit (same normalized
  name at the same point across hierarchies); none is published twice and the
  suppressed rows remain in the shards with code 0.
- **0 hard violations.** Climbing placeholder rows literally named `Unknown`
  stay in the audit reason, not in a public bundle.

These findings are **not** permission to keep those records. They are the
current cleanup list. Fix the canonical record or quarantine it; do not edit a
bundle by hand.

## 9. Adding a new climbing layer or source

1. **Choose the layer and its legal shape.** Decide whether it is a crag
   catalogue, a protected-line catalogue or an objective catalogue. Identify the
   public-access evidence and the land-manager model.
2. **Find one authoritative source.** Prefer an official agency, a named
   publisher, a maintained climbing database or a reference article. A generic
   OSM tag alone is not enough for a published destination.
3. **Build a 100-record sample.** Run the name, facility, closure, coordinate
   and duplicate rules against it. Manually inspect every hard failure and a
   random 20% of the rest.
4. **Add the layer definition.** Give it an id, label, summary and specialist
   link rules. Add it to the importer and the build script.
5. **Run the full gate.** The matching build, audit, validator, tests and build.
   Do not publish a new layer until the sample is clean.
6. **Write the page from the page guide.** A POI page is not a source dump:
   image, activity/location facts, a human-written area description, then
   actions and sources.
7. **Keep collection and publication separate.** Weekly jobs may discover
   candidates and open a review queue; they never publish. Community candidates
   require human approval, and generated catalogue rows enter only through the
   documented source gate and manual refresh.

## 10. Change control

- A source refresh may add, change or remove candidates, but it may not bypass
  the admission test.
- A hard failure blocks the publish step. A review item is assigned to the
  curation queue and given a reason.
- Deleting a canonical record is a last resort; quarantine it with the reason so
  the evidence and the decision remain auditable.
- Every new exception to these rules must be written here first. If the rule
  cannot be stated as a test, it is not ready to automate.
