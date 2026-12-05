# Data refresh plan

Terrane has several machine-readable catalogue sources, two evidence sources
and a set of editioned publisher lists. The refresh plan keeps the open indexes
current, makes every new record visible in a commit, and fails loudly when a
feed stops landing.

## Sources and schedule

| Catalogue | Source | Upstream cadence | GitHub schedule | Workflow |
|---|---|---|---|---|
| Climbing spots | OpenBeta GraphQL API | Continuous | Daily, 04:17 UTC | `.github/workflows/sync-climbing-spots.yml` |
| Climbing verification | English Wikipedia + Wikidata | Continuous | Weekly, Monday 04:37 UTC | `.github/workflows/sync-climbing-verification.yml` |
| Cave entrances | OpenStreetMap via Cave World Map | Monthly static extract | Weekly, Sunday 04:47 UTC | `.github/workflows/sync-caves.yml` |
| Activity places | OpenStreetMap features and route relations via Overpass | Continuous | Weekly, Sunday 05:17 UTC | `.github/workflows/sync-activity-pois.yml` |
| Activity curation | English Wikipedia search and the live source gate | Continuous | Weekly, Monday 05:07 UTC | `.github/workflows/activity-curation.yml` |
| Peak and route lists | Publisher editions (AMC, SMC, 14ers.com, DoBIH, clubs, Wikipedia) | Edition-based; no consistent machine feed | Manual review each edition and at least quarterly | None |
| Source freshness alarm | Both generated meta files | — | Daily, 06:07 UTC | `.github/workflows/data-health.yml` |

The cave snapshot is refreshed weekly because its upstream file is monthly: a
weekly pass catches a new extract within days without downloading 13 MB of
GeoJSON every day. The activity layer is rebuilt weekly because Overpass and
OpenStreetMap change continuously; the run publishes **18,976 activity places**,
rebuilds the cross-category `public/data/activity/search.json` index, refreshes
the Commons photo index and its shards, scans every record for facility names,
duplicates, malformed names and country mismatches, samples 300 live OSM
elements across every activity and continent, and re-fetches every primary
source before it commits. Its outbound links are rebuilt at the same time:
official/Wikipedia/Wikidata links where tagged, otherwise the specialist guide
for the activity. OpenStreetMap remains audit-only and is never the destination
link. The activity curation job
publishes nothing: it harvests and verifies review candidates and uploads the
report. The climbing spot sync runs daily because OpenBeta changes
continuously. The verification pass runs weekly in bounded batches: it rechecks
the current verified set and walks the next 1,500 mapped catalogue keys from a
stored cursor, then applies the audit. It refuses to write a snapshot below 300
verified records, so a failed Wikimedia pass cannot silently erase the tier. Both climbing jobs share the
`sync-climbing` concurrency group, so they never write the shards at once.

## What a sync run does

1. Fetches the complete source snapshot. The catalogue scripts refuse to
   write a partial or shrunken catalogue: climbing spots must exceed 40,000
   records with at least 300 verified, and cave entrances 60,000, with minimums
   for countries, named entrances, OSM ids, multi-entrance cave records and
   35,000 cave records passing the audit.
2. Rebuilds every shard and the generated meta file, then refreshes the activity
   photo index. The admission classifier
   runs over every source row first; known closure/private/no-access and
   facility/tour rows get audit code 0 and are withheld. Remaining climbing
   rows receive the evidence code from `data/climbing-verification.json` (2
   verified, 1 recorded or container, 3 source-only); a verified key whose
   source row disappeared is pruned from the snapshot before the audit is
   written. `npm run audit:climbing-spots` runs the same check standalone. Cave
   rows receive the deterministic audit code. The added/removed tally is printed as
   `New: … Removed: …` and written to the workflow's run summary.
3. Runs the activity catalogue scan and the 300-record live sample, then the
   **full test suite**, before anything is committed. The suite checks shard
   counts against the generated meta, unique keys and slugs, field shapes,
   coordinate ranges, hierarchy, climbing verification and audit counts, cave
   grouping, curated collection links and the app wiring.
4. Commits only when the tests pass, rebases on the current `main`, and pushes.
   A failed fetch, validation or push leaves the previous catalogue in place.

Pushes made with the workflow's `GITHUB_TOKEN` do not trigger another workflow
run. That is why the sync itself runs the full suite before pushing rather than
relying on CI to run afterwards.

## How new records surface

- Every added or removed record appears in the sync commit diff.
- The run summary reports the new and removed counts plus the new total.
- If a source keeps working but the sync cannot commit, the failure issue stays
  open with the failed run link.

There is no silent content review: a bot decides only whether the source data is
structurally valid. A suspiciously large change should be read in the commit
diff before the next release. The scripts are run with
`workflow_dispatch` when a manual refresh is needed.

## Failure alarms

Each sync job opens or updates a GitHub issue on failure (title
`Data refresh failed: <workflow>`) and closes it automatically after a
successful run. That covers an API outage, a failed validation and a rejected
push.

`scripts/check-data-freshness.mjs` is the second net. It runs daily and fails if
the climbing snapshot is more than three days old, the climbing verification
snapshot more than 45 days old or the cave snapshot more than 45 days old (all
configurable in the script), or if a snapshot count is missing or zero. The job opens or updates `Data refresh stalled` and closes it
when the dates are fresh again. This catches the case where the source is fine
but the scheduled workflow has silently stopped running, for example after
GitHub disables a schedule on an inactive repository.

Scheduled workflows run only from the default branch. The workflow files must
be on `main` before the schedules take effect; a manual **Run workflow** works as
soon as they are on `main` too.

## Handling an alarm

1. Open the linked Actions run and read the failing step. A source HTTP error is
   usually transient; re-run the job once.
2. If validation failed after a successful fetch, run the sync locally and read
   the new/removed output and `git diff`. Do not weaken a test to make the sync
   pass; fix the data, the collection or the documented expectation.
3. If the freshness check is stale but the sync runs are green, confirm the
   schedule is enabled and the generated date actually changed. GitHub disables
   scheduled workflows after long repository inactivity.
4. Close the issue only after a green run; the workflows do it automatically.

## Publisher lists

The 23 peak and route lists are membership data, not feeds. There is no single
licensed machine-readable source for the club rosters: the SMC, AMC, 14ers.com,
Catskill 3500 Club and state highpoint pages are HTML and change by edition.
Their checked dates are shown in the app and turn from current to re-check due
to stale after a year.

Review them at least quarterly and whenever a publisher announces an edition:

1. Re-check membership, rules and edition on the publisher page.
2. Update the seed, `docs/data-sources.md` and the verified date.
3. Run `npm test`; list contract tests fail on count, duplicate slug or missing
   provenance.
4. For a DoBIH-backed list, compare the version in the source note against the
   current DoBIH download. A future automation could ingest the DoBIH CSV, but
   membership still needs the publisher's roster.

## Commands

```bash
npm run sync:spots             # OpenBeta
npm run sync:caves             # Cave World Map / OpenStreetMap + audit codes
npm run audit:caves            # Re-audit the existing shards without fetching
node scripts/scan-activity-catalogue.mjs        # every activity place
npm run verify:activities -- --target 300       # live OSM sample
npm run discover:mountains     # Private Wikidata mountain review queue; publishes nothing
node scripts/check-data-freshness.mjs
npm test
```

Local runs write the same shards and meta files as CI; commit only after the
suite passes. `audit:caves` rewrites the audit code in every source row, updates
`src/data/cavesMeta.ts` and writes `data/cave-audit-report.json`; suppressed rows
stay in place. See [the cave audit](cave-audit.md).
