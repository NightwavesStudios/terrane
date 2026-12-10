# Terrane operations

This is the runbook for running Terrane, refreshing its data and responding when
a check fails. It replaces the old separate runbook, data-refresh, POI-workflow
and sync-workflow notes. Data trees are in
[DATA.md](DATA.md); data facts and verification rules are in
[docs/data-provenance.md](docs/data-provenance.md); product direction is in
[PRODUCT.md](PRODUCT.md).

## Local

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3001 --strictPort
npm test
npx tsc -b
npm run build
```

Node 20+ is required. Vite serves the SPA; MapLibre loads the blue-hour
OpenFreeMap style and Mapzen terrarium terrain. The first render can take a few
seconds.

Local Vite has no D1 binding. Guest browsing, the catalogue and the private
record UI work; `/api/me` is signed out and account creation returns 503. Test
account flows on the deployed Site preview. Set `TERRANE_MODERATOR_EMAILS` in the
local shell to test moderation; the deployed Worker reads `MODERATOR_EMAILS`.

## Deployment

`npm run build` typechecks, builds the SPA and bundles the Sites Worker into
`dist-worker/index.js`. `freebuff.deploy.json` is the deploy manifest; `dist` and
`dist-worker` are generated, not committed.

- **Site:** Terrane Record (`69992688-02bb-4bdc-925a-a27ade5ad275`).
- **Preview:** `https://terrane-record-qvlmth-preview.freebuff.site` — published
  from this workspace and the canonical account environment.
- **Production:** `https://terrane-record-qvlmth.freebuff.site` — **not
  published**. It starts with an empty D1 database when published.
- **Vercel mirror:** `https://terrane-r2d2.vercel.app` — static SPA only. It has
  no `/api/*` backend, so accounts and D1 state do not work there.

Passkeys are bound to their origin, so preview and production accounts are
separate even after production is published. Publishing production is an owner
decision. After an authorized publish, check `/api/health` (expect
`{"ok":true,"storage":"d1","accounts":"passkey"}`), create a passkey account,
save a list, reload, sign in with the passkey, sign out, and sign in with the
recovery key in a separate browser context.

The Vercel rewrite sends every non-API path to `index.html` so nested routes
survive a reload; `/api/*` is deliberately excluded and returns a real 404. Check
`/`, `/collections`, `/summits`, `/caves`, `/activities/snow-ice`, `/settings` and
`/about/data` return HTML, and `/api/me` remains non-HTML 404.

## Accounts and storage

D1 tables:

- `profiles` — user id, display name, optional email label, units, creation time.
- `user_records` — one validated JSON record per user with an integer revision;
  writes use compare-and-swap and return 409 on a stale revision.
- `sessions` — SHA-256 hashes of 32-byte tokens, expiry and user id. The raw
  token exists only in the `terrane_session` cookie (`HttpOnly`, `Secure`,
  `SameSite=Lax`, 30 days).
- `webauthn_credentials` — credential id, public key, counter, transports and
  backup flags. Private keys never leave the authenticator.
- `webauthn_flows` — single-use registration and authentication challenges,
  five-minute expiry.
- `recovery_keys` — SHA-256 hash of the one-time key; the plaintext is shown once.
- `contributions` — moderated CC0 place submissions, corrections and access
  notes. Pending rows are private to the author and the moderator queue.
- `place_promotions` — official source, reviewer and promotion date for a
  promoted community place.
- `place_candidates` / `published_places` — private discovery staging and the
  approved public projection. Candidates are never searchable.

Browser storage is limited to the session cookie, the pre-account guest record
(`terrane.record.v1`) and the guest unit preference (`terrane.units.v1`). A
guest record is never uploaded implicitly. Export remains available before
account deletion; deletion removes the profile, record, own contributions,
sessions, passkeys, recovery key and pending WebAuthn flows.

No third-party analytics, pixel, email provider or PII collection is configured.

## Workflow map

There are four GitHub Actions workflows. Source refreshes are deliberate; the
scheduled jobs run the quality checks, and weekly curation commits only the
verified gate and gated app payloads after those checks pass.

| Workflow | Trigger | Writes | What it does |
|---|---|---|---|
| `ci.yml` | push/PR to `main`, manual | none | `npm ci`, the deterministic and doability gates, build, tests and the POI guidelines. |
| `data-quality.yml` | weekly Monday 06:17 UTC, manual | issue + evidence artifact | Freshness, climbing admission audit, activity scan, both gates, tests and evidence artifact. |
| `curation.yml` | weekly Monday 05:23 UTC, manual | verified gate/payload commit, issue + review artifacts | Harvests review-only activity candidates, re-runs the live gate, commits the verified app payloads when they change, and refreshes the private mountain review queue. Never approves a candidate. |
| `refresh-data.yml` | manual only, dataset choice | commits data | Fetches one selected catalogue, runs its audits, the POI gate, tests and build, then commits and pushes. |

Scheduled workflows run only from the default branch. A manual **Run workflow**
works from any branch that has the file.

### Doability verification and the weekly curation job

The deterministic admission gate is not enough to call a POI doable. Run the
full exact-source check with:

```bash
npm run verify:doability
npm run verify:doability-exposure
npm run verify:shipped
```

The first command evaluates every source record, writes the per-record verdicts,
the committed `data/poi-doability-evidence.json` map, the JSON/Markdown report
and `data/poi-doability-prune-report.json` (one row per removed record with id,
type, reason, evidence URL and timestamp), writes the gate manifest, rebuilds
the gated activity payloads and runs `verify:shipped`. Peak sources also pass a
page-title identity check, so a shared park, massif or roundup page cannot verify
a different peak. `verify:doability-exposure` compares source and shipped sets
and prints unverified examples with reasons. `verify:shipped` fails unless
every public activity chunk, climbing shard, cave system and peak matches the
manifest and every shipped key has a committed evidence row with a source URL
and timestamp.

If `public/data/verification.json` is missing or malformed, the app ships no
catalogue records and the gate fails; there is no fallback to the source
catalogue. Vite filters climbing/cave shards at serving and build time, and the
client loaders re-check the same manifest. The 8 December 2026 cold recheck
shipped **22,626** records (5,189 activities, 17,342 climbing areas, 33 cave
systems, 62 peak activities) from 84,644 evaluated records; 62,018 failed
closed. It made 5,196 live URL checks and reused 19,824 cached checks. The
recheck recovered 1,681 climbing areas that had been `source_blocked`, plus 10
activity places and 2 peak activities; the climbing expansion now stands at
13,829 verified areas from 14,980 candidates.

The weekly operator command is:

```bash
npm run curate:weekly
```

It collects review-only activity candidates, runs the full doability check, and
only when verification succeeds runs `publish:pois` (audits, gated rebuild,
payload validation and the shipped self-check). If verification fails, publish
is skipped and the previous gate stays in place. Search, metadata and
source-check responses are cached in `data/activity-curation-cache.json`; the
URL/page caches (`data/doability-cache.json`) make a rerun within seven days a
cache lookup rather than a blind refetch; `--force` rechecks. On a cold
checkout the verifier seeds accepted URL checks from
`data/poi-doability-evidence.json`, so the shipped sources are not all
refetched and transient rate limits cannot silently shrink the gate. The 8 December 2026 recheck made 5,196 live source requests and reused 19,824
evidence-seeded checks before writing the 22,626-record manifest. The weekly
job then reuses the warm URL cache; an immediate rerun makes 0 live source
requests, reuses all 25,020 checks and reproduces the same manifest. It is safe
to rerun. The
schedule is `.github/workflows/curation.yml` (Monday 05:23 UTC), which restores
the cache, re-runs the full gate, commits `public/data/verification.json` and the
gated activity payloads when they change, uploads the reports and opens a
review or failure issue. It never auto-approves a candidate. Before committing,
`scripts/check-doability-regression.mjs` fails if a previously shipped record
became unverified only because its source was rate-limited or unreachable; the
previous gate then stays in place. Dead or no-longer-doable records prune
normally. Run it manually after changing the source registry so the operator
report matches the current classifier.

### Why source syncs are manual

The upstream Overpass, OpenBeta, Cave World Map and Wikidata passes are large,
rate-limited and occasionally unstable. Running them on a daily schedule produced
stale alarms and unreviewed changes. A maintainer now chooses a dataset, lets the
workflow fetch and validate it, and reads the resulting commit. The workflow
still refuses to commit if an audit, the POI gate, the tests or the build fails.

### Manual refresh runbook

1. Open **Actions → Refresh data (manual) → Run workflow**.
2. Choose exactly one dataset:
   - `climbing` — OpenBeta spots, then `audit:climbing-spots`.
   - `climbing-verification` — Wikipedia/Wikidata verified tier, then audit.
   - `caves` — Wikidata show-cave access, then the cave catalogue and audit.
   - `activities` — full OpenStreetMap activity refresh, scan, live source audit
     and 300-record sample. This is the longest and most fragile run.
3. Read the run summary. It reports new/removed counts and the gate result.
4. If the run commits, inspect the commit diff before the next release. A
   suspiciously large change is a reason to revert the commit, not to weaken the
   check.
5. If the run fails, open the failure issue and read the first failing step. A
   transient HTTP error can be retried once. A validation or source mismatch
   needs a data/source fix; never bypass the gate.

The ski slice is a local one-off because it needs the OpenSkiData CSV:

```bash
OPENSKI_RUNS_CSV=/tmp/runs.csv ACTIVITY_POI_SOURCES=ski npm run sync:activity-pois
```

It re-checks each selected run against the live OSM piste and preserves the
existing records. Do not rerun the old worldwide Overpass piste/Nordic queries;
they time out.

Trail lines are a separate, capped collection:

```bash
npm run sync:trails             # resumable; caches each OSM element in /tmp
npm run verify:trails           # offline gate over the committed snapshot
```

`TRAIL_LIMIT_HIKING`, `TRAIL_LIMIT_TRAIL_RUNNING`, `TRAIL_LIMIT_MTB` and
`TRAIL_LIMIT_SKI` raise a cap; `--only=at` refreshes only the Appalachian Trail
route. Relations are fetched one at a time from the OSM API because public
Overpass mirrors time out on a few very long routes; way-based ski runs use
Overpass. Every element is cached, so a rerun resumes rather than restarting.

### Weekly data quality

`data-quality.yml` is a drift gate over the committed catalogue. It runs:

- `node scripts/check-data-freshness.mjs`;
- `npm run audit:climbing-spots`;
- `rm -rf /tmp/terrane-activity-pois` (cold-cache path) then
  `node scripts/scan-activity-catalogue.mjs`;
- `npm run verify:pois -- --fail-on-regression`;
- `npm run check:guidelines`;
- `npm run verify:trails`;
- `npm run check:photos`;
- `npm test`.

CI also removes the Overpass cache on every push and runs the catalogue scan
plus a one-record live sample check, so the fetch fallback is exercised instead
of failing with a missing `/tmp/terrane-activity-pois`.

It uploads the verification and audit reports and opens one **Data quality
failed** issue. A published-count drop, quarantine rise, stale snapshot or
validation failure needs a human decision. It never commits a fix.

Freshness limits are intentionally aligned to the manual cadence:

| Snapshot | Limit |
|---|---:|
| Climbing spots | 45 days |
| Climbing verification | 45 days |
| Caves | 60 days |
| Activity places | 60 days |

### Weekly curation

`curation.yml` runs `npm run curate:activities` and
`npm run discover:mountains`. Both are read-only with respect to the public
catalogue:

- activity candidates are live-checked and written to
  `artifacts/activity-curation-report.json`;
- mountain candidates are written to `data/mountain-candidates.json` and
  `data/mountain-discovery-report.json` as a private review queue.

The workflow uploads the artifacts and opens **Weekly curation: candidates
ready** when at least one activity candidate is accepted. It does not add a
record, change a bundle or publish anything. For a small live smoke test that
exercises the same fetch, identity, source gate and report without the full
30-results-per-activity harvest:

```bash
ACTIVITY_CURATION_LIMIT=2 npm run curate:activities
```

The mountain pass refreshes the private shortlist and writes `published: 0`;
candidates stay `awaiting_review` until a person adds them.

## Quality commands

```bash
npm test
npm run build
npm run verify:pois -- --fail-on-regression
npm run check:guidelines
npm run check:photos
node scripts/scan-activity-catalogue.mjs
node scripts/check-data-freshness.mjs
npm run audit:activities                 # live source re-fetch; manual/slow
npm run verify:activities -- --target 300 # live OSM sample; manual/slow
npm run audit:climbing-spots
npm run audit:caves
```

`verify:pois` reads committed sources and regenerates activity bundles. It is
deterministic and fast enough for CI. Its totals include the via ferrata and
alpine catalogues, which it reads through the client loader rules.
`--fail-on-regression` compares against the last committed
`data/poi-verification-report.json`, so a fresh CI checkout still catches a
published-count drop or quarantine rise. The live audits are
deliberately not in the general CI path because they re-fetch thousands of
sources.

## Data change procedures

### Peak rosters and peak-activity facts

1. Update the source records in `src/data/*.ts`.
2. Keep the publisher, edition, rules, licence and source URL explicit on each
   record.
3. Update the source provenance in
   [docs/data-provenance.md](docs/data-provenance.md).
4. Update a contract test. A roster change must fail on count, duplicate slug or
   missing provenance.
5. Run tests, typecheck and build.

### Climbing areas

1. Run the manual `climbing` refresh (or `npm run sync:spots` locally).
2. Run `npm run audit:climbing-spots` and read the admission counts.
3. Do not hand-edit generated shards. Correct the source or the audit rule.
4. Do not call a source-only row verified. The verified tier requires the exact
   English Wikipedia title, a Wikidata point within 2 km, a non-settlement type
   and a climbing-area or climbable-landform category.
5. Check that no parent link became a cycle or an orphan root.

### Caves

1. Run the manual `caves` refresh (or `npm run sync:cave-access` followed by
   `npm run sync:caves` locally).
2. The sync applies the identity and public-access audits before writing.
3. Do not add length, depth, difficulty or access facts without a source.
4. Sensitive or closed sites stay suppressed or coarse.
5. Use `npm run audit:caves` to re-audit existing shards without fetching.

### Activity places

1. For a hand-reviewed record, edit `data/activity-places.json`, then run
   `npm run audit:activities`.
2. Every record needs a destination, at least one activity, a country, region,
   non-zero coordinate, source, licence, checked date and access caveat.
3. No facilities, rental desks, car parks, tour products or restaurants. A long
   trail can carry hiking and backpacking on one record.
4. A generated record comes from the sync, never by hand. The audit re-fetches
   every primary source and rejects unknown activities, duplicate identities,
   generic names, facility names and unresolved sources.
5. Run `npm run sync:activity-bundles` after a curated-only edit.
6. If the place has a trail line, refresh it with `npm run sync:trails`; the
   collector selects published places from `data/activity-osm-places.json`, so a
   new place must be in that snapshot first. Never hand-draw or trace a line.
   Hiking, MTB, Trail Run and Powder Project are link destinations only; the
   separate Adventure Projects API collector is credential-gated and adds no
   record without a valid source key.

### Community places and candidates

New community places go through `/places` and `/moderation`. Discovery candidates
use the private staged queue: review evidence and checks, approve, then publish
in a second action. Candidate data is never public.

## Failure handling

Each scheduled workflow opens or updates a dedicated issue:

- **Data quality failed** — a gate, freshness, audit or test failure.
- **Weekly curation failed** — the candidate harvest failed.
- **Data refresh failed: <dataset>** — a manual source refresh failed.

The next successful run closes the matching issue. If a refresh is stale but the
workflow is green, check that the manual refresh actually ran and that the
generated date changed. The freshness issue is the reminder, not evidence that
the source itself is broken.

Do not fix a failing gate by deleting a test, lowering a source minimum,
suppressing a quarantine or editing generated data. Fix the source, the rule or
the record and record the decision.

## Recovery

Saved lists live in the account record in D1. The product no longer exposes a
personal climb log or an in-app export/import surface. Keep an independent D1
backup if account data must be retained, and save the recovery key before
changing devices or deleting an account.

If the Worker returns 500s after a deploy, inspect the Sites deployment receipt
and Worker logs. `ensureSchema` creates missing D1 tables on first request; it
does not migrate an existing table. A schema change needs an explicit D1
migration, not a rename of an existing column.

## Known operational gaps

- Production is not published; the preview is the canonical account environment.
- The scheduled workflows have not been observed over a full quarterly cycle.
- The live activity audit and 300-record sample are manual and can fail on
  upstream rate limits.
- Trail geometry is capped per discipline; most published activity places still
  render as points until a later `sync:trails` run raises the cap.
- Mountain Project, Hiking, MTB, Trail Run and Powder Project are not ingested:
  their Data API returns `403 Invalid Key` without a key, no key is present in
  this environment, and onX's terms prohibit crawlers. `npm run
  probe:adventure-projects` records the exact evidence; `npm run
  sync:adventure-projects` is the credential-ready collector. A weekly run is
  feasible only after a valid source key or written onX access is supplied.
- No automated browser test exists; browser passes are manual.
- The legal and licensing review is still open.
- The 10-user validation cohort and retention measurement have not run.
