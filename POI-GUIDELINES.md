# Terrane POI Guidelines

**Status:** definitive admission rules for the catalogue. They apply to every
category and to every future import. A record that fails a hard rule is
quarantined, not padded into the published count.

**Last enforcement run:** 6 December 2026, against the published activity,
climbing, cave and summit payloads.

## 1. What a POI is

A POI is the **base unit of discovery**: a specific real-world place where a
person can do the named activity. The climbing source-only directory tier is a
labelled exception: it is a directory row, not proof that the activity can be
done. A POI is not an experience, a route plan, a guided trip, a tour product,
a booking, a rental desk, a shop or a hotel.

Experiences are a later layer. They will curate, sequence or package POIs
(for example a two-day kayak-and-camp itinerary). An experience may point at
several POIs; a POI never depends on an experience existing.

The test is deliberately stricter than "there is an OSM element here":

> **Could a person travel to this named place and do this activity there,
> with public access supported by a source, without the record being a
> business, facility, route plan or duplicate of another record?**

For a destination-tier page, if the answer is not clearly yes, do not publish
it. Source-only climbing directory rows are the labelled exception described
below.

## 2. The admission test

Every destination-tier record must pass all six parts. Source-only climbing
directory rows pass identity, naming and source rules but do not claim
recorded-climb evidence; the page states that gap.

1. **Specific place.** A named beach, river section, rapid, dive site, wreck,
   trail, piste, crag, boulder area, cave system, summit or via-ferrata route.
   Not a country, province, broad range, settlement, postcode or "near X".
2. **Named.** A real name that a person could search for. "Unknown", "N/A",
   a bare number with no identity, or a placeholder is not a name. Short
   source designations such as `K2`, `K6` or `H3` are allowed when they are
   the established name of a summit, crag or sector.
3. **Activity is actually possible there.** The source must connect the place
   to the activity: an OSM activity tag, a named piste/route relation, a
   documented dive site, a published cave with public access, or a credible
   reference article that describes the activity. A generic "outdoor" or
   "park" record is not enough.
4. **Public and legal access is supported.** The source must support access
   by the public. A permit, quota, fee or seasonal opening is acceptable when
   it is a public process. Private land, `access=no/private`, a known closure,
   a sensitive cave, a closed site or a "keep out" record is not.
5. **Not a facility, product or generic label.** No lodge, hotel, campground,
   hostel, restaurant, shop, rental, school, guide service, tour, charter,
   marina, slipway, parking area, trailhead, visitor centre, rescue station or
   activity business. A named crag such as "Campground Boulder" is reviewed
   because the crag may be the destination; an activity-page record called
   "Surf & Glisse" is a shop and is rejected.
6. **One identity, one record.** A usable coordinate (or an explicit unplaced
   state for the three climbing areas and fourteen summit objectives the source
   cannot place), a country and a region (or an explicitly unknown region for a
   valid source record), at least one public source and a checked date.
   Duplicate and alias rules in section 5 apply.

A record may be source-only. Source-only is still an admission tier, not a
promise that the place is open today. The page must say which evidence tier it
has and must not present a map tag as a field check.

## 3. Hard rejections

These are never published as destination records. A climbing area or summit
without a usable source point may remain as an explicitly unplaced record; it
is not rendered as a map POI.

| Rejection | Why | Examples |
| --- | --- | --- |
| Facility or business | The reader cannot do the activity there as a destination; it is a service or building | `Allmannshausen: Wasserwacht (Tauchen)` (water-rescue station), `Aloha surf & glisse` (surf shop), `Tauchstation` (dive business/facility label) |
| Lodging, camping or tour product | A place to sleep, eat or buy a guided trip is not the activity destination | lodge, campground, hotel, guesthouse, guide service, charter, "tours" |
| Private, closed, no-access or restricted | A map presence is not permission; a closure is disqualifying | `access=no`, `access=private`, "no public access", "keep out", a known climbing closure |
| Generic or placeholder | There is no discoverable place to send a reader to | `Unknown`, `N/A`, `TBD`, a blank name, a name that is only an ID |
| Facility-like access point | A put-in, trailhead, parking area or slipway is a way into an area, not the area itself | "Put-in", "boat ramp", "parking", "access point" |
| Duplicate identity | It fragments search and double-counts one place | two records for Scudders Falls |
| Unsourced access claim | A trail on a map is not a right of way | a route across private land with no public-access evidence |
| Sensitive cave | Publishing an exact location can damage the site or endanger users | a cave suppressed by the cave audit as sensitive |
| Bad coordinate | A 0,0 point or a country centroid is not a destination location; a whole-degree source default is never used for distance or map placement | a source coordinate at 0,0; three climbing areas and fourteen summits are labelled and not mapped |

A hard rejection is **quarantined** with a reason in the audit report. It is
not silently deleted, and it does not stay in a public bundle "for coverage".
The only retained exceptions are the unplaced climbing areas and summit
objectives noted above; they are not presented as destination records.

### Legality is evidence, not inference

The catalogue may publish a permit-only or fee-based place, but it must not
publish a place whose only evidence is a map line crossing private land. The
rules are category-specific:

- **Activities:** OSM `access=no/private` is rejected at import; explicit
  closure names are rejected; private-property and no-public-access text is
  rejected; the page's access caveat is not evidence of permission.
- **Climbing:** known closures, private land and no-access rules are blocked
  by the climbing admission audit; a Mountain Project or OpenBeta record is
  not proof that the land is open. A repeated identity — the same normalized
  name at the same point under a different parent or kind — is suppressed, with
  the strongest row kept and the suppressed row's children reparented.
- **Caves:** only `open` public-access evidence is published; a mapped
  entrance or opening hours alone are not enough; sensitive records stay
  suppressed.
- **Summits:** a summit is a physical feature, but the legal route to it is
  not established by the summit record. The page must not imply access.
- **Future categories:** legal access is checked before a source is adopted,
  not after the bulk import.

This is not legal advice and cannot replace a current land-manager check.

## 4. Naming rules

A published name must be the place, not the thing beside it.

**Reject or review**

- `Unknown`, `Unnamed`, `N/A`, `TBD`, `Test`, `Placeholder`, `Closed`,
  `Construction`.
- A facility/activity business: `Wasserwacht`, `Tauchstation`,
  `Surf & Glisse`, `Dive Centre`, `Surf School`, `Bike Rental`, `Reitstall`,
  `Lodge`, `Campground`, `Visitor Centre`, `Rescue Station`.
- A direction, access point or facility used as the whole name:
  `Put-in`, `Boat Ramp`, `Parking`, `Trailhead`, `Access Point`.
- A pure route/product code with no place identity, or a bare coordinate.
- A settlement, region or country used as if it were a destination.

**Allow**

- `Scudders Falls`, `Banzai Pipeline`, `Amphore`, `Charlotte III`,
  `Figur "Frau mit Hund"`, `K2`, `K6`.
- A crag named after a nearby feature, such as `Campground Boulder`: the
  crag, not the campground, is the destination. This is a review name, not an
  automatic facility rejection.
- A trail or route named after its destination. The route itself is the POI
  only when it is a named, usable line rather than a generic connector.

## 5. Duplicate, alias and nearby rules

### 5.1 Hard duplicate (merge or quarantine)

A record is a duplicate when any of these is true:

1. The same slug, source element or stable source id already exists.
2. The same normalized full name **and shared activity** occur within **2 km**
   in the same country.
3. One record has a bare name and the other has the same base name plus a
   **location qualifier** in parentheses, shares an activity, is in the same
   country and is within **2 km**. `Scudders Falls` and
   `Scudders Falls (Delaware River)` are the canonical example.
4. Name, coordinate and activity are effectively identical, regardless of the
   surrounding record.

The surviving record is the one with the stronger identity: a curated record,
then a verified record, then the record with the richer activity/source
evidence. Merge compatible activities into the survivor. Do not keep two
pages for one place.

### 5.2 Review, not duplicate: variants and neighbours

These are **not** automatic duplicates:

- Two records with different names and the same activity within **100 m**.
  Distinct dive-site sculptures, wrecks, rapids, surf breaks, trail loops and
  piste variants routinely sit this close.
- Two records whose names differ only by a **variant qualifier**:
  `(East)`/`(West)`, `(Tour 1)`/`(Tour 2)`, `(Boot)`, `(zkratka)`,
  `(variant)`, `(connector)`, `(Einstieg)` or `(wenslijn)`. Review the source
  identity; do not collapse them by string matching.
- Two records with the same name more than 2 km apart, or in different
  countries. They may be genuinely different places.
- A parent area and a named child crag, sector or route. Keep the hierarchy;
  do not count the child as a separate top-level destination if the parent is
  the useful browse unit.

### 5.3 Examples that must not be merged

- `Figur "Frau mit Hund"` and `Figur "Mann mit Armbanduhr"` are separate
  underwater sculptures about 15 m apart; they are distinct dive objectives.
- `Amphore` and `Charlotte III` are separate wrecks about 70 m apart.
- `Banzai Pipeline` and `Sunset Beach (Oahu)` are separate surf breaks about
  210 m apart.
- `Hollywood Rapids` and `Approach Rapids` are separate whitewater features.
- `Südlicher Mooswaldsee (Ost)` and `(West)` are opposite sides of one lake,
  not one alias of the other.

### 5.4 Grouping in the product

Nearby records are a **display** problem before they are a deletion problem.
If several records belong to one named system, show one parent and its
children. If they are genuinely distinct destinations, keep separate POIs and
let proximity/region browse group them. Never merge distinct features just to
make a map cluster look tidy.

## 6. Evidence tiers and labels

| Tier | Meaning | Page treatment |
| --- | --- | --- |
| `verified` | Independent climbing identity evidence: exact English Wikipedia title, Wikidata item within 2 km, not a settlement, and a climbing-area or climbable-landform category. This term is reserved for climbing. | Show the verification source and checked date; call it identity verification, not a field check |
| `recorded` | Climbing has a recorded climb under the area or a descendant | Say "recorded climbs", not "verified access" |
| `source-only` | A named climbing directory row with a numeric Mountain Project id and no recorded climb | Say "source checked"; do not imply a field visit or verified activity |
| `evidence-gated` | An activity, cave or summit record accepted by a deterministic source rule: specific name, usable coordinate and an activity-encoding OSM tag, or a publisher/specialist source | Show the source and checked date; do not call it a field check |
| `independent` | An activity place with a named reference, encyclopaedia, specialist or official source that describes the place | Show the source and checked date; call it independent source evidence, not a field check |
| `source-tagged` | An activity place mapped in OpenStreetMap with an activity-encoding tag, route or via ferrata structure, and no independent source | Say “source-tagged (OpenStreetMap)”; never call it verified |
| `quarantined` | Failed a hard rule | No public page, bundle or search entry; keep the audit reason |

No tier means "legal right of way", "open today", "safe", "bookable" or
"conditions checked". A photo is evidence of appearance, not access.

## 7. Required record fields

| Field | Requirement |
| --- | --- |
| `name` | Specific, searchable place name |
| `slug` | Stable, unique, lower-case words |
| `activities` | One or more known activities; the first is primary |
| `country` | Named country (or a sourced cross-border value) |
| `region` | Named source region; unknown is allowed only with a reason |
| `lat`, `lon` | Usable, non-zero, in-range point; a whole-degree or missing point is not used for distance |
| `sources` | At least one public source with label, https URL and licence |
| `checkedAt` | ISO date of the source check |
| `summary` | A short, specific orientation to the place, not a provenance note |
| `access` | A factual access caveat; not a promise and not proof of permission |
| `verification` | Tier, method and source when the generator attaches one |

A page/record without these fields is incomplete. Missing name, country or
source is a hard violation. A destination needs a usable coordinate; the three
climbing areas and fourteen summit objectives the source cannot place are
explicitly unplaced and are not used for distance or map placement. A missing
region is a review item when the source publishes none; low-quality coordinates
are a review item for hierarchy-only climbing records and a hard problem for a
destination page.

## 8. Current enforcement

Run:

```bash
node scripts/check-poi-guidelines.mjs
node scripts/check-poi-guidelines.mjs --verbose
node scripts/check-poi-guidelines.mjs --limit 50
```

Exit code is non-zero when there is a hard violation. Review items do not fail
the command, but they are the curation queue. The checker reads published
bundles and the canonical source shards; it never edits data.

**Baseline: source snapshots checked 3–6 December 2026; guidelines re-run
6 December 2026**

- 29,089 published activity places (862 independent-source and 28,227
  source-tagged); 51,534 published climbing records from
  52,627 source rows; 502 cave systems / 554 entrances from 72,951 cave rows
  (39 show caves, 459 other public-access caves and 4 guided caving records,
  each in one primary discipline); 6,328 summit objectives (1,475
  publisher-list objectives plus 4,853 world-index summits) and 682 derived
  mountain ranges.
- 2,391 same-activity pairs in 707 clusters under 100 m, reported for review.
  The largest cluster has 44 records; most are distinct dive sculptures,
  wrecks, rapids or trail variants.
- 38 climbing duplicate identities suppressed by the audit (same normalized
  name at the same point across hierarchies); none is published twice and the
  suppressed rows remain in the shards with code 0.
- **0 hard violations.** The first enforcement pass quarantined three
  facility/business names (`Allmannshausen: Wasserwacht (Tauchen)`,
  `Aloha surf & glisse`, `Tauchstation`), one alias duplicate
  (`Scudders Falls`), and climbing placeholder rows literally named `Unknown`.
  They stay in the audit reason, not in a public bundle.
- 3,898 review findings in total. These include 2,391 nearby pairs, 180
  facility-like climbing names (often a crag named after a campground or
  lodge), 89 possible duplicate names across climbing, caves and summits,
  3 climbing hierarchy records without usable coordinates, 3 shared source
  URLs and 1,232 metadata gaps (99 climbing records without a region and
  1,133 world-index summits without a range label).

These findings are **not** permission to keep those records. They are the
current cleanup list. Fix the canonical record or quarantine it; do not edit a
bundle by hand.

## 9. Adding a new activity or source

1. **Choose the activity and its legal shape.** Decide whether it is a
   destination activity (kayaking, via ferrata, climbing) or a route/linear
   activity. Identify the public-access evidence and the land-manager model.
2. **Find one authoritative source.** Prefer an official agency, a named
   publisher, a maintained route database or a reference article. A generic
   OSM tag alone is not enough for a published activity destination; a
   generated candidate is accepted only when the tag directly encodes the
   activity and the name is specific. Source-only is reserved for the climbing
   directory tier.
3. **Build a 100-record sample.** Run the name, facility, closure, coordinate
   and duplicate rules against it. Manually inspect every hard failure and a
   random 20% of the rest.
4. **Add the activity definition.** Give it an id, label, group, summary and
   specialist link rules. Add it to the importer and the bundle builder.
5. **Run the full gate.** `npm run audit:activities`, the POI gate, the
   guideline checker, tests and build. Do not publish a new category until
   the sample is clean.
6. **Write the page from the page guide.** A POI page is not a source dump:
   image, activity/location facts, a human-written area description, then
   actions and sources. No "Before you go" or "Where this record comes from"
   tab.
7. **Keep collection and publication separate.** Weekly jobs may discover
   candidates and open a review queue; they never publish. Community candidates
   require human approval, and generated catalogue rows enter only through the
   documented source gate and manual refresh.
8. **A trail line is the OSM element's geometry, not a traced illustration.**
   The line must come from the same named OSM way or relation as the place, keep
   its element URL, and be simplified only for drawing. Difficulty comes from a
   recorded `piste:difficulty`, `mtb:scale` or `sac_scale` tag; an unrecorded
   grade stays unknown. A long-distance route is one route line, not a new POI
   per state. Hiking, MTB, Trail Run and Powder Project are outbound planning
   searches only; their Data API is credential-gated and no key is held, so no name, description,
   photograph or line may be copied from them.

## 10. Change control

- A source refresh may add, change or remove candidates, but it may not bypass
  the admission test.
- A hard failure blocks the publish step. A review item is assigned to the
  curation queue and given a reason.
- Deleting a canonical record is a last resort; quarantine it with the reason
  so the evidence and the decision remain auditable.
- Every new exception to these rules must be written here first. If the rule
  cannot be stated as a test, it is not ready to automate.
