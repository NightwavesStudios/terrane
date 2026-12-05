# Future discipline ingestion

Status: 5 December 2026. This contract now has a shipped first application: a
source-verified activity layer of 18,976 places across 12 activities. It is still a
preparation contract for further climbing and activity expansion, not a bulk
import. It describes how a future discipline can earn a small, sourced
catalogue without turning Terrane into a generic outdoor POI directory.

The existing layers stay as they are:

- 51,580 published OpenBeta climbing-spot locations from 52,627 source records, including discipline aggregates; 628 independently verified, 47,366 with a recorded climb, 4,032 source-only and 1,047 quarantined (884 no-evidence + 163 admission);
- 502 public-access cave records from 554 entrances;
- 1,475 publisher-list objectives, a 4,853-record global summit index and 23 publisher lists;
- 12 editorial Tensleep route objectives;
- 18,976 source-verified activity places across kayaking, whitewater, tubing, surfing, scuba diving, hiking, backpacking, snowshoeing, horse riding, mountain biking, cycling and via ferrata, in 126 countries, each with a named source, checked date and access caveat: 1,132 hand-reviewed records plus 17,844 OpenStreetMap records;
- 350 mountain discovery candidates awaiting human review, with **0 published**.

## Non-negotiable scope

Do not add unreviewed camping, trail, scrambling, natural-landmark or water
POIs under this work. The shared taxonomy contains broad types for a future
product, but a type is not an admission decision and creates no public tab or
map layer. The shipped activity layer is a hand-reviewed exception: it is a
small curated set of destinations, not a generic POI directory, and every record
has an activity, source, coordinate and access caveat. Further expansion still
qualifies only when it has a real activity, stable identity, defensible
location, source and reason to exist.

Mountain Project descriptions, photos, topos, comments and user data are never
scraped or copied. External links are allowed; bulk extraction is not.

## Readiness matrix

| Discipline | Public state now | Next source to evaluate | Main blocker before a pilot |
|---|---|---|---|
| Rock climbing (trad, sport, multipitch, big wall) | 51,580 location-only spots (628 verified, 4,032 source-only; 1,047 quarantined (884 no-evidence + 163 admission)); 12 sourced Tensleep routes; no route inventory | OpenBeta area data, USFS/BLM route inventories, licensed guidebook or land-manager data | A licensed route-level source with stable route identity, grade and geometry; the current OpenBeta sync intentionally stores areas, not routes |
| Bouldering | Bouldering-tagged OpenBeta areas; six editorial destination examples; no problem catalogue | OpenBeta area data, land-manager bouldering inventories, licensed guidebooks | Problem-level identity and grade source; do not turn every named boulder into a record |
| Ice and mixed | Ice/mixed-tagged OpenBeta areas; six editorial examples; no route catalogue | Land-manager inventories, licensed guidebooks, operator/publisher pages | Seasonal routes change; the product must not promise live conditions, and a route needs a defensible line/point and grade |
| Scrambling | Scramble is one of the source-stated ascent labels on global summit records; no separate scramble objective layer | Official route lists, national park/land-manager inventories, licensed guidebooks | **Deferred under this mission:** do not add scrambling POIs. A future pilot needs a named objective, a route line or summit, access facts and a source; not every OSM path |
| Alpine and mountaineering objectives | 6,328 peaks (1,475 publisher-list, 4,853 global index) plus the 350-record review queue; no route catalogue | Existing peak sources plus licensed route/guidebook sources | Route objectives are distinct from the summit; a mountain page is not a route inventory |
| Caving | 502 public-access cave records; entrance pages and source tags | Cave World Map/OSM, show-cave operators, national registries with reuse permission | Sensitive access and exact-location risk; a mapped entrance is not permission, a cave trip objective needs a separate source and review |
| Hiking, backpacking, snowshoeing, paddling, surfing, cycling, mountain biking, via ferrata | 18,976 source-verified activity places across 12 activities and 126 countries; 1,132 curated records plus 17,844 generated OpenStreetMap records, checked 5 December 2026 | The next curated layer per activity and category; see [activities.md](activities.md) | Sourced base, no global completeness; destination points, no route lines or grades; no live conditions, permits, prices or booking; access caveats are not legal checks |
| Camping and natural landmarks | Taxonomy only; no public import | Separate source and licence review; no import approved | **Still out of scope for this pass.** The product brief excludes a generic facilities/POI directory; a campsite or waterfall needs its own admission rule |

The existence of a type in `src/data/placeTaxonomy.ts` does not make it a public
category. A public type needs sourced records, a page design that says something
useful, a map layer that is not clutter, and a named owner for review.

## Activity expansion: via ferratas, kayaking and water sports

The 18,976-place activity layer is shipped; further activity imports are still
gated. A water or route feature is not an activity by itself: a lake, beach, car
park or put-in is only a location. A record qualifies when the source identifies
a specific, doable activity (a via ferrata route, a named paddling reach, a
trail, a surf break or a signed cycle route) with a stable identity, an
appropriate geometry and a licence that permits reuse. Conditions, flow,
opening and safety are never promised. Rentals, guides and tour products remain
facilities, not activities.

Bookability is not an admission test. A self-guided route or reach with a
source, geometry and access caveat can qualify without a guide, operator, fee or
reservation. Lodging, restaurants, rental desks, car parks and other facilities
are not activities. A known closure, private-land prohibition or explicit
no-access rule disqualifies a candidate; unknown access is never described as
legal or open.

| Activity | Candidate source to evaluate | What it can support | Blocker before a pilot |
|---|---|---|---|
| Via ferratas | OSM mapped via-ferrata routes, official via-ferrata registries and operator pages | Named route, line or start/end, grade only where the source states it | OSM tags and coverage are inconsistent; registries have their own terms and grades; a route is not a crag |
| Kayaking and canoeing | OSM waterway and `sport=kayaking`/`canoe` features, national river-trail registers, club pages | A named reach or a put-in/take-out with access evidence | A mapped access point is not a trip; access, season and flow claims need a current source; most club pages are not bulk-licensed |
| Water sports (SUP, surfing, rafting, diving) | National governing bodies, licensed operators and club registers | Activity identity, location, sometimes a route or lesson | Mostly proprietary and local; do not treat every beach or lake as a record; no live-condition or safety promise |
| Scrambling | Official route lists and land-manager inventories | Named objective, route line or summit | Deferred; not every OSM path is an objective |

The same [admission contract](#common-admission-contract) applies: source
evaluation first, 25–50 staged candidates, human review, and no public record
until identity, geometry and access evidence are checked. The 50 shipped
activity records followed a hand-curated version of this gate, with one source
and one access caveat per place; they were not a bulk OSM import. The verified
climbing tier (628) and the curated activity layer are possible pools for the
first [experiences](experiences-plan.md); neither is a recommendation feed or a
licence to auto-generate tours.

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
   Unknown is never permission. A known closure, private-land prohibition or
   explicit no-access rule is a disqualifier, not a caveat; never call a record
   legal or open without a source. Caves and culturally or ecologically sensitive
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
| [Wikidata](https://www.wikidata.org) | CC0 1.0 | Mountain identity, coordinates, elevation and prominence; climbing-area identity for the verified tier | Community data; prominence/elevation can be missing or inconsistent |
| English Wikipedia | CC BY-SA 4.0; article text and categories | Independent category and article-title evidence for a climbing area or climbable landform | Not a catalogue; exact-title matching only; English-language and category bias |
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
  source or trail junction, or a lodging, restaurant, rental desk or booking
  page with no activity of its own.
- A known closure, private-land prohibition or explicit no-access rule that has
  not been cleared by a later source.
- A cave or culturally sensitive place without an access/sensitivity decision.
- A request to skip human review because automated checks passed.

## Current status

The climbing verification tier is shipped (628 verified of 51,580 published, from
52,627 source records, 5 December 2026; 1,047 quarantined (884 no-evidence + 163 admission)). The curated
activity layer is shipped too: 18,976 places across 12 activities and 126 countries,
each source-verified with a checked date and access caveat; 1,132 are hand-reviewed
and 17,844 are generated from named OpenStreetMap features. No route-level source has
been approved for rock routes, bouldering problems, ice/mixed routes or cave
trips, and no bulk activity import is approved. The activity layer is not a
future-discipline queue; it is a small destination catalogue. The mountain
discovery shortlist remains at **0 published**.
