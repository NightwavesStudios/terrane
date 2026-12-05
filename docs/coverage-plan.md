# Completing places and lists

Status: **plan only** · 1 December 2026, updated 5 December 2026. This document
adds no record, list, source or import; a separate source-verified activity
layer of 18,976 places shipped on 5 December: 1,132 hand-reviewed records plus
17,844 OpenStreetMap records across 12 activities. It sets the order of work for
making the catalogue complete against explicit sources, and for saying plainly
what is still absent.

## What "everything" means

"All the places" cannot mean every named feature on Earth. The brief excludes a
generic outdoor POI directory, and no open source is complete. Three meanings are
possible:

1. **Every record in every approved source is published.** This is achievable
   for one source at a time, but the sources themselves are partial.
2. **Every place kind in the taxonomy has a public layer.** Some activity kinds
   now have a small curated layer, but a generic outdoor POI directory remains
   out of scope; every new kind needs its own sources, licences and review.
3. **Every published record has a page, a source and a visible coverage gap.**
   This is the product promise worth making.

The recommended target is a combination of 1 and 3: finish the approved layers,
give every published record a useful page, and publish a coverage ledger that
states what is absent. Do not claim worldwide completeness, and do not measure
success by raw record count.

## Current inventory

| Layer | Published | Coverage | Known gap |
|---|---:|---|---|
| Summit objectives | 6,328 | 23 complete publisher lists plus a 4,853-record Wikidata index, 1,764 list memberships, 6,314 mapped | No complete global peak catalogue (300 m prominence floor); 14 list peaks intentionally unmapped; 350 review-queue candidates unpublished |
| Climbing areas | 51,580 | OpenBeta, 31 countries, 973 published roots, 47,363 with discipline totals; 628 independently verified; 47,366 with a recorded climb; 182 activity containers; 52,627 source records checked | 1,047 quarantined (884 synthetic source rows with no directory or activity evidence, 119 closure/private/no-access, 23 facility/tour and 21 test/placeholder); 38,608 direct Mountain Project links (46% of its 83,635 areas); location-only, no routes; 4,032 source-only records have no recorded climb; 4,217 have no recorded style; 222 whole-degree and 3 0,0 coordinates are treated as unlocated |
| Caves | 502 records | 554 entrances across 57 countries; 503 records (556 entrances) have public-access evidence | 70,776 records suppressed, mostly for no access evidence; no survey, length or depth |
| Activity places | 18,976 | 12 activities in 4 categories, 126 countries; 19,234 activity memberships; 1,132 curated records (860 Wikipedia, 2 official-page and 270 OSM-element sources) plus 17,844 OpenStreetMap records; every record has a non-OSM outbound link; 671 place-specific photographs and 12 labelled activity illustrations | Sourced base, not a world inventory; destination-level points, no route lines or grades; most records rely on the labelled activity illustration because a defensible place photograph does not exist; no camping or natural-landmark layer; no live conditions, booking or legal-access check |
| Route objectives | 12 | One editorial Tensleep list from a USFS inventory | No route catalogue for any other area or discipline |
| Verified non-peak places | 1 | Tensleep Canyon | Tensleep is the only reviewed non-peak place page |
| Personal saved lists | User-created | Catalogue objectives plus saved spots, caves and places | No public lists, goals or custom objectives |

Counts are from `src/data/*Meta.ts`, `src/data/catalogue.ts`, the 5 December
2026 climbing-verification and cave audits, and `data/activity-places.json`
through `npm run audit:activities`. They must be regenerated from the same
source, not copied into new copy by hand.

## Source options for the gaps

| Gap | Candidate source | What it can fill | What it cannot settle |
|---|---|---|---|
| Summits outside the publisher lists | Wikidata, GeoNames, USGS GNIS, national surveys | Identity, coordinates, elevation, prominence for review | A source statement is not access, route quality or a complete global list |
| Climbing areas missing from OpenBeta | OpenStreetMap climbing features, land-manager inventories, licensed guidebooks | Additional crags, boulders, approach and access facts | No complete global tree; OSM is sparse; Mountain Project is outbound-only |
| Cave records | Cave World Map / OSM, national cave registries with reuse permission | Entrances, names, visitor tags, identity | Survey, length, depth, difficulty, access and safety |
| Routes and objectives | USFS/BLM/NPS inventories, licensed guidebooks or publisher data | Named routes, grades, area and sometimes geometry | No bulk licence from a guidebook; no Mountain Project extraction |
| Activity places: trails, water, wheels, via ferrata | Named OpenStreetMap features and route relations, plus Wikipedia and official pages for hand-reviewed records | Destination identity, coordinates, activity tags, an access caveat and at least one specialist guide link | Sourced base, no claim of global coverage; source URLs are identity evidence, not route beta, permits or conditions; Hiking Project and MTB Project have no public bulk API, so trail expansion stays selective and no trail inventory is copied |
| Camping and natural landmarks | OSM and land-manager data | Access facts attached to a climbing place | Still excluded from the public catalogue; no source approved and no generic POI layer |

Every candidate source still passes the source-evaluation gate in
`docs/discipline-ingestion.md` before any record is staged. The shipped activity
layer is the first application of that gate at scale: 1,132 hand-reviewed
destinations plus 17,844 generated OSM records, each with a named source,
licence, checked date and access caveat. It publishes no unreviewed OSM rows and
does not make the catalogue complete.

## Definition of done for an activity place

An activity place is finished when all of these are true:

- a stable public destination identity, not a lodging, rental desk, tour
  product, car park or other facility;
- at least one activity from the shared vocabulary and a page that says what the
  place is without inventing route beta, grades, prices or conditions;
- a country, source-published region and non-zero destination coordinate;
- a named source, licence, checked date and access caveat;
- at least one non-OpenStreetMap outbound link for planning or learning more,
  with the OSM element kept for audit only;
- a photograph of the place where a defensible match exists, otherwise the
  credited, clearly labelled illustration for its activity;
- no known closure, private-land prohibition or explicit no-access rule;
- a passing `npm run audit:activities` run and the normal test, typecheck and
  build checks.

A record can carry more than one activity. That does not make it two places or
two pages. A trail system and its trailhead, or a river and its put-in, remain
separate identities if both are published. An empty activity category, a generic
beach or lake, or a facility with no activity of its own is not created just to
make the taxonomy look complete.

## Definition of done

**A place is finished when all of these are true:**

- a stable canonical identity, with aliases kept on the same record;
- source, licence, checked date and confidence;
- a valid geometry appropriate to its kind, or an explicit unknown;
- a parent or relationship where the source publishes one;
- source-supported disciplines, never guessed from the name;
- an access and sensitivity decision, including suppression where needed;
- a page that says something useful without invented facts;
- search and map behaviour that does not clutter or overclaim;
- a freshness state and a review owner.

A page that only repeats a name, a coordinate and a source link is not finished.
An empty tab, map layer or category is not created to make the taxonomy look
complete.

**A list is finished when all of these are true:**

- a named publisher, edition, version and stable source URL;
- complete membership, ordered with the publisher's own ranks;
- rules that state inclusion, variants and exclusions;
- a licence or attribution decision for the membership;
- every member resolves to a published objective;
- defined progress semantics (summit, route, cave trip, or browse-only);
- a version snapshot so a publisher change cannot rewrite a user's start;
- a clear distinction from editorial and personal lists.

## Workstream A — finish the layers that already exist

### A1. Summits and the review queue

The 350 Wikidata-derived candidates remain a private review queue for
destination-level records. The separate global summit index publishes
source-stated identity facts directly; see [world-summits.md](world-summits.md).
Publish reviewed destinations in small batches, not one import.

1. Add a coverage ledger of published peaks by country and list, and the share
   with coordinates, prominence and a checked source.
2. Review 25–50 candidates at a time. Each needs an independent supporting source
   for identity and location, an access/sensitivity check and a named reviewer.
3. Prioritise countries with no published summit and gaps that a complete
   publisher list would fill, rather than prominence alone.
4. Do not auto-publish remainder rows. A rejected candidate keeps its evidence.
5. Keep range/area pages derived from recorded range names. A page groups the
   peaks whose source records the same name; its extent is member coordinates,
   never a surveyed boundary, and a name with fewer than two mapped peaks has no
   page.

Exit: every published summit has a page and current source; the queue count and
rejection reasons are visible in the ledger; no candidate is public before
review.

### A2. Climbing areas

This is the largest published layer and the one with the most quality debt.

1. Fix the hierarchy: every child points to a published parent; no cycles; no
   orphan roots; all 973 roots open.
2. Audit direct links: 38,608 published Mountain Project ids are the ceiling of
   the open index, not a target to inflate. Broken or mismatched links are
   corrected or downgraded to a name search.
3. Normalise names and regions without inventing translations. Decode source
   entities, strip source numbering, list markers and Markdown emphasis from
   display names, and present common English country names, but keep the source
   value in the snapshot.
4. Classify coordinates instead of trusting them. 222 whole-degree defaults and
   3 0,0 placeholders are unlocated:    keep the records, but do not plot them or measure from them until a source
   supplies a real point.
5. Treat discipline totals as OpenBeta aggregates, never as route counts. The
   Places style filter counts areas, not climbs, and one area can appear under
   several styles.
6. Label every row **Verified**, **Recorded climbs** or **Source only**. Verified
   means the cleaned name is the exact English Wikipedia title, the Wikidata
   item is within 2 km of the mapped point, the item is not a settlement, and
   the article is a climbing area or a climbable landform. Keep source-only
   records: OpenBeta's climb aggregates are uneven, and deleting an area because
   its total is missing would make a data gap look like an absence of climbing.
   Recheck the verified set and the next 1,500 mapped keys weekly. Done for all
   52,627 source records on 5 December 2026: 51,580 published, 628 verified,
   47,366 with a recorded climb, 182 activity containers, 4,032 source-only and
   1,047 quarantined (884 no-evidence + 163 admission). Run `npm run audit:climbing-spots` after every
   import. See [climbing-verification.md](climbing-verification.md).
7. Evaluate route-level OpenBeta data only after a fresh licence and identity
   check. The current sync deliberately stores locations and aggregates.
8. Do not import the remaining 54% of Mountain Project's tree by scraping. A
   climbing area enters only when an open source publishes it.

Exit: no broken parent links, every climbing area page has a source and
hierarchy, unlocated records are labelled as such, and the Data page states the
OpenBeta ceiling, the verified tier and the source-only gap honestly.

### A3. Caves

1. Keep records suppressed unless **both** identity and public-access evidence
   change. A mapped entrance or a nearby show cave is not access evidence.
2. Review identity-suppressed records by reason, starting with no-stable-id and
   uncertain-grouping, where an independent source can resolve identity.
3. Keep entrance grouping derived and labelled as such; never claim a surveyed
   connection.
4. Do not add length, depth, difficulty or access facts without a source.
5. Sensitive sites stay suppressed or coarse; an exact point is never published
   to make a map look fuller.

Exit: every published cave has a stable identity, at least one entrance and
public-access evidence; suppression counts and reasons appear in the ledger.

### A4. Route objectives

1. Keep the Tensleep list as the reference implementation: one place, one
   licensed inventory, twelve reviewed routes.
2. Select the next route source from a land-manager or licensed inventory, not a
   guidebook scrape and not Mountain Project.
3. Require route identity, grade and grade system, parent area, geometry or a
   source-published location, and a licence that permits reuse.
4. Pilot 10–20 routes in one area before widening. A route page or row must say
   what the source records and nothing more.
5. Keep route progress separate from summit progress.

Exit: at least one non-Tensleep route pilot is either published with a complete
source or explicitly rejected with the reason recorded.

## Workstream B — add place kinds only where climbing connects

The shared taxonomy already describes trails, camping, water and natural
landmarks. A type is not an admission decision. Recommended order:

| Kind | Recommendation | Required before a pilot |
|---|---|---|
| Scrambling and alpine objectives | **First candidate.** Closest to the existing product and brief. | Official route list or licensed guidebook; named objective, line or summit endpoint, access source, reviewer |
| Bouldering problems | **Second candidate, but defer until a licensed problem-level source exists.** | Stable problem identity, grade and system, parent area, geometry; no "every boulder" import |
| Ice and mixed routes | **Defer the route catalogue.** Keep area tags and editorial collections. | Seasonal route identity, defensible line, grade, no conditions promise |
| Trails, camping, water, natural landmarks | **Do not add general layers.** Represent an approach trail, campsite or water source as an access fact on an existing place page. | A climbing objective that needs it, a source and an access decision |

A future pilot follows `docs/discipline-ingestion.md`: source evaluation, staging,
identity, geometry, relationships, disciplines, access/sensitivity, automated
checks, human review, publication, monitoring. No direct candidate-to-published
edge.

## Workstream C — more lists

### C1. Publisher lists

Screen candidates against a fixed admission bar before doing any data work:

- a named publisher with a stable URL;
- a complete, ordered membership for a stated edition;
- explicit rules for variants, replacements and exclusions;
- a licence or permission that allows the membership to be stored;
- every member resolvable to a published objective, or a plan to publish the
  missing objective first;
- progress semantics that fit summit or route outcomes.

Candidate families to evaluate, not commitments: more regional peak lists,
country highpoints, Sierra/Cascade/Appalachian lists not yet covered, UK and
Irish lists beyond the current set, and scrambling or alpine challenges. A list
is not added just because its members already exist; the rules and edition must
be sourceable.

Exit per list: source review, membership import, version snapshot, tests, Data
page entry and a progress definition.

### C2. Discipline browsing

The five hand-picked discovery collections were removed on 1 December 2026.
They duplicated Discover's job and were the only reason `/lists` needed
discipline tabs. Discipline browsing now lives on Places: the climbing-spot tab
filters by the OpenBeta discipline totals each spot already carries, with the
counts scoped to the current search, country and hierarchy view. The publisher
list index was retired on 2 December 2026; each list record keeps its
`/lists/:slug` page and the old `/lists` URL redirects to `/progress`.

This is a filter over sourced location totals, not a second collection surface.
The counts are spots, not climbs, and one spot can carry several styles.

If editorial collections return, they need a surface of their own, a stated
selection rule and a reviewed date, with every entry resolving to a published
record. No ranking and no "best of" claim.

### C3. Personal lists and goals

The brief requires personal collections, goals and custom objectives. Today only
private saved lists exist.

1. Add an optional target date or goal state to a personal list.
2. Allow custom objectives that stay private and never enter the catalogue.
3. Keep public user lists out until moderation and privacy rules are designed.
4. Preserve publisher-list progress as a separate concept.

### C4. Experiences

The hand-curated layer is planned separately in
[experiences-plan.md](experiences-plan.md). It consumes published records; it
does not add places or lists.

## Prioritisation

Score each candidate on:

1. **Coverage gap** — a discipline or region a climber cannot currently discover.
2. **Source quality** — stable identity, licence, geometry and update cadence.
3. **Review cost** — records per reviewer-hour, ambiguity and sensitivity.
4. **Product fit** — a genuine climbing objective, not a generic POI.
5. **Demand evidence** — searches, saved lists, user requests.

Do not prioritise by raw record count. A 20-route licensed pilot that is correct
is worth more than 20,000 unreviewed points.

## Delivery phases and exit criteria

| Phase | Work | Exit |
|---|---|---|
| 0. Ledger | Counts by kind, source, country, mapped share, review state and known gaps on `/about/data` | The page states the current boundary without repeating the whole catalogue |
| 1. Quality | Fix spot hierarchy and links; verify cave suppression labels; confirm every published record has a page | No broken parents or dead pages; tests pass |
| 2. Summit review | Publish reviewed batches from the 350-candidate queue | Each batch has named reviewers and independent sources; queue counts update |
| 3. First new kind | Scrambling or alpine route pilot, 25–50 records | Published subset or a recorded rejection; no direct-to-published shortcut |
| 4. Route list | One licensed route inventory beyond Tensleep | 10–20 routes with grades and a list definition |
| 5. List expansion | One or two publisher lists | Complete membership, version snapshot, progress |
| 6. Personal lists | Goals, custom objectives, private-only behaviour | Export/import preserved; no public leakage |
| 7. Experiences | Three editorial pages from existing records | Admission tests and manual review pass |

Phases can overlap only where they do not share a source decision. Do not start a
new import while the previous layer's pages or ledger are incomplete.

## Guardrails

- No Mountain Project scraping or copied descriptions, photos, topos or comments.
- No invented coordinates, elevations, access status or descriptions.
- No auto-publication of a reviewed destination from a discovery source. The global summit index publishes source-stated identity facts with a source link; it makes no access or route claim.
- No empty tab, layer or category created from the taxonomy.
- No global completeness claim; the ledger states the gap.
- Sensitive records stay suppressed or coarse.
- No operational promises about access, weather, permits or conditions.
- Keep every existing peak slug, list membership, record and completion.

## Metrics

- Published records by kind, country and discipline.
- Share with source, licence, checked date and confidence.
- Share with a page, search entry and correct map behaviour.
- Mapped share and deliberate omissions.
- Broken source links and unresolved identities.
- Publisher lists with complete membership and version snapshots.
- Saves, logs and list starts per layer, used as demand evidence, not as a
  completeness score.

## Immediate next actions

1. Build the coverage ledger from the existing meta files and the catalogue.
2. Run the spot hierarchy/link quality pass.
3. Review the first 25 mountain candidates with independent sources.
4. Screen one publisher list and one licensed route inventory.
5. Review the next regional activity batch per activity against the generated base; keep the curated additions stable until a source passes the same online gate.
6. Publish the experiences plan decisions before writing any experience code.

## Decisions still needed

- Trails, water, wheels and via ferrata now have a 1,132-record curated layer
  plus a generated base; whether to grow it region by region is a product
  decision. Camping and natural-landmark layers remain out of scope. Use generic
  facilities as access facts, not records.
- Which discipline gets the first new route-level pilot: scrambling or bouldering.
- Whether country highpoints or another specific publisher list is the next list.
- Who reviews summit candidates and route inventories, and at what batch size.
- Whether public user lists and goals are part of this phase or a later one.
- The licence budget for guidebook or land-manager route data.
