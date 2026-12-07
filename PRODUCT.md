# Terrane product direction

Terrane is a global discovery surface for climbing and the outdoor activities
that connect to it. The catalogue is deliberately evidence-tiered: every
published record is source-linked and carries an evidence tier, and only records
that pass the live exact doability check are counted as verified. The climbing
layer also keeps a labelled source-only directory tier; those rows are never
counted as verified.

Current catalogue: **88,121 published records** from **160,016 source records**.
That is 51,534 climbing locations, 502 public-access cave systems, 6,314 summit
objectives, 682 derived mountain ranges and 29,089 activity places. The map
renders **87,439 locations**; 8,049 are doability-verified and the rest carry
their source evidence without a verified claim. Counts, sources and verification
rules live in [DATA.md](DATA.md); this file explains what the product is for and
what we deliberately do not build.

## The core loop

1. **Discover** a place or objective worth pursuing.
2. **Organise** it into saved lists for a future plan.
3. **Plan** the visit with the source-linked access and planning links.

The globe is the way in; discovery is the through-line. A place page should
answer “what is this, where is it, what can I do there, and where did that claim
come from?” It should not pretend to be a route guide, a conditions report or a
booking engine.

## Product rules

- **Evidence-tiered base first.** For a destination page, a raw map feature is
  not enough: identity, a usable coordinate, an activity claim and a named
  source are the minimum. The climbing source-only directory tier and unplaced
  records carry those gaps explicitly and are never called verified.
  Records that fail are quarantined, not deleted, so the decision is
  reproducible.
- **No generic outdoor directory.** No parking, lodges, rental desks, shops,
  tour products, campsites or unnamed rocks. A facility can be an access fact on
  a place page; it is not a place record.
- **Points are destinations, not surveyed trailheads.** Coordinates locate the
  place. They are not a route line, a put-in, a parking spot or a safety claim.
- **Unknown stays unknown.** Never invent elevation, prominence, access,
  difficulty, opening status or a description to make a page look complete.
- **One place, one page.** A trail system and its trailhead are separate places;
  a peak and its summit objective are one canonical page.
- **Multiple activities per place.** A long trail can be hiking and backpacking;
  a river can be kayaking and whitewater. Categories are filters, not a forced
  single label.
- **OpenStreetMap is audit evidence, not the outbound guide.** The OSM element
  stays in the record for re-checking; the page links a specialist, official or
  encyclopaedic destination instead.
- **No fallback photography.** A place with no source-stated photograph shows no
  photograph. Category-tab photographs are editorial and never substitute for a
  place image.
- **Human gate for community candidates.** Automated collection may stage,
  check and rank discovery candidates, and generated catalogue rows are
  admitted by the documented source gate. A named moderator approves a
  community candidate and then publishes it in a separate action.

## Three related concepts

### Place

A geographical destination: a mountain range, massif, valley, climbing area,
crag, bouldering area, cave system, lake, river, trail system or ski area.
Identity is a stable slug; aliases stay on the same record. A place carries a
country, region, point or explicit unknown, a parent where the source publishes
one, and source-linked facts.

### Objective

A specific thing a person pursues: a summit, a route, a boulder problem or a
cave trip. Every peak is projected as a summit objective but keeps one canonical
`/peaks/:slug` page. Objectives inherit a parent place and carry only facts the
source publishes.

### Activity

What a place supports: hiking, climbing, paddling, caving, cycling, snow sports
or another sourced discipline. Activities are filters across the place
catalogue, not a personal log. Legacy account records remain in storage but are
not a product surface.

## Shipped surfaces

- `/` — globe, Discover search and nearby suggestions.
- `/climbing` — climbing areas with style, evidence, country and hierarchy filters.
- `/summits` — sourced summit objectives and publisher-list filters.
- `/caves` — 502 public-access cave records with entrance and access evidence.
- `/activities/climbing`, `/activities/mountains-trails`, `/activities/caving`,
  `/activities/paddling`, `/activities/water`, `/activities/cycling-riding`,
  `/activities/snow-ice`, `/activities/air` — the eight outdoor-place
  categories.
- `/places/:slug`, `/peaks/:slug`, `/caves/:slug`, `/activities/:slug` — place,
  summit, cave and activity detail pages.
- `/collections` — private saved lists; `/settings` — profile, security and
  account controls.
- `/about/data` — the public data summary; `/moderation` — the review queue.

There is no generic “Activities” tab. Climbing, Mountains & Trails, Caving,
Paddling, Water, Cycling & Riding, Snow & Ice and Air are first-class Places
categories beside climbing areas, caves and summits. The taxonomy has 46
disciplines; 44 currently have published places.

## Current coverage, honestly

| Layer | Published | Status |
|---|---:|---|
| Climbing areas | 51,534 | OpenBeta locations; 2,783 doability-verified, 626 independently verified (466 with recorded climbs and 160 verified containers), 47,330 with recorded climb evidence, 180 hierarchy containers and 4,024 source-only. 1,093 quarantined, including 38 duplicate identities. |
| Caves | 502 systems / 554 entrances | 57 countries; 39 show caves, 459 other public-access caves plus 4 guided caving records, each in one primary caving discipline. Deterministic identity plus public-access evidence; 70,776 systems suppressed, mostly for no access evidence. 33 systems are doability-verified. |
| Summits | 6,314 | 23 publisher lists plus a 4,853-record Wikidata index; 682 derived ranges. 63 are doability-verified; the rest are source-only. 14 UIAA sub-summits with no published coordinate are excluded and counted as rejected. |
| Activity places | 29,089 | 34 recorded activity IDs across 46 disciplines (44 populated), 141 countries; 1,132 hand-reviewed and 27,957 generated records; 862 independent-source and 28,227 source-tagged (OpenStreetMap) places; 47 with human-written area summaries. Caving is a view of the cave layer (39 show caves, 459 other public-access caves, 4 guided caving records), not a duplicate set. |
| Trail lines | 1,407 | Clickable OpenStreetMap geometry for published hiking, trail-running, mountain-biking and snow places, plus the 14-state Appalachian Trail as one route. Lines are not extra POIs; 20 selected OSM elements had no drawable geometry. |
| Tensleep routes | 12 | One sourced editorial route list; not a route catalogue. |

The climbing layer is the clearest example of the intended compromise: publish
the broad source index so discovery is useful, label source-only records plainly,
and reserve “verified” for the smaller independently checked tier. The goal is
not 50,000 records dressed as verified facts; it is a broad, honestly labelled
base with an explicit confidence ladder.

Trail lines follow the same rule. The point remains the published place; the
line is OpenStreetMap evidence for where that trail goes, simplified for the
map and labelled with only the difficulty the source records. A route that
crosses many states stays one line rather than becoming a chain of duplicate
POIs. The Adventure Projects sites are planning destinations and
credential-gated APIs: the documented endpoints return 403 without a key, no
key is held in this build, and Terrane links out to their own search rather
than copying anything. A committed collector can ingest API returns once a
valid source key is supplied.

The map hierarchy is deliberate: one combined cluster at world scale, the eight
broad categories for two zoom steps at regional scale, then individual points
and labels. Detail pages carry outbound links to Wikipedia,
Mountain Project and Recreation.gov where applicable, so a record is a starting
point for the reader's own planning rather than a dead end.

## Candidate and publication pipeline

The discovery pipeline is separate from the public catalogue.

1. **Collect** candidates from an approved source. Record the source URL,
   licence, coordinate, country and any source-stated activity.
2. **Normalise** names, coordinates and identity. Reject generic names,
   facilities, settlements and malformed rows.
3. **Check** the live source and require evidence that the place and activity
   exist. A candidate that cannot resolve its source stays rejected.
4. **Deduplicate** against published records and other candidates using stable
   identity, name and distance. Same-named features in different places are not
   duplicates.
5. **Stage** the survivor privately with checks, score and lineage. Nothing is
   searchable or public.
6. **Review** by a named moderator. The reviewer sees the evidence, the checks
   and the rejection history.
7. **Approve**, then **publish** in a separate action. The public projection is
   rebuilt from accepted rows; the candidate retains its audit trail.

The weekly curation workflow runs steps 1–5, rechecks live doability and then
runs `npm run publish:pois`. That last step regenerates the client payloads from
the committed source snapshot and fails if any shipped record breaks the
validator. It republishes generated catalogue data; it never approves a staged
candidate, and it never invents a record to fill a count. The manual refresh
workflow is the only path that changes a committed source snapshot, and it
still runs the full audits and tests before committing.

## Experiences

Experiences are curated routes through published places: a weekend of climbs, a
trail-and-water day, a cave trip or a multi-day objective. They are not a new
place layer and they never invent access or conditions.

An experience needs:

- a stated theme and a real sequence of published records;
- a named curator and a reviewed date;
- source links for every factual claim;
- a clear distinction between editorial suggestion and source-backed place data;
- a “check current access and conditions” warning;
- no generated pages, no auto-published itineraries and no ranking claims.

The first pilot should be three hand-written experiences using existing records.
Do not build an experience index, recommendation engine or booking flow until the
place catalogue and review queue are trustworthy enough to support it. The
Appalachian Trail route page is the first route-shaped record: it proves the
single-line, multi-state model without pretending to be a curated experience.

## Future disciplines and activities

Via ferrata, kayaking and the Water disciplines already ship inside the eight
categories. The same admission contract applies to any future layer:

- approved source and licence;
- specific identity, not a feature class;
- usable coordinate or explicit unknown;
- source-supported disciplines and activity;
- access and sensitivity decision;
- one-sentence description that is Terrane’s own text;
- at least one non-OSM outbound planning link;
- a page, a search entry and a map behaviour that do not overclaim;
- a reviewer and a freshness state.

Scrambling and alpine objectives are the closest next climbing additions. A
route-level catalogue is deferred until a licensed inventory exists; Mountain
Project is linked, never scraped. Camping, natural landmarks and general
facilities stay out unless they are a sourced access fact on an existing place.

## Architecture

- React + TypeScript SPA, Vite, MapLibre.
- Peak and list data are compiled from `src/data/catalogue.ts`.
- Climbing, cave, summit-index and activity snapshots are generated JSON
  shards; the client loads only the published set.
- D1 stores accounts, saved lists, contributions, candidate staging and
  published community places. Passkeys are the account primitive.
- The public catalogue and private saved lists are separate: saving a place
  never changes catalogue facts or public data.

The full source and field map is in [DATA.md](DATA.md); deployment and account
operations are in [OPERATIONS.md](OPERATIONS.md).

## Priorities

1. **Trust the published base.** Fix broken hierarchy and source links, keep
   quarantines out of search and bundles, and make every count reproducible.
2. **Improve the verified tier without hiding the source-only tier.** Grow the
   626 independently verified climbing records and the curated activity set;
   do not relabel an OpenBeta row as verified.
3. **Make weekly curation useful.** Review the candidate artifacts, accept a
   small number by hand and record why the rest were rejected.
4. **Complete the place pages.** Every published record needs a useful page,
   source links and a visible confidence label.
5. **Then experiences.** Curate a few real itineraries from published records
   before adding any generated experience surface.

Do not measure progress by raw record count alone. Measure published records
with a page and source, the verified share, broken-source rate, quarantine
reasons, review throughput and whether people save what they discover.

## Open product decisions

- How much of the 51,534-record OpenBeta layer should remain public while only
  626 are independently verified?
- Which next activity or discipline gets a reviewed pilot: scrambling, alpine
  routes, via ferrata coverage or a regional water layer?
- Who reviews weekly activity and mountain candidates, and at what batch size?
- Should public user lists and goals ship before experiences, or remain private?
- Which source and licence budget is acceptable for route-level data?
- Is production published before a cross-discipline validation cohort uses it?

These are owner decisions. The implementation defaults in this repository are
the conservative ones: publish sourced identity, label confidence, quarantine
failure and keep the human gate.
