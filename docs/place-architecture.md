# Shared place architecture

Status: 5 December 2026. This is an architecture pass. A curated **activity
layer** now publishes 50 destination records for trails, water, wheels and via
ferrata, each with its own source and access caveat. **No camping, scrambling,
natural-landmark or generic water POI has been imported**, and no empty category
or tab has been created. Existing peaks, climbing spots and caves keep their
current loaders and pages. The contract lives in `src/types/place.ts`, the
taxonomy in `src/data/placeTaxonomy.ts`, and the validation/publication rules in
`src/lib/placeModel.ts`; the curated activity projection lives separately in
`src/types/activity.ts` and `src/data/activityPlaces.ts`.

## Why a new model

The existing `Place` type is a peak/route catalogue projection. It assumes a
summit-shaped record and cannot honestly describe a trail system, a campsite and
a waterfall with the same fields. The shared model keeps canonical identity at
the centre and lets each discipline carry only the facts it actually has.

A dataset can contain valid coordinates and still be a bad discovery product.
This model therefore separates four different questions:

1. **Identity** — what is the one canonical thing?
2. **Evidence** — which independent sources support which claims?
3. **Review** — who checked the ambiguous or sensitive facts?
4. **Publication** — is this allowed to have a public page yet?

A status in one column never implies a status in another.

## Core entity

`PlaceEntity` carries:

- Canonical `id` (slug), name and aliases.
- `type` and one or more `disciplines`.
- `identityKind`: place, area, summit, objective, entrance, access or section.
- Point, line, polygon or multipolygon geometry.
- Country, country code and a source-published region path.
- Multiple typed parent relationships, each optionally tied to a source:
  `parent`, `part_of`, `summit_of`, `entrance_of`, `objective_at`, `access_to`,
  `section_of`.
- Sources with publisher, licence, record id, checked date, supported fields and
  an **independence key**.
- Access, verification, freshness, publication, sensitivity and per-discipline
  attributes.
- Explicit `unknownFields`; an absent fact is never silently invented.

### Canonical identity

One mountain is one record even when it is in several disciplines or several
curated lists. A summit is a separate identity from the mountain. A route is a
separate objective. An entrance, trailhead, put-in and river section are access
or section identities, not aliases of the destination. Alternate names are
aliases on the same record; they never create a second page.

### Geometry

A place may be a point, line, polygon or multipolygon. A point is not promoted
to a boundary without a source. A line route is not forced into a destination
point. When only the parent has a boundary, a child keeps its source geometry
and links to the parent instead of copying the parent's shape.

### Relationships

A record may have more than one meaningful parent (geographic and logical).
Uncertain matches are not merged. Relationships carry an optional source id, so
a later reviewer can see which evidence asserted the link.

## Discipline taxonomy

Every type declares its identity kind, allowed geometries and required fields.
The full definitions are in `src/data/placeTaxonomy.ts`; this is the summary.

| Discipline | Types | Deliberate separations |
|---|---|---|
| Climbing | climbing area, sub-area, crag, boulder area, route | A crag is not a route; a boulder area is not a problem |
| Scrambling & mountaineering | mountain, massif, summit, scramble route, alpine route, ridge traverse, pass, objective, technical approach | Mountain ≠ summit ≠ objective; a pass is not a trail |
| Trails & hiking | long-distance trail, trail system, day hike, multi-day route, loop/traverse, trail section, trailhead | System ≠ route ≠ section ≠ access point |
| Camping & backpacking | campsite, campground, backcountry campsite, dispersed area, hut, shelter, bothy, backpacking destination, overnight stop | Site ≠ campground ≠ area ≠ overnight destination |
| Natural landmarks | waterfall, lake, canyon, gorge, natural arch, geological formation, scenic overlook | A destination, not every minor geographic feature |
| Water recreation | whitewater run, kayaking destination, canoe route, paddling route, swimming hole, recreation area, river section, access point | River section ≠ route ≠ put-in/take-out |
| Caving | cave, cave system, cave entrance, cave region | Entrance ≠ cave ≠ system ≠ recreational destination |

A single place can list several disciplines. For example, a mountain may be
`mountaineering`, `hiking` and `climbing` at once without duplicate records.
The type's `family` must be present in its disciplines; additional disciplines
are allowed.

### Per-discipline requirements

The model does not force identical fields:

- **Mountains** need identity, geometry, country and source. Elevation,
  prominence and summit count are optional sourced facts.
- **Summits** additionally need a parent mountain/massif relationship and a
  point.
- **Routes and objectives** need a line or point, a source and, where the source
  publishes one, a grade or distance. They stay separate from the place.
- **Trails** distinguish the trail identity (line or area), a section (line,
  `section_of`) and a trailhead (point, `access_to`).
- **Campsites** distinguish a single site, a campground, a backcountry area and
  an overnight destination. Capacity, water, toilet and fees remain unknown
  unless sourced.
- **Caves** distinguish the cave, its system, each entrance and any region.
  Grouping is evidence-based; it is not a survey claim.
- **Water** keeps the river section, the paddling objective and the access point
  separate. Difficulty class is not a safety rating.
- **Natural landmarks** are admitted selectively; a name or an OSM node alone
  is not enough.

## Evidence and independence

`PlaceSource.independenceKey` names the upstream evidence lineage. A Wikidata
item, an OSM element, a publisher page and a mirror of that page are different
keys; ten websites repeating one OSM record are one independent source. The
validator exposes `independentSourceCount()` so a score cannot mistake
aggregation for confirmation.

Every published record should retain:

- original source and record id;
- licence and attribution;
- source checked date;
- supporting source ids;
- the verification level and reviewer;
- the publication decision and reason;
- the access and sensitivity basis.

A recently checked source is **freshness**, not accuracy. The interface must
say "checked on" rather than "verified true". `placeReviewState()` reports
current/due/overdue from a review date; it never upgrades verification.

## Access and sensitivity

Access has six states: unknown, open, restricted, permit required, closed and
sensitive. **Unknown is never permission.** A sensitive or exact-location-
suppressed place needs a stated reason and may publish a page without an exact
point. Access claims carry source ids and a checked date; an absent claim is
left unknown.

## Verification and publication

Verification levels run from unverified through automated checks, source
support, independent sources, human review and disputed. Automated checks can
record what they checked, but they cannot set `humanReviewed`.

Publication transitions are explicit and one-way where they need to be:

```text
candidate → normalized → checks_passed → awaiting_review → approved → published
                                                        ↘ rejected
published → needs_reverification → awaiting_review / rejected / retired
```

There is no `candidate → published` or `checks_passed → published` edge. A
new discovery record cannot be published without a named reviewer, a
non-disputed verification level and at least one checked source. The validation
is enforced by `validatePlace()` and `canTransitionPublication()`.

Publication requires a named per-record reviewer and `humanReviewed: true`.
The record must also carry a non-disputed verification level and at least one
checked source.

Existing catalogues keep their prior publication decisions during this phase;
the cave audit separately applies its own evidence classification and
suppression policy.

## Ingestion specifications for future disciplines

These are contracts for a later import, not imports:

1. **Source evaluation** — licence, coverage, identity quality, coordinates,
   update cadence, and whether the source describes destinations or only
   objects.
2. **Discovery** — raw candidates retain the source record id and retrieval
   metadata.
3. **Normalization** — names, aliases, coordinates, country, type and geometry
   are normalized without inventing missing values.
4. **Identity resolution** — duplicate candidates are proposed, never merged
   automatically; uncertain matches go to review.
5. **Automated validation** — coordinates, required fields, licence, duplicate
   likelihood, existing canonical ids and freshness.
6. **Human review** — ambiguous identity, conflicting evidence, uncertain
   grouping, sensitive access and publication eligibility.
7. **Publication** — only approved records get a page; candidates are never
   searchable merely because they were discovered.
8. **Monitoring** — source changes, broken links, access changes, duplicates,
   stale facts and re-verification.

The activity layer (18,976 source-verified places, 12 activities, 126 countries; 1,132 curated plus 17,844 OpenStreetMap) is published
under its own admission audit; it is not a generic source approval. No camping,
scrambling or natural-landmark source is approved by this document, and no
unreviewed trail or water POI is published. The staging and review machinery now
exists; it does not fill itself with unreviewed POIs. Future discipline imports
must also meet the source, admission and pilot contracts in
[discipline-ingestion.md](discipline-ingestion.md).

## Relationship to existing data

- Peaks remain in the curated-list catalogue; the shared model is the target for
  an eventual global mountain discovery layer, not a replacement.
- OpenBeta spots remain the climbing hierarchy source.
- Cave entrances remain OSM-derived; the audit classifies them separately.
- Activity places are a curated projection over named public destinations, not a
  bulk OSM import; a long trail can carry hiking and backpacking on one record,
  and via ferrata is vertical but climbing-adjacent.
- Community contributions continue through the existing moderation flow.

## Open limits

- Administrative boundaries and country polygons are not part of the model yet;
  country and region remain source strings.
- Geometry precision and datum are not stored beyond the coordinate tuple.
- The taxonomy is intentionally broader than the current UI; no empty public
  category is created from it.
- Human review is a named person in the record, not an automated claim.

The staging and review implementation is described in
[candidate-pipeline.md](candidate-pipeline.md). The existing cave catalogue's
separate audit and publication classification is in
[cave-audit.md](cave-audit.md).
