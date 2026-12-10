# Terrane operations

This is the runbook for running Terrane, refreshing its data and responding when
a check fails. Data trees are in [DATA.md](DATA.md); data facts and verification
rules are in [docs/data-provenance.md](docs/data-provenance.md); product
direction is in [PRODUCT.md](PRODUCT.md).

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
`/`, `/collections`, `/summits`, `/climbing`, `/settings` and `/about/data`
return HTML, and `/api/me` remains non-HTML 404. The old `/caves`, `/activities`
and `/trails` URLs redirect to `/climbing`.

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

## Checks

There is one check list, in `scripts/ci-steps.mjs`. `npm run check` runs every
step in order and stops at the first failure, and `.github/workflows/ci.yml`
calls that same command, so the two cannot drift.

```bash
npm run check
npm run check -- --list      # print the steps and run nothing
npm run check -- --from 5    # start at a later step
```

The workflow also removes the Overpass cache so the fetch fallback is exercised
instead of passing with a warm cache.

The activity and cave refresh workflow (`curation.yml`) is retired with those
datasets; it called scripts that are no longer in this repository. The
`refresh-data.yml` and `data-quality.yml` workflows remain and refresh or
check the climbing data only. Source refreshes for the rest of the catalogue
are manual, below.

### Data freshness

`npm run check:data-fresh` fails when a shipped or built tree is older than the
raw data it comes from. It compares the declared generation date in each file,
falls back to the modification time, and prints every comparison. Datasets whose
raw harvest is a working cache (climbing hierarchy, ferrata, alpine) are printed
as "not compared" with the reason.

### Why source syncs are manual

The upstream Overpass, OpenBeta, Wikidata and register passes are large,
rate-limited and occasionally unstable. A maintainer chooses a dataset, runs the
sync and audit, and reads the resulting diff before committing. Never commit a
refresh whose audit or test step failed.

### Manual refresh runbooks

**Climbing areas**

1. `npm run sync:spots` (or the `climbing` refresh runbook in the old workflow,
   if you still keep a copy on the backup branch).
2. `npm run climbing:build`, then `npm run audit:climbing-spots`.
3. `npm run climbing:merge` and `npm run climbing:fold` only when the source
   hierarchy changed; read the hierarchy reports afterwards.
4. `npm run validate:climbing` and `npm test`.

**Climbing verification tier**

1. `npm run sync:climbing-verification`.
2. `npm run audit:climbing-spots`.
3. Check that no parent link became a cycle or an orphan root.

**Via ferrata**

1. `npm run ferrata:osm` (or `ferrata:sat` for the Trentino register).
2. `npm run ferrata:build`, then `npm run validate:ferrata`.

**Alpine objectives**

1. `npm run alpine:wikidata`, `alpine:openbeta` and `alpine:osm` as needed.
2. `npm run alpine:build`, then `npm run validate:alpine`.

**Peaks**

1. Edit the source records in `src/data/*.ts`.
2. Keep the publisher, edition, rules, licence and source URL explicit on each
   record.
3. Update the source provenance in
   [docs/data-provenance.md](docs/data-provenance.md).
4. Update a contract test. A roster change must fail on count, duplicate slug or
   missing provenance.
5. Run tests, typecheck and build.

## Quality commands

```bash
npm test
npm run build
npx tsc -b
npm run check
npm run check:data-fresh
npm run validate:climbing
npm run validate:ferrata
npm run validate:alpine
npm run audit:climbing-spots
```

`audit:climbing-spots` is deterministic and reads the committed snapshots. The
photo-integrity script was part of the retired activity and cave pipeline; it
lives on `backup/activity-data-2026-12-10`.

## Data change procedures

### Climbing areas

1. Run the climbing sync (or edit the hand-reviewed records in `data/`).
2. Run `npm run climbing:build` and `npm run audit:climbing-spots`.
3. Do not hand-edit generated shards. Correct the source or the audit rule.
4. Do not call a source-only row verified. The verified tier requires the exact
   English Wikipedia title, a Wikidata point within 2 km, a non-settlement type
   and a climbing-area or climbable-landform category.
5. Check that no parent link became a cycle or an orphan root.

### Via ferrata and alpine objectives

1. Regenerate the shard with the matching build command.
2. Keep every route and objective point, evidence list and source URL.
3. Do not add a grade, length or first-ascent fact the source does not state.
4. Run the matching validator and `npm test`.

### Peaks and peak activities

1. A summit is published only when the source states an ascent activity or a
   publisher roster defines the objective.
2. Never add a peak back to keep a range count.
3. Run the contract tests, typecheck and build.

### Community places and candidates

New community places go through `/places` and `/moderation`. Discovery candidates
use the private staged queue: review evidence and checks, approve, then publish
in a second action. Candidate data is never public.

## Failure handling

A failing check is a data or rule problem, not a reason to weaken the check. A
published-count drop, a quarantine rise, a stale snapshot or a validation
failure needs a human decision.

Do not fix a failing gate by deleting a test, lowering a source minimum,
suppressing a quarantine or editing generated data. Fix the source, the rule or
the record and record the decision.

## Recovery

Saved lists live in the account record in D1. Keep an independent D1 backup if
account data must be retained, and save the recovery key before changing devices
or deleting an account.

If the Worker returns 500s after a deploy, inspect the Sites deployment receipt
and Worker logs. `ensureSchema` creates missing D1 tables on first request; it
does not migrate an existing table. A schema change needs an explicit D1
migration, not a rename of an existing column.

## Known operational gaps

- Production is not published; the preview is the canonical account environment.
- Freshness for the climbing hierarchy, ferrata and alpine harvests cannot be
  compared offline because their raw stores are gitignored working caches.
- A fresh clone cannot rebuild the alpine and reach snapshots: the scripts that
  produced `src/data/atlas.json`, `reach.json` and `reach-more.json` are not in
  the repository, so a rebuild would change counts. Do not rebuild those trees
  from a fresh clone.
- No automated browser test exists; browser passes are manual.
- The legal and licensing review is still open.
- The 10-user validation cohort and retention measurement have not run.
