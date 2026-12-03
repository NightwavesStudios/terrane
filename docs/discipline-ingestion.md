# Future discipline ingestion

This is a preparation contract, not an import. It describes how a future
climbing discipline can earn a small, sourced catalogue without turning Terrane
into a generic outdoor POI directory. No new discipline records were added in
this phase.

The existing layers stay as they are:

- 52,627 OpenBeta climbing-spot locations, including discipline aggregates;
- 41,585 audited cave records from 42,920 published entrances;
- 1,475 publisher-list objectives, a 4,853-record global summit index and 23 publisher lists;
- 12 editorial Tensleep route objectives;
- 350 mountain discovery candidates awaiting human review, with **0 published**.

## Non-negotiable scope

Do not add new camping, trail, scrambling, natural-landmark or water POIs under
this work. The shared taxonomy contains broad types for a future product, but a
type is not an admission decision and creates no public tab or map layer. The
product is climbing-shaped. A future discipline qualifies only when it has a
genuine climbing objective, a stable identity, a defensible location, a source
and a reason to exist.

Mountain Project descriptions, photos, topos, comments and user data are never
scraped or copied. External links are allowed; bulk extraction is not.

## Readiness matrix

| Discipline | Public state now | Next source to evaluate | Main blocker before a pilot |
|---|---|---|---|
| Rock climbing (trad, sport, multipitch, big wall) | 52,627 location-only spots; 12 sourced Tensleep routes; no route inventory | OpenBeta area data, USFS/BLM route inventories, licensed guidebook or land-manager data | A licensed route-level source with stable route identity, grade and geometry; the current OpenBeta sync intentionally stores areas, not routes |
| Bouldering | Bouldering-tagged OpenBeta areas; six editorial destination examples; no problem catalogue | OpenBeta area data, land-manager bouldering inventories, licensed guidebooks | Problem-level identity and grade source; do not turn every named boulder into a record |
| Ice and mixed | Ice/mixed-tagged OpenBeta areas; six editorial examples; no route catalogue | Land-manager inventories, licensed guidebooks, operator/publisher pages | Seasonal routes change; the product must not promise live conditions, and a route needs a defensible line/point and grade |
| Scrambling | Scramble is one of the source-stated ascent labels on global summit records; no separate scramble objective layer | Official route lists, national park/land-manager inventories, licensed guidebooks | **Deferred under this mission:** do not add scrambling POIs. A future pilot needs a named objective, a route line or summit, access facts and a source; not every OSM path |
| Alpine and mountaineering objectives | 6,328 peaks (1,475 publisher-list, 4,853 global index) plus the 350-record review queue; no route catalogue | Existing peak sources plus licensed route/guidebook sources | Route objectives are distinct from the summit; a mountain page is not a route inventory |
| Caving | 41,585 audited cave records; entrance pages and source tags | Cave World Map/OSM, show-cave operators, national registries with reuse permission | Sensitive access and exact-location risk; a mapped entrance is not permission, a cave trip objective needs a separate source and review |
| Hiking, camping, water, natural landmarks | Taxonomy only; no public import | None under this mission | **Out of scope.** The product brief excludes a generic facilities/POI directory |

The existence of a type in `src/data/placeTaxonomy.ts` does not make it a public
category. A public type needs sourced records, a page design that says something
useful, a map layer that is not clutter, and a named owner for review.

## Common admission contract

A future discipline import must satisfy all of these before it can create a
public record:

1. **Source evaluation.** Record publisher, URL, licence, coverage, update
   cadence, retrieval date and whether the source describes a destination, an
   objective or only a point. A source with unclear reuse rights is blocked.
2. **Discovery staging.** Raw candidates keep the source record id, retrieval
   metadata and a link to the original. They enter the private candidate queue;
   they never appear in search or on the globe on ingestion alone.
3. **Identity.** A named, stable identity with aliases kept separate. Do not
   merge a crag, route, summit, entrance or access point into one record, and do
   not auto-merge uncertain matches. Confirmed duplicates are rejected; possible
   duplicates go to human review.
4. **Geometry.** A valid WGS84 point, line or polygon appropriate to the type.
   A route needs a defensible line or endpoint; a point alone is not a route
   inventory. Do not invent a coordinate from a name or a parent.
5. **Relationships.** Parent, area, summit, entrance and access links come from
   a source. A relationship is not inferred from proximity alone.
6. **Disciplines.** Tags are source-supported, not guessed from the name. One
   place can hold several disciplines. An absent tag means unknown, not “none”.
7. **Access and sensitivity.** Access is unknown unless a source states it.
   Unknown is never permission. Caves and culturally or ecologically sensitive
   places may suppress exact coordinates; a sensitive publication needs a stated
   reason and a review.
8. **Automated checks.** The existing candidate pipeline checks required fields,
   coordinates, source ids, licence, independence lineage, duplicate likelihood,
   sensitivity flags and canonical-id collisions. A pass is not approval.
9. **Human review.** A named moderator checks identity, location, source
   independence, access and whether the record is useful to a climber. The
   reviewer adds an independent supporting source where the discovery source is
   alone. The candidate must move through `awaiting_review → approved →
   published`; no direct candidate-to-published edge exists.
10. **Monitoring.** A published record carries a checked date and a review-due
    date. Broken links, source changes, access changes and stale facts create
    `needs_reverification`, not an automatic rewrite.

## Required facts by type

| Type | Minimum before review | Explicitly not promised |
|---|---|---|
| Climbing area / crag / boulder area | Name, point or area geometry, country, source, parent where the source publishes one | Route count, conditions, access, closures |
| Climbing route / boulder problem | Name, discipline, grade and grade system, parent area, source, geometry or a source-published location | Beta, protection, photo, live conditions |
| Scrambling / alpine route | Name, objective type, source, geometry or summit endpoint, access source | Difficulty beyond the source, conditions, safety |
| Mountain / summit | Name, point, country, source, elevation/prominence only where sourced | Access, climbing difficulty, route quality |
| Cave / cave system / entrance | Name, geometry, country, source, entrance-of link, sensitivity review | Length, depth, difficulty, access, safety, exact location for sensitive sites |

A field the source does not provide stays unknown. Empty required fields fail
validation; they are not filled with a plausible value.

## Source register for evaluation

These are candidates for a future review, not blanket approvals:

| Source | Licence / status | Role | Limits |
|---|---|---|---|
| [OpenBeta](https://openbeta.io) | CC0 1.0 (current open data) | Existing area and discipline index; possible route source after a fresh terms check | Current sync intentionally stores locations and aggregates, not route descriptions; route-level coverage and IDs need separate validation |
| [OpenStreetMap](https://www.openstreetmap.org) | ODbL 1.0 | Coordinates, cave entrances, mapped climbing features as corroboration | Sparse and inconsistent for routes, grades and names; never a completeness claim |
| [Wikidata](https://www.wikidata.org) | CC0 1.0 | Mountain identity, coordinates, elevation and prominence | Community data; prominence/elevation can be missing or inconsistent |
| USFS / BLM / National Park Service inventories | Usually public domain in the US; check each dataset | Official route inventories, climbing-management areas, land status | US-only; route schemas vary; access rules still need a current check |
| Publisher guidebooks and club pages | Copyright; permission required | Membership/rules, named objectives, grade context | Do not copy descriptions, topos or photos; a citation is not a bulk licence |
| Mountain Project | Proprietary; terms prohibit crawling | Outbound link only | No scraping or copying of descriptions, photos, topos, comments or user data |
| Cave World Map / national cave registries | OSM-derived ODbL or registry-specific | Cave entrance and show-cave discovery | Sensitivity and access vary; exact locations may need suppression |
| TheCrag, 27crags, Rakkup and similar | Proprietary unless licensed | Not used | No extraction without a written licence |

## Pilot sequence

When the product owner chooses a discipline, use one small pilot rather than a
global import:

1. Pick one discipline and one or two regions with an accountable reviewer.
2. Write the source evaluation and admission rule before collecting records.
3. Stage 25–50 candidates; keep every source id and rejection reason.
4. Review every record by hand; require an independent supporting source for
   identity, location or access where the discovery source is alone.
5. Publish only the reviewed subset. A failed or rejected pilot leaves the
   existing catalogue unchanged.
6. Measure discovery, save and log use before widening coverage. Catalogue size
   is not the success metric.

The first candidates for a route pilot should come from a licensed, structured
inventory such as a land-manager dataset. A guidebook can establish that a route
exists, but it is not a bulk data licence. A page of links is preferable to a
copied description.

## What would block a future import

- No clear licence or terms for reuse.
- No stable identity, or an identity that mixes a place with an objective.
- No defensible location or route geometry.
- A source that is only a search result, directory listing or user comment.
- A record whose only value is a generic facility, parking spot, campsite, water
  source or trail junction.
- A cave or culturally sensitive place without an access/sensitivity decision.
- A request to skip human review because automated checks passed.

## Current status

No future-discipline source has been approved and no candidate has been staged
for rock routes, bouldering problems, ice/mixed routes, scrambles or cave trips.
This document prepares the decision; it does not make it. The mountain discovery
shortlist is the only new review queue from this mission, and it remains at
**0 published**.
