# Terrane product direction

Terrane is a global discovery surface for climbing and the high places that
connect to it: crags, via ferrata routes, alpine objectives and summits. The
catalogue is fail-closed: every shipped record has a positive, machine-recorded
doability verdict with an exact source URL and check timestamp. A record without
that evidence is not published, counted, mapped or searchable.

Current catalogue: **17,977 places**. That is 28,966 published climbing rows
drawn as **11,663 climbing places** on the globe (9,182 crag markers, 2,018 via
ferrata routes and 463 alpine objectives) and **6,314 summit pages**. Of the
summit pages, 62 are verified peak activities, 2,364 are peak activities kept
with a source record and 3,888 are identity-only summit records. Counts, sources
and rules live in [docs/data-provenance.md](docs/data-provenance.md); this file
explains what the product is for and what we deliberately do not build.

The activity catalogue (mountains and trails, caving, water, cycling, snow and
ice, air sports), the cave catalogue and the trail lines were removed from
`main` on 10 December 2026. That data is old and will be replaced later. It is
preserved on the branch `backup/activity-data-2026-12-10`.

## The core loop

1. **Discover** a crag, a route line or a summit worth pursuing.
2. **Organise** it into saved lists for a future plan.
3. **Plan** the visit with the source-linked access and planning links.

The globe is the way in; discovery is the through-line. A place page should
answer “what is this, where is it, what can I do there, and where did that claim
come from?” It should not pretend to be a route guide, a conditions report or a
booking engine.

## Product rules

- **Evidence-gated base first.** For a destination page, a raw map feature is
  not enough: identity, a usable coordinate, an activity claim and a positive
  exact source are the minimum.
- **No generic outdoor directory.** No parking, lodges, rental desks, shops,
  tour products, campsites or unnamed rocks. A facility can be an access fact on
  a place page; it is not a place record.
- **Points are destinations, not surveyed trailheads.** Coordinates locate the
  place. They are not a route line, a parking spot or a safety claim.
- **Unknown stays unknown.** Never invent elevation, prominence, access,
  difficulty, opening status or a description to make a page look complete.
- **One place, one page.** A crag and its sections are one map point; a peak and
  its summit objective are one canonical page.
- **OpenStreetMap is audit evidence, not the outbound guide.** The OSM element
  stays in the record for re-checking; the page links a specialist, official or
  encyclopaedic destination instead.
- **No fallback photography.** A place with no source-stated photograph shows no
  photograph. Category-tab photographs are editorial and never substitute for a
  place image.
- **Human gate for community candidates.** Automated collection may stage,
  check and rank discovery candidates. A named moderator approves a community
  candidate and then publishes it in a separate action.

## Two related concepts

### Place

A climbing place: a crag, a bouldering area, a via ferrata route or an alpine
objective. Identity is a stable slug; aliases stay on the same record. A place
carries a country, a region where the source has one, a point and source-linked
facts. A crag can also be an area with child crags and sections; the hierarchy
stays, and only one row per crag becomes a map point.

### Summit

A summit is a place. A published peak record is a **peak activity**: a named
summit plus at least one ascent activity a person can pursue there (hike,
scramble, mountaineering or peak bagging). Every peak keeps one canonical
`/peaks/:slug` page. The catalogue does not publish bare mountain identities
without saying so: a record with no ascent source is labelled identity-only.

## Shipped surfaces

- `/` — globe, Discover search and nearby suggestions.
- `/climbing` — climbing areas with style, evidence, country and hierarchy
  filters.
- `/summits` — published summit pages with activity and range filters.
- `/places/:slug`, `/peaks/:slug`, `/ferrata/:slug`, `/alpine/:slug` — crag,
  summit, via ferrata and alpine detail pages.
- `/areas/:slug` — mountain range groupings derived from published peaks.
- `/collections` — private saved lists; `/settings` — profile, security and
  account controls.
- `/about/data` — the public data summary; `/moderation` — the review queue.

Retired URLs (`/caves`, `/activities/*`, `/trails/*`) redirect to `/climbing`.
The old Experiences placeholder is retired with them.

## Current coverage, honestly

| Layer | Shipped | Status |
|---|---:|---|
| Climbing areas | 28,966 rows | OpenBeta locations whose own exact Mountain Project/OpenBeta page or exact Wikipedia article confirms public access. 9,182 own a map point; 9,182 are drawn. Sections keep a page and add their styles to the crag. |
| Via ferrata | 2,018 routes | OpenStreetMap protected lines plus the SAT Trentino register, each with evidence and a point. |
| Alpine objectives | 463 | A mountain or wall with a documented first ascent and a source page. |
| Peaks | 62 verified activities | A named summit plus an exact summit page confirming the objective. 2,364 further peak activities keep their source record, and 3,888 identity-only summit pages stay labelled. 5 derived ranges. |
| Tensleep routes | 12 | One sourced editorial selection; not a route catalogue. |

The climbing layer is the clearest example of the gate: the broad source index
is kept for audit and rescanning, but only rows with their own positive access
page ship. The goal is not 50,000 records dressed as verified facts; it is a
smaller base where every visible record can be defended from its own source.

The map has one grouping rule at every zoom. Every climbing place and summit
lives in one clustered source, so a numbered group counts every place under its
circle whatever family or tier it belongs to, and it is drawn as a pie of the
categories inside it. A place outside every group is its own dot. No place waits
for a later zoom: the split is the clustering radius, not a zoom band, and a
single place draws at one constant size at every zoom. Detail pages carry
outbound links to Wikipedia,
Mountain Project and Recreation.gov where applicable, so a record is a starting
point for the reader's own planning rather than a dead end.

The first click on a place marker never opens its page. It moves the camera to
the place and opens the place card, or only moves the camera where no card
exists. A second click on that same marker, or the link on the card, opens the
page. A click never pulls the camera out.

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

The manual climbing refresh is the only path that changes a committed climbing
source snapshot, and it still runs the full audits and tests before committing.

## Future climbing work

The same admission contract applies to any future climbing layer:

- approved source and licence;
- specific identity, not a feature class;
- usable coordinate or explicit unknown;
- source-supported disciplines and activity;
- access and sensitivity decision;
- one-sentence description that is Terrane's own text;
- at least one non-OSM outbound planning link;
- a page, a search entry and a map behaviour that do not overclaim;
- a reviewer and a freshness state.

A route-level catalogue is deferred until a licensed inventory exists; Mountain
Project is linked, never scraped. Camping, natural landmarks and general
facilities stay out unless they are a sourced access fact on an existing place.

## Architecture

- React + TypeScript SPA, Vite, MapLibre.
- Peak data is compiled from `src/data/catalogue.ts`.
- Climbing, via ferrata, alpine and summit-index snapshots are generated JSON
  shards; the client loads only the published set.
- D1 stores accounts, saved lists, contributions, candidate staging and
  published community places. Passkeys are the account primitive.
- The public catalogue and private saved lists are separate: saving a place
  never changes catalogue facts or public data.

The full source and field map is in
[docs/data-provenance.md](docs/data-provenance.md); deployment and account
operations are in [OPERATIONS.md](OPERATIONS.md).

## Priorities

1. **Trust the published base.** Fix broken hierarchy and source links, keep
   quarantines out of search, and make every count reproducible.
2. **Grow the shipped climbing set with evidence.** Find positive access pages
   for more of the source catalogue; never relabel an OpenBeta or Wikipedia
   identity row as doable without that page.
3. **Complete the place pages.** Every published record needs a useful page,
   source links and a visible confidence label.
4. **Then plan layers.** Saved lists and planning links first; a route catalogue
   only with a licensed inventory.

Do not measure progress by raw record count alone. Measure published records
with a page and source, the verified share, broken-source rate, quarantine
reasons and whether people save what they discover.

## Open product decisions

- How much of the climbing source layer should remain public while a smaller set
  is independently verified?
- Which next climbing layer gets a reviewed pilot: route-level data, more via
  ferrata coverage or a regional alpine set?
- Who reviews climbing and mountain candidates, and at what batch size?
- Should public user lists ship before any planning layer, or remain private?
- Which source and licence budget is acceptable for route-level data?
- Is production published before a validation cohort uses it?

These are owner decisions. The implementation defaults in this repository are
the conservative ones: publish sourced identity, label confidence, quarantine
failure and keep the human gate.
