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
lists, counts, map layers and detail routes.

## Current catalogue

The source snapshot holds **159,625 records** (83,842 admitted by the
deterministic source gate). The doability gate ships **8,785 places**:
**5,179 activity places, 3,513 climbing areas, 33 cave systems and 60 peak
activities**, plus 12 Tensleep route objectives. The other **75,859 records**
lack a positive doability source and are excluded from every shipped surface.
Their per-record reasons and evidence URLs are in
`data/poi-doability-prune-report.json`; the aggregate is in
`data/poi-doability-report.md`.

| Layer | Shipped | Source snapshot | What it is |
|---|---:|---:|---|
| Climbing areas | 3,513 | 51,534 admitted | OpenBeta locations with hierarchy, discipline totals and an exact source page. The gate kept only rows whose own Mountain Project area page, exact OpenBeta page or exact Wikipedia article actually names the area and confirms public access. 49,114 rows failed closed, overwhelmingly because they had no exact doability page (`no_doability_source`). |
| Caves | 33 systems | 502 audited systems | Public-access cave records across 57 countries, built from OpenStreetMap entrances and Wikidata show-cave evidence. All 33 have an official, operator or land-manager page confirming visitor access. 469 systems failed, including Russell Cave, because the access gate found no positive public-entry evidence. Caving uses this same set, not a copy. |
| Peak activities | 60 | 2,426 admitted | 23 publisher peak lists plus the Wikidata summit index. The 60 shipped records each have an exact summit page that confirms the objective; 2,366 failed, mostly with no doability source. 3,888 identity-only summits and 14 UIAA sub-summits with no coordinate stay out before the gate. |
| Mountain ranges | 5 | 291 | Derived browse groupings from the shipped peak activities; not independent boundaries. |
| Activity places | 5,179 | 29,089 admitted | 46 disciplines across eight map categories; 5,179 places have an official/operator/land-manager page that names the activity. 23,910 failed; cycling, air, water, snow and horse-riding carry most of the retained set. Caving is a view of the cave layer. |
| Trail lines | 1,407 | 1,407 | Clickable OpenStreetMap geometry for retained hiking, trail-running, mountain-biking and snow places. A line is not another POI record. |
| Route objectives | 12 | 12 | One editorial Tensleep Canyon list from a USFS inventory. |

Records rejected by the deterministic source gate or the doability gate are
retained for reproducibility in the source audit, but they do not appear in
search, category bundles, detail routes, map layers or any count surface. The
exact sources, licences, verification rules and known gaps are in
[DATA.md](DATA.md).

Trail lines are a separate geometry layer, not another place count: a capped
subset of hiking, trail-running, mountain-biking and snow places carries a
clickable OpenStreetMap line, including the Appalachian Trail as one 14-state
route. The four Adventure Projects trail sites and Mountain Project are outbound
planning searches; their Data API is deprecated and every endpoint is
credential-gated. No key is present in this build, so no record is copied from
them. A live access probe and a keyed collector are committed; they refuse to
substitute another dataset or to label a source-only record as verified.

The globe discloses one hierarchy as the camera closes: one combined cluster
of summits, crags, caves and activity places at world scale; the eight broad
action categories for the next two zoom steps at regional scale; then
individual points and labels at detail scale. Detail pages link to Wikipedia,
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
timestamp per record), `data/poi-doability-prune-report.json` (every removed
record with id, type, reason, evidence URL and timestamp),
`data/poi-doability-report.json`/`.md` (totals by type and failure reason), and
`public/data/verification.json` (the gate manifest). It then rebuilds the
gated activity payloads and runs `npm run verify:shipped`, which fails unless
every public activity chunk, climbing shard, cave system and peak matches the
manifest and every passing verdict has a source URL and timestamp. The manifest
is a visibility gate: a missing or unreadable manifest yields no records, not a
fallback to the source catalogue. Vite filters climbing/cave shards at build and
dev-serving time; the client loaders check the same manifest again.

Accepted URL checks are cached for seven days. A second run reuses those
verdicts instead of refetching; `--force` rechecks everything. The 7 December
2026 run used 1,027 live checks and 9,013 cache hits, then shipped 8,785
records. A weekly rerun made 0 live requests and 10,040 cache hits with the same
shipped count and a fresh report.

The scheduled job is:

```bash
npm run curate:weekly
```

It collects review-only activity candidates, re-runs the full doability check,
and only if verification succeeded rebuilds and validates the shipped payloads.
Search, metadata and source-check responses are cached, so an immediate rerun
makes 0 network phases. It is idempotent and never publishes a candidate.
`npm run verify:doability-exposure` prints the source-versus-shipped counts and
unverified examples with their failure reasons. The schedule is
`.github/workflows/curation.yml` (Monday 05:23 UTC).

The same 7 December run removed 75,859 records, almost all for
`no_doability_source`: 48,713 climbing rows, 20,332 activity places, 2,176
peaks and 361 caves. The rest failed on an unreachable, dead, blocked,
social-only, identity-only or mismatched source. The per-record evidence URLs
and timestamps are in `data/poi-doability-prune-report.json`. Peak sources must
also pass a page-title identity check, so a shared park or massif page cannot
verify a different peak. The 3,888 identity-only summits never enter the
peak-activity layer.

## Publishing and validating the dataset

`npm run publish:pois` regenerates and validates the shipped payloads end to end:

1. apply the climbing admission and cave access audits to the committed source
   snapshots;
2. rebuild the eight activity bundles and the catalogue-wide verdicts;
3. apply the doability manifest to the activity payloads, then validate only
   the records that the app can ship and write `data/poi-publish-report.json`;
4. run `verify:shipped` and fail unless every shipped record matches a passing
   verdict with a source URL and timestamp.

The run is offline, deterministic and has no manual JSON step. It fails with a
non-zero exit and the offending ids if any shipped record has no id or name, an
unknown activity type, a missing or out-of-range coordinate, a duplicate
identity, or no resolvable source citation. A record that cannot be placed is
not shipped: the 14 UIAA sub-summits whose publisher list gives no coordinate
stay out of the peak catalogue and are counted as rejected. Three OpenBeta
hierarchy containers have no coordinate of their own; they are browse nodes
with published children and are counted separately rather than presented as
destinations.

`data/poi-publish-report.json` is machine-readable. It records, for each source,
`fetched`, `accepted`, `rejected` and the rejection reasons, alongside the
citation counts, the excluded records and every validation failure. Those counts
are yields, not targets: a source that cannot supply a citable record keeps its
rejected count. Every shipped record cites an exact page. The 3,513 shipped
climbing rows each have a Mountain Project area id, an exact OpenBeta area page
or an exact Wikipedia article; the 5,179 shipped activity places and 60 peaks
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
- **Places** — climbing areas, caves, peak activities and the eight map categories:
  Climbing, Mountains & Trails, Caving, Paddling, Water, Cycling & Riding,
  Snow & Ice and Air.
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
- [DATA.md](DATA.md) — every dataset, source, licence, field, verification rule,
  count, refresh cadence and known reliability question.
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
