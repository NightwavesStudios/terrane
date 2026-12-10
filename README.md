# Terrane

A quiet way into climbing and outdoor places: a blue-hour globe, sourced
climbing areas, public-access caves, peak activities and activity places, with
private saved lists for planning what comes next.

Terrane is a discovery product, not a route guidebook, a personal logbook or a
generic outdoor POI directory. Every **shipped** record has a positive,
machine-recorded doability verdict: an exact public source that names the place
and shows that the activity or visit is possible, with no closure or no-access
signal. Records without that evidence are not rendered at all, and a bare
dataset id is never accepted as a citation. Uncertainty is not labelled as a
place any more; it is retained only in the audit trail and removed from search,
counts, map layers and detail routes.

## Current catalogue

The source snapshot holds **159,625 records** (83,842 admitted by the
deterministic source gate). The doability gate ships **34,250 places**:
**5,189 activity places, 28,966 climbing areas, 33 cave systems and 62 peak
activities**, plus 12 Tensleep route objectives. The climbing layer grew on
10 December 2026: 7,155 sub-areas merged into their parent crags, 15,508
climbing rows recovered on exact Mountain Project area evidence, and the
OSM-only tier now ships. See [docs/climbing-data.md](docs/climbing-data.md). The other **62,018 records**
lack a positive doability source and are excluded from every shipped surface.
Their per-record reasons and evidence URLs are in
`data/poi-doability-prune-report.json`; the aggregate is in
`data/poi-doability-report.md`.

| Layer | Shipped | Source snapshot | What it is |
|---|---:|---:|---|
| Climbing areas | 28,966 | 56,578 audited | OpenBeta locations with hierarchy, discipline totals and an exact source page. 7,155 sub-area rows are folded into their parent crag. 15,508 rows were recovered on an exact Mountain Project area id and slug from the published area sitemap; 12,191 stay held back because they have no Mountain Project id (11,492), a slug that names another place (385) or an id without a slug (314). OSM-only rows ship with their badge, including the 360 map points with no live access verdict. Sections keep their page but have no map point: the hierarchy fold and the near-duplicate merge give each crag one point and add its sections' styles to it. 8,839 map-point rows ship; 8,806 are drawn (33 have only a whole-degree coordinate). The International Mountain Project directory adds 28 source-only rows in its first batch; the final hierarchy pass folds 27 of them into the Dolomites and keeps one family point. |
| Caves | 33 systems | 502 audited systems | Public-access cave records across 57 countries, built from OpenStreetMap entrances and Wikidata show-cave evidence. All 33 have an official, operator or land-manager page confirming visitor access. 469 systems failed, including Russell Cave, because the access gate found no positive public-entry evidence. Caving uses this same set, not a copy. |
| Peak activities | 62 | 2,426 admitted | 23 publisher summit rosters plus the Wikidata summit index. The 62 shipped records each have an exact summit page that confirms the objective; 2,364 failed, mostly with no doability source. 3,888 identity-only summits and 14 UIAA sub-summits with no coordinate stay out before the gate. |
| Mountain ranges | 5 | 291 | Derived browse groupings from the shipped peak activities; not independent boundaries. |
| Activity places | 5,189 | 29,089 admitted | 34 filter disciplines across seven map categories; 5,189 places have an official/operator/land-manager page that names the activity. 23,900 failed; cycling, air, water, snow and horse-riding carry most of the retained set. Caving is a view of the cave layer. |
| Trail lines | 1,407 | 1,407 | Clickable OpenStreetMap geometry for retained hiking, trail-running, mountain-biking and snow places. A line is not another POI record. |
| Route objectives | 12 | 12 | One editorial Tensleep Canyon selection from a USFS inventory. |

Records rejected by the deterministic source gate or the doability gate are
retained for reproducibility in the source audit, but they do not appear in
search, category bundles, detail routes, map layers or any count surface. The
exact sources, licences, verification rules and known gaps are in
[docs/data-provenance.md](docs/data-provenance.md).

Trail lines are a separate geometry layer, not another place count: a capped
subset of hiking, trail-running, mountain-biking and snow places carries a
clickable OpenStreetMap line, including the Appalachian Trail as one 14-state
route. The four Adventure Projects trail sites and Mountain Project are outbound
planning searches; their Data API is deprecated and every endpoint is
credential-gated. No key is present in this build, so no record is copied from
them. A live access probe and a keyed collector are committed; they refuse to
substitute another dataset or to label a source-only record as verified.

The globe groups places by one rule at every zoom. Every summit, crag, cave,
ferrata, alpine objective and activity place is one clustered source, so a
numbered group counts all the places under its circle and shows a pie of the
categories inside it; everywhere else a place is its own dot. Labels appear as
the camera closes. Detail pages link to Wikipedia,
Mountain Project and Recreation.gov (for U.S. records) where applicable, in
addition to the matching Adventure Projects search.

## Doability verification

A POI ships only after the full verifier finds a live, exact source for it.
There is no manual exclusion list and no source-only visibility tier. Run the
whole catalogue check with:

```bash
npm run verify:doability
```

The predicate is per record type. Climbing rows need their own exact Mountain
Project/OpenBeta area page or a verified exact Wikipedia article with access
information. Activity places need an official, operator or land-manager page
that names the activity. Caves need an official/operator page confirming that a
visitor can enter. Peaks need an exact summit page whose title matches the peak
and confirms the objective. The registry accepts government and land-manager
pages, exact Recreation.gov listings, exact specialist records and exact
operator/destination sites. Wikipedia, Wikidata, OpenStreetMap, search URLs and
client-rendered shells are identity evidence only; they never verify
doability. Adventure Projects pages are checked as outbound links only and are
never scraped.

The run writes `data/poi-doability-verdicts.json` (one verdict, source URL and
timestamp per record; an ignored working artifact),
`data/poi-doability-evidence.json` (the committed, compact evidence map for
exactly the shipped records), `data/poi-doability-prune-report.json` (every
removed record with id, type, reason, evidence URL and timestamp),
`data/poi-doability-report.json`/`.md` (totals by type and failure reason), and
`public/data/verification.json` (the gate manifest). It then rebuilds the
gated activity payloads and runs `npm run verify:shipped`, which fails unless
every public activity chunk, climbing shard, cave system and peak matches the
manifest and every shipped key has a committed evidence row with a source URL
and timestamp.
 The manifest
is a visibility gate: a missing or unreadable manifest yields no records, not a
fallback to the source catalogue. Vite filters climbing/cave shards at build and
dev-serving time; the client loaders check the same manifest again.

Accepted URL checks are cached for seven days. A second run reuses those
verdicts instead of refetching; `--force` rechecks everything. On a cold
checkout the verifier seeds the URL cache from the committed evidence for
already-shipped records, so only unverified candidates need live checks and a
transient rate limit cannot silently shrink the gate. The 8 December 2026
recheck evaluated 84,644 records and shipped 22,626. It made 5,196 live URL
checks and reused 19,824 cached checks; the 1,681 added climbing areas had all
been rejected as `source_blocked` on the previous run. A cache-warm weekly
rerun makes 0 live requests and reuses all 25,020 checks with the same shipped
count and a fresh report.

The scheduled job is:

```bash
npm run curate:weekly
```

It collects review-only activity candidates, re-runs the full doability check,
and only if verification succeeded rebuilds and validates the shipped payloads.
Search, metadata and source-check responses are cached, so an immediate rerun
makes 0 network phases. It is idempotent and never auto-approves a review-only
candidate. `npm run verify:doability-exposure` prints the source-versus-shipped
counts and unverified examples with their failure reasons. The schedule is
`.github/workflows/curation.yml` (Monday 05:23 UTC). It restores the doability
cache, commits the verified client gate and gated activity payloads when they
change, uploads the reports and opens a review or failure issue. If a
previously shipped record becomes unverified only because its source is
rate-limited or unreachable, the workflow fails before committing and leaves
the previous gate in place; dead or no-longer-doable records prune normally.

The same 8 December run removed 62,018 records: 33,746 had no eligible source,
22,856 recorded-climb rows fell below the five-climb expansion threshold, 1,608
were rate-limited or blocked, 1,962 had no accepted page, 1,211 were dead and
400 were unreachable; the rest failed on a non-doability, social-only,
identity-only, name-mismatch, search-only or server error. The per-record evidence URLs
and timestamps are in `data/poi-doability-prune-report.json`. Peak sources must
also pass a page-title identity check, so a shared park or massif page cannot
verify a different peak. The 3,888 identity-only summits never enter the
peak-activity layer.

## Publishing and validating the dataset

`npm run publish:pois` regenerates and validates the shipped payloads end to end:

1. apply the climbing admission and cave access audits to the committed source
   snapshots;
2. rebuild the seven activity bundles and the catalogue-wide verdicts;
3. apply the doability manifest to the activity payloads, then validate only
   the records that the app can ship and write `data/poi-publish-report.json`;
4. run `verify:shipped` and fail unless every shipped record matches a passing
   verdict with a source URL and timestamp.

The run is offline, deterministic and has no manual JSON step. It fails with a
non-zero exit and the offending ids if any shipped record has no id or name, an
unknown activity type, a missing or out-of-range coordinate, a duplicate
identity, or no resolvable source citation. A record that cannot be placed is
not shipped: the 14 UIAA sub-summits whose publisher roster gives no coordinate
stay out of the peak catalogue and are counted as rejected. Three OpenBeta
hierarchy containers have no coordinate of their own; they are browse nodes
with published children and are counted separately rather than presented as
destinations.

`data/poi-publish-report.json` is machine-readable. It records, for each source,
`fetched`, `accepted`, `rejected` and the rejection reasons, alongside the
citation counts, the excluded records and every validation failure. Those counts
are yields, not targets: a source that cannot supply a citable record keeps its
rejected count. Every shipped record cites an exact page. The 17,342 shipped
climbing rows each have a Mountain Project area id, an exact OpenBeta area page
or an exact Wikipedia article; the 5,189 shipped activity places and 62 peaks
have exact source pages too. A row with no exact page is quarantined, not
shipped under a bare dataset id.

The weekly job runs collection, the live doability check, then this publish
step:

```bash
npm run curate:weekly      # collect + live doability + publish validation
npm run publish:pois       # regenerate and validate only
npm run validate:published # validate the current payloads only
```

Schedule `curate:weekly` once a week from your scheduler or run it by hand. The
collection step stages review material only; it never admits a candidate by
itself. Counts move only when a source yields a record that passes the same
validator the app relies on.

## What ships

- **Explore** — globe, Discover search, location-aware nearby suggestions, and
  separate climbing, cave and peak-activity layers with select-all and
  unselect-all controls.
- **Places** — climbing areas, caves, peak activities and the seven map
  categories: Climbing, Mountains & Trails, Caving, Water, Cycling & Riding,
  Snow & Ice and Air Sports.
- **Place pages** — identity, location, source evidence, confidence, access
  caveat and outbound planning links. OpenStreetMap stays an audit source, never
  the destination link.
- **Saved lists** — passkey account, private collections of places and
  objectives, and account deletion.
- **Moderation** — CC0 community place submissions and a private candidate
  queue. Candidates never become public without a moderator approval and a
  separate publish action.

## Product rules

- For a destination page, a raw map feature is not enough: identity, a usable
  coordinate, an activity claim and a named source are required. Source-only
  climbing rows and unplaced records are labelled exceptions.
- No lodges, rental desks, car parks, tour products, shops or unnamed features.
- Unknown fields stay unknown; no invented access, grade, elevation or
  description.
- A place with no source-stated photograph shows no photograph. Category-tab
  photography is editorial and never a place fallback.
- Automated collection may stage discovery candidates; only a human publishes a
  community place. Generated catalogue rows are admitted by the documented
  source gate and carry their evidence tier.
- Counts are allowed to be incomplete, but they must be honest about what they
  count and what they do not.

## Quick start

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3001 --strictPort
npm test
npm run build
```

Node 20+ is required. Vite serves the SPA; MapLibre loads the blue-hour
OpenFreeMap style and Mapzen terrarium terrain. Local Vite has no D1 binding, so
test accounts on the Sites preview.

## Documentation

- [POI-GUIDELINES.md](POI-GUIDELINES.md) — the definitive admission test: what
  makes the cut, what is a legal/access rejection, and how aliases and nearby
  features are grouped without destroying distinct places.
- [PAGE-GUIDELINES.md](PAGE-GUIDELINES.md) — the required page anatomy: image,
  activity/location facts, human-written area copy, actions and a compact
  source footer, with no provenance/access tabs.
- [DATA.md](DATA.md) — which data tree holds what, and the rule that generated
  trees are never edited by hand.
- [docs/data-provenance.md](docs/data-provenance.md) — every dataset, source,
  licence, field, verification rule, count, refresh cadence and known
  reliability question.
- [PRODUCT.md](PRODUCT.md) — mission, place/objective/activity model, surfaces,
  candidate pipeline, experiences and the ordered roadmap.
- [OPERATIONS.md](OPERATIONS.md) — local setup, deployment, accounts and D1,
  the four workflows, manual refresh runbooks, quality gates and recovery.

## Deployment

- **Preview (canonical):** `https://terrane-record-qvlmth-preview.freebuff.site`
  — Sites Worker, D1 and passkey API.
- **Production:** `https://terrane-record-qvlmth.freebuff.site` — not published;
  starts with an empty D1 database.
- **Vercel mirror:** `https://terrane-r2d2.vercel.app` — static SPA only; no
  `/api/*` backend, so accounts do not work there.

See [OPERATIONS.md](OPERATIONS.md) before deploying or changing data.
