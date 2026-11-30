# Candidate and verification pipeline

Status: 30 November 2026. This is the staging and review half of the place
architecture. It stores discoveries, normalizes them, runs deterministic
checks, and requires a named human decision before publication. **A candidate is
never public or searchable.** This phase did not import any new POIs.

## Stages in code

| Stage | Implementation | Output |
|---|---|---|
| Discover | `POST /api/candidates` (moderator-only) | Candidate with original source ids and `discovered` status |
| Normalize | `normalizeCandidate()` | Trimmed name, stable proposed id, aliases, country, region, sources |
| Resolve identity | `findKnownMatches()` | Proposed matches against peaks, places and approved community places; no automatic merge |
| Validate | `runCandidateChecks()` | Ten deterministic checks with pass/warn/fail evidence |
| Evaluate | `scoreCandidate()` | 0–100 prioritisation score; never an approval |
| Review | `POST /api/candidates/:id/review` | Named approval, rejection or re-verification |
| Publish | `POST /api/candidates/:id/publish` | Separate explicit gate; writes the internal published projection |
| Monitor | `needs_reverification`, `retired`, history | Review dates and retained evidence |

The pure pipeline lives in `src/lib/candidatePipeline.ts`; the staging record is
`src/types/candidate.ts`.

## Stored record

`place_candidates` keeps the full JSON payload plus queryable columns for status,
discipline, type, name, country, proposed id, score and the latest reviewer.
The payload retains:

- proposed canonical identity and aliases;
- discipline and subtype;
- point/line/polygon geometry;
- parent identity;
- discovery source and every supporting source;
- source independence keys;
- identity, location and destination-relevance confidence;
- duplicate status;
- sensitivity flags and suppression note;
- licensing status;
- every check with its evidence;
- reviewer decision and note;
- rejection reasons;
- append-only history entries in the candidate payload.

`published_places` holds the approved production projection. It is not exposed
by a public API yet: a published mountain, trail or campsite needs a discipline
surface before it can be linked. Existing peaks, spots and caves are untouched.

## Status transitions

```text
discovered → normalized → checks_passed → awaiting_review
                                            ├─ approved → published
                                            ├─ rejected
                                            └─ needs_reverification
published → needs_reverification / retired
rejected  → needs_reverification / retired
retired   → needs_reverification
```

There is no candidate → published edge. A failing check cannot be approved. A
second publish is refused because publication requires `approved` status.

## Automated checks

| Check | Hard failure | Warning |
|---|---|---|
| Source ids | Repeated source id | — |
| Name and identity | Missing name or stable proposed id | — |
| Type and discipline | Unknown subtype or wrong family | — |
| Geometry | Invalid coordinates, too-short line, unclosed ring | — |
| Country | Missing country | — |
| Sources | No source | — |
| Independence | — | Only one independent evidence lineage |
| Checked source | — | No checked date |
| Licensing | `blocked` | `unclear` |
| Duplicate | Confirmed source/id duplicate | Possible name/nearby match |
| Sensitivity | — | Any sensitivity flag needs a suppression note |

`runCandidateChecks()` sets `rejected` when any check fails and
`checks_passed` otherwise. The API then queues a passing candidate for human
review. A warning does not reject; it must be resolved or explicitly accepted by
the reviewer.

The score starts at 30 and adds for independent sources, checked sources,
identity/location confidence, destination relevance and a non-generic name. It
subtracts for possible/confirmed duplicates, unclear licensing, missing country,
sensitivity and failed checks. It is a sorting aid for research, not a
publication authority.

## Identity resolution

`findKnownMatches()` proposes matches against:

- every curated peak identity;
- the verified/community place records;
- approved community places stored in D1.

A shared source record or the same proposed id is a **confirmed** duplicate. A
same name within 5 km in the same country, or the same name and country, is a
**possible** duplicate for review. Nothing is merged automatically; the
candidate is retained with its own history.

## Source independence

Source records carry an `independenceKey`. Mirrors and aggregators repeating one
OSM/Wikidata record share the key and count once. The candidate keeps every
source link, but the independence count is separate from the link count.
"Recently checked" is freshness, not accuracy; the review note must say what was
actually checked.

## Publication gate

`candidatePublicationIssues()` requires all of:

- status `approved`;
- a named approval decision;
- no failing check and no rejection reason;
- clear licensing;
- no confirmed duplicate;
- at least one checked source;
- a suppression note when sensitivity flags exist;
- no existing production identity with the proposed id.

Only then does `POST /api/candidates/:id/publish` write `published_places`. The
published projection sets `humanReviewed: true`, records the reviewer, source
ids and automated checks, leaves access `unknown` with an explicit caveat, and
marks the publication source in the record.

## API and access

All candidate routes require a signed-in moderator (`moderatorEmails` or the
test seam):

```text
GET  /api/candidates/moderation?status=awaiting_review
POST /api/candidates
POST /api/candidates/:id/review       { status, note }
POST /api/candidates/:id/publish
```

There is deliberately no public candidate list or search route. The moderation
screen at `/moderation` shows the staging queue, checks, sources, score, notes,
and the separate Approve/Reject/Re-verify and Publish actions. Existing
community contributions keep their own moderation queue.

## Limitations

- Candidate discovery is fed by the API; a bulk importer is intentionally not
  added until the first discipline source is approved.
- Duplicate matching is a proposal system, not a merge engine.
- There is no public page for newly published types yet. Publication is an
  internal gate until a discipline surface exists.
- Review dates and source freshness are bookkeeping, not proof that the source
  claim is true.
- Human review is a named account decision; automated checks cannot set
  `humanReviewed`.
