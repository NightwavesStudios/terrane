# Terrane runbook

## Local

```bash
npm ci
npm run dev -- --host 0.0.0.0 --port 3001 --strictPort
npm test
npx tsc -b
npm run build
```

Node 20+ is required. Vite serves the SPA; MapLibre loads the blue-hour OpenFreeMap style and Mapzen terrarium terrain. The map can take several seconds to render on first load.

The local Vite server has no D1 binding. Guest browsing, the catalogue and the record UI work, but `/api/me` is signed out and account creation returns 503. Exercise account flows on the deployed Site preview. Set `TERRANE_MODERATOR_EMAILS` in the local shell to test the moderation queue; the deployed Worker reads `MODERATOR_EMAILS`.

## Deployment

### Freebuff Sites

`npm run build` typechecks, builds the SPA and bundles the Sites Worker to `dist-worker/index.js`. `freebuff.deploy.json` is the deploy manifest; `dist-worker` and `dist` are generated, not committed.

- Site: **Terrane Record** (`69992688-02bb-4bdc-925a-a27ade5ad275`).
- Preview: `https://terrane-record-qvlmth-preview.freebuff.site` — published from this workspace and the canonical account environment.
- Production: `https://terrane-record-qvlmth.freebuff.site` — **not published**; starts with an empty D1 database.
- Both environments have a D1 `DB` binding. Passkeys are bound to the origin, so preview and production accounts are separate.

Publishing production is an owner decision. After an authorized publish, check `/api/health` (expect `{"ok":true,"storage":"d1","accounts":"passkey"}`), create a passkey account, save a climb, reload, sign in with the passkey, sign out, and sign in with the recovery key in a separate browser context.

### Vercel static mirror

`https://terrane-r2d2.vercel.app` builds the SPA from `main`. It has no Worker, D1 binding or `/api/*` backend, so accounts do not work there. `vercel.json` rewrites every non-API path to `index.html`; this is what makes nested routes survive a reload. The rewrite deliberately excludes `/api/*` so missing API routes return a real 404 instead of the HTML shell.

Do not test account flows on the Vercel URL. Verify `/`, `/progress`, `/lists/nh48`, `/peaks/mount-washington`, `/settings` and `/about/data` return HTML, and `/api/me` remains a non-HTML 404.

## What is stored

- **D1 `profiles`** — user id, display name, optional email label, units and creation time.
- **D1 `user_records`** — one validated JSON record per user and an integer revision, including private user lists. The API uses a compare-and-swap on the revision; a stale write returns 409 with the current record.
- **D1 `sessions`** — SHA-256 hashes of 32-byte session tokens, expiry and user id. The raw token is only in the `terrane_session` cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, 30 days).
- **D1 `webauthn_credentials`** — credential id, public key, counter, transports and backup flags. Private keys never leave the authenticator.
- **D1 `webauthn_flows`** — single-use registration/authentication challenges, five-minute expiry.
- **D1 `recovery_keys`** — SHA-256 hash of the one-time recovery key; the plaintext is shown once.
- **D1 `contributions`** — moderated CC0 place submissions, corrections and access notes. Pending rows are private to their author and the moderator queue; approved place rows are public through `/api/community/places`.
- **D1 `place_promotions`** — the official source, reviewer and promotion date for an approved community place that has been promoted to verified. The original contribution stays intact.
- **D1 `place_candidates` / `published_places`** — private discovery staging and the approved production projection. Candidate rows keep the source evidence, checks, score, review note and history. They are moderator-only and never searchable; publication happens only through the separate publish gate. See [candidate pipeline](candidate-pipeline.md).
- **`localStorage` `terrane.record.v1`** — guest record and pre-account record. It is not uploaded unless the user chooses Import from Settings or Progress.
- **`localStorage` `terrane.units.v1`** — guest elevation-unit preference (`imperial` or `metric`). Signed-in accounts keep the same choice on the profile.
- No third-party analytics, pixel, email provider or PII collection is configured.

Signing out deletes the D1 session; it does not delete the record. Delete account removes the profile, record, own contributions, sessions, passkeys, recovery key and pending WebAuthn flows.

## Accounts and recovery

- Creation returns a 43-character recovery key once. Store it outside the browser before leaving the screen. Settings can rotate it, which invalidates the previous key immediately.
- A passkey can be added from Settings on another device while signed in. Sign-in uses discoverable credentials.
- Lost passkey + lost recovery key = no account recovery. The record can still be exported while signed in; the account can be deleted and recreated, but the old record cannot be recovered.
- The API rejects mutating requests whose `Origin` is not the deployed origin. Responses are `private, no-store`.

## Data changes

1. Update the seed in `src/data/nh48.ts`, `src/data/co14ers.ts`, `src/data/munros.ts`, `src/data/adk46.ts`, `src/data/catskills.ts`, `src/data/newengland67.ts`, `src/data/newengland100.ts`, `src/data/northeast115.ts`, `src/data/georgia4000.ts`, `src/data/sevenSummits.ts`, `src/data/california14ers.ts`, `src/data/stateHighpoints.ts`, `src/data/uiaa4000.ts`, `src/data/sevenSecondSummits.ts`, `src/data/eightThousanders.ts`, `src/data/corbetts.ts`, `src/data/donalds.ts`, `src/data/wainwrights.ts`, `src/data/furths.ts`, `src/data/grahams.ts` or `src/data/volcanicSeven.ts`, then register it in `src/data/lists.ts`.
2. Keep the publisher, edition, version, rules and source URL explicit.
3. Update `docs/data-sources.md`.
4. Add or update a contract test. A list fail must fail on count, duplicate slug or missing provenance.
5. For a new community place, submit it through `/places` and approve it at `/moderation`; do not edit the generated OpenBeta or cave shards by hand. New discovery candidates use the separate `/moderation` candidate queue: review the checks and sources, approve, then publish in a second action. Candidate data is never public. Run `npm run sync:spots` (or the daily workflow) to refresh the climbing areas; it applies `data/climbing-verification.json` and refuses fewer than 300 verified. Run `npm run sync:climbing-verification` (or the Monday workflow) to recheck the verified set and the next 1,500 mapped keys, then `npm run audit:climbing-spots` to relabel the shards, run `npm run verify:pois` to apply the catalogue-wide gate, and `npm run sync:cave-access` followed by `npm run sync:caves` (or the Sunday workflow) to refresh the Wikidata show-cave access snapshot and the OpenStreetMap-derived cave entrances. Run `npm run discover:mountains` to regenerate the private mountain review queue; it publishes nothing, and every candidate still needs an independent supporting source plus human approval. See [mountain discovery](mountain-discovery.md). The cave sync now applies both deterministic audits before writing, so only records with an admitted identity and public-access evidence are public. Use `npm run audit:caves` to re-audit the existing shards without fetching. The spot loader classifies a whole-degree source point and a 0,0 placeholder as unlocated; keep that rule when changing the sync or the loader. Both workflows run the full test suite before committing and open a `Data refresh failed` issue on error. The cave sync refuses to replace the catalogue below 60,000 entrances, 60,000 source records or 400 public-access records. See [the cave audit](cave-audit.md) and [the data refresh plan](data-refresh.md).
6. For an activity place, edit `data/activity-places.json`, then run `npm run audit:activities`. Each record needs a real destination, at least one activity, a country, region, non-zero coordinate, source, licence, checked date and access caveat. Do not bulk-import OSM rows or add a lodge, rental desk, car park, tour product or restaurant; a long trail can carry hiking and backpacking on one record. `npm run curate:activities` is the read-only weekly candidate walk; it writes `artifacts/activity-curation-report.json`, never the curated JSON, and `.github/workflows/activity-curation.yml` runs it Mondays at 05:07 UTC. Review accepted candidates before adding any of them, then re-run the audit.
7. Run tests, typecheck and build before shipping.

A trip may carry an optional `style` and custom non-catalogue climbs. These are additive JSON fields: records written before styles read as summit and need no D1 migration. Custom climbs count in the personal log, never in list progress or sourced catalogue facts.

The Catskill list is the current 33-peak roster after the 2021 revision. Do not restore Graham or Doubletop; the four winter repeats are a membership rule, not extra entries.

Colorado and New Hampshire share a peak name (Mount Lincoln), so slugs are globally unique: `mount-lincoln` is New Hampshire and `mount-lincoln-co` is Colorado. Vermont's Mount Wilson uses `mount-wilson-vt` because Colorado already owns `mount-wilson`. Shared New England and Northeast peaks keep one slug and one page; list membership and rank live in `listIds` and `listRanks`, never in duplicate records.

## CSV import

Settings → Import CSV. Use the in-app template or the format in `docs/data-sources.md`; the optional `style` column defaults to summit. Review reports bad rows by number. Duplicate rows can merge into the existing trip, stay separate or be skipped; nothing commits until the review action.

## Verification

Last checked 5 December 2026:

- `npm test` — 300 tests across 42 files, including the catalogue-wide POI verification report, every published list record, the Places style and evidence filters, the climbing verification snapshot and shard labels, the coordinate-confidence and country-label checks, the catalogue and route-list projection, the Tensleep source-integrity checks, the 51,580-row published climbing-area integrity, admission, hierarchy, discipline and slug checks, the cave integrity, grouping, access and audit-class checks, the page-less mountain-range index, the globe spot and cave feature contracts, the combined places/summits/caves wiring, the contribution and moderation API, the candidate pipeline, moderator candidate API and D1 candidate staging, mountain qualification, identity matching, dedupe and shortlist privacy, private collection merge, saved-location membership and schema checks, source freshness thresholds, promotion API and D1 checks, the shared-membership and map-feature contracts, the climb-style and custom-climb record contract, the nearby distance ranking and sorting checks, the location accuracy-ring and distance formatting checks, the all-member cluster-fit camera behaviour, the D1 repository and the passkey account API against Miniflare D1.
- `npm run build` — SPA and Worker bundle succeed; the only warning is the existing MapLibre chunk size.
- Activity layer (5 December) — 18,976 source-verified places across 12 activities and 126 countries: 1,132 hand-reviewed records plus 17,844 generated OpenStreetMap records. `npm run audit:activities` re-fetches every primary source online and checks 18,986 source records with 0 structural flags; the evidence gate publishes 18,976 and quarantines 10 generic names. The published layer has 19,234 activity memberships; 2 official, 860 reference and 18,114 OpenStreetMap elements. Water sports, Trails, Wheels and Via ferrata are separate Places categories; there is no generic Activities tab. Rebuild the generated layer with `npm run sync:activity-pois`, which writes `data/activity-osm-places.json`, `data/activity-meta.json`, `public/data/activity/*.json` (the on-demand category bundles) and `artifacts/activity-osm-report.json`; after a curated-only edit run `npm run sync:activity-bundles`; `ACTIVITY_POI_SOURCES=...` caches named sources for a partial fetch. The layer is destination-level and is not a route guide or an access check.
- Activity curation (5 December) — `npm run curate:activities` harvested 204 new candidates across the activity set then published; 17 passed the live source check as review candidates and 187 were rejected (98 without a usable coordinate, 49 activity/list/facility titles, 20 settlements, 13 facility/venue descriptions, 1 broad range, 6 pages that did not mention the activity). The curated JSON stayed at 1,132 records; accepted candidates were not written to it. The job now also skips names already present in the generated OpenStreetMap layer. The report is `artifacts/activity-curation-report.json`, and `.github/workflows/activity-curation.yml` schedules the read-only run weekly and uploads that report. The accepted candidates are a review queue, not published records.
- Climbing verification and admission (5 December) — 52,627 source records checked, 51,580 published; 1,047 quarantined (884 synthetic source rows with no directory or activity evidence, 119 known closure/private/no-access, 23 facility/tour: 18 leaves and 5 empty containers, and 21 editorial test/placeholder rows). 628 independently verified (71 climbing-area and 557 landform categories), 47,366 with a recorded climb, 182 activity containers and 4,032 source-only; 0 facility/tour and 0 closure/private/no-access rows are published. The full verification pass scanned 52,225 mapped records; 9,038 exact-title hits produced 925 candidates and 628 category matches. `npm run audit:climbing-spots` reports the counts and reasons on every run. `npm run verify:pois` applies the catalogue-wide evidence gate and checks that no quarantined record reaches search, a category bundle or a direct-route index. `npm test` (300), `npx tsc -b` and `npm run build` pass. The Places evidence filter and the detail-page evidence row were not exercised in a browser; neither were withheld pages, which have no public route.
- POI verification gate (5 December) — `npm run verify:pois` checks 149,901 source records and publishes 78,068: 51,580 climbing, 18,976 activity places, 502 cave systems, 6,328 summits and 682 derived ranges; 71,833 are quarantined. The activity quarantine is 10 generic names, all absent from search, category bundles and the slug index; the climbing quarantine is 1,047 rows (884 synthetic source rows with no activity evidence and 163 admission blocks). The report is `data/poi-verification-report.json`, the per-record verdicts are in `data/poi-verification.json` (git-ignored; regenerate with `npm run verify:pois`), and `.github/workflows/verify-pois.yml` runs the gate weekly with `--fail-on-regression` after the activity sync. Cave public-access evidence is unchanged at 502 systems / 554 entrances. [POI verification](poi-verification.md).
- Location browser pass (30 November) — granted a test fix, verified the "You" marker, accuracy circle and camera on the globe; distances in the climbing-spot catalogue, spot page, summit table and peak page; and that the fix survives in-app navigation without a reload. Cave rows, Discover distances and the denied-permission state were not exercised in the browser.
- Saved-location pass (30 November) — the record schema, list toggling and export shape are covered by tests; the save control, private-list persistence across a reload, the signed-out sign-in prompt and the spot/cave globe preview were not exercised in a browser. Local Vite has no D1 binding, so account persistence needs the deployed preview.
- Cave access audit (4 December) — `npm run audit:caves` classified 72,951 rows in 71,278 source records (72,892 OSM entrances plus 59 Wikidata show-cave additions); 502 records and 554 entrances across 57 countries pass both identity and public-access admission. 435 show caves link to an OSM record, 38 remain unresolved, and 8 park, reserve, cemetery or memorial items are excluded. Two consecutive runs produced byte-identical shards, metadata and report. The data-integrity tests check both audit classes, access counts, stable identity, the Wikidata-only additions and the loader's published-only filter; the suppressed-cave 404, the access note and a deleted show-cave page were not exercised in a browser.
- Mountain discovery (30 November) — `npm run discover:mountains` queried Wikidata and staged 350 review candidates in 120 countries from 1,797 source rows; 1,491 passed qualification and nothing was published. The deterministic qualification, identity matching, dedupe, shortlist and source-lineage rules have focused tests. Two consecutive live runs produced identical output hashes; the first query took 22 seconds and a cached repeat took under 2 seconds. No candidate was human-reviewed, added to D1 or exercised through the candidate API, and no live discovery run was made from the deployed preview.
- Future discipline preparation (30 November) — [discipline-ingestion.md](discipline-ingestion.md) records the source, admission and pilot contracts for rock, bouldering, ice/mixed, scrambling, alpine and cave objectives. It is documentation only: no future-discipline candidate was staged or published.
- Globe layers and nearby discovery (30 November) — nearest-first ranking, distance sorting and the full-suite checks cover the new helpers. The Mountain and Crag toggles, and the Discover Near me flow with a real browser permission prompt, were not exercised in a browser.
- Lists cleanup (1 December) — the discovery collections and discipline tabs were removed. The publisher-list index is retired (2 December) and `/lists` redirects to `/progress`; list records keep their pages.
- Places style filter (2 December) — the climbing-spot tab was checked in the Cloud browser at 608 px. Sport showed 422 root areas and 15,594 spots under All records; every rendered row named the selected style, the no-match state and Clear filters worked, `/lists` redirected to `/progress`, and `/lists/nh48` still rendered its 48 rows. Typecheck, 280 tests and the build pass; the filter was not exercised in a signed-in session or on a deployed preview.
- Data reliability and catalogue clarity (2 December) — whole-degree and 0,0 coordinates are classified as unlocated and excluded from globe placement, distance and nearby results; country labels are normalized for display and source numbering, list markers and Markdown emphasis are stripped from display names; the Places index is one header, one tab bar and one filter block with persistent shown-of-total counts; the summit chip wall is a single list filter; the range pages are called mountain ranges. Typecheck, 280 tests and the build pass. Places (climbing areas, caves, summits) and mountain ranges were checked in the Cloud browser at 1440 px and a narrow mobile viewport, with no horizontal overflow; signed-in states and a deployed preview were not exercised.
- Deployed preview browser pass (28 November) — fresh passkey account at 320 px, empty record, saved NH 48 climb, reload persistence, sign-out, passkey sign-in with the same credential, recovery-key sign-in in a separate context, and account deletion. Layout checks at 320, 390 and 1440 px showed no horizontal overflow; `Discover` and the compact account header remained intact.
- The WebAuthn browser pass used a software authenticator producing valid attestations and assertions; the server verified them with `@simplewebauthn/server`. This is not a real Face ID/Touch ID hardware test.
- The scheduled refresh workflows and the freshness script were added on 30 November and are on `main`. The freshness script runs locally; GitHub schedules execute only from the default branch, so the first scheduled runs have not yet been observed here.

Vercel static mirror checked on the same date:

- `/`, `/progress`, `/lists/nh48`, `/peaks/mount-washington`, `/settings`, `/caves`, `/caves/:slug` and `/about/data` returned `200 text/html`; browser reloads rendered the app rather than Vercel's 404.
- `/api/me` remained `404 text/plain`, confirming the API exclusion.

Not present or not run:

- Production publication and a production D1 restore/export check.
- The legal and licensing review.
- The 10-user cohort and retention measurement.
- A real Face ID/Touch ID/hardware-key pass; the browser pass used a software authenticator.
- Automated browser tests in the repository; the browser pass was manual/scripted in the Cloud browser.

## Recovery

The JSON export contains the profile, every list's progress, list starts and every trip with its style, display date and peak names, including custom climbs. Keep it before deleting an account or clearing browser storage. CSV export is one row per catalogue peak and can be imported back through the documented template; custom climbs live in the JSON archive.

If the Worker returns 500s after a deploy, inspect the Sites deployment receipt and the Worker logs. `ensureSchema` creates missing D1 tables on first request; it does not migrate a table that already exists. A schema change needs an explicit D1 migration, not a rename of an existing column.
