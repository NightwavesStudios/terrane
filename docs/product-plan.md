# Terrane — Product Plan

- **Status:** phase record · v4.2 · 29 November 2026
- **Positioning superseded:** [Product direction](./product-direction.md) (v2.0, 29 November 2026). Terrane is now a global discovery and personal adventure platform for climbing; this file remains the record of the shipped list-and-record phase.
- **Phase note (30 November 2026):** the sourced catalogue now includes a community OpenStreetMap place layer and a Tensleep route list. This v4.2 file remains the record of the earlier list-and-record phase; see [Product direction](./product-direction.md) for the current model.
- **Phase note (3 December 2026):** the catalogue now includes a 4,853-record global summit index from Wikidata, so the "deliberately not a global peak directory" line below describes the retired v4.2 phase. See [world-summits.md](./world-summits.md).
- **Supersedes:** v3.0 and its phased global-atlas roadmap
- **North star:** people trust Terrane with their real climbing history and return to keep it current.

## What Terrane is

A private, list-aware record of climbing. Terrane helps someone who is already pursuing named peak lists consolidate their history, understand their progress, and keep a record worth returning to.

The globe and catalogue are the way in. The record is the product.

The sourced catalogue is summits only. The log is broader: an experience carries a style — summit, scramble, mountaineering, rock, ice, mixed, boulder or cave — and may include custom climbs outside the catalogue. Those are personal record data; they never become sourced facts or list progress.

This phase is deliberately not a global peak directory. The previous global-atlas roadmap is retired as a commitment; expansion is a later decision, made only after the current record earns it.

## Current goals

1. **Make the record trustworthy.** Every climb, list count, completion and export should be correct and easy to inspect. No fabricated fields, no silent data loss.
2. **Finish the interface.** One clear primary action per screen, less explanatory copy, a calm signed-in state, and a mobile layout that holds at 320 px without horizontal overflow.
3. **Make accounts dependable.** Passkey creation, recovery, cross-device return, export and deletion must work without a password or an email dependency.
4. **Make operations clear.** One canonical account deployment, a static Vercel mirror that reloads correctly, current docs, no dead code or contradictory plans.
5. **Earn the next expansion.** Complete real-device validation, the legal/data review and a small-user cohort before adding new surfaces or lists.

## Who it serves

The list-driven climber with an existing history: roughly 30–200 summits, one to three active lists, and records spread across a spreadsheet, an old app and memory. They want a count they trust, a history they can consolidate, and a record that looks worth keeping.

The curious visitor can use the globe and catalogue without an account. Guest browsing is supported; a guest record is never uploaded implicitly.

## What is shipped

| Surface | Current state |
|---|---|
| **Explore** | Blue-hour MapLibre globe with independent mountain, crag and cave layer toggles, Discover search with nearest-first results and nearby crag and peak suggestions once location is on, and catalogue entry points. |
| **Peaks** | 1,475 unique sourced summits across twenty-three complete lists, with search, filters, sorting and detail pages (the current catalogue adds a 4,853-record global index). |
| **Places** | 779 place pages: one verified USFS area and 778 named OpenStreetMap crags, areas and boulders under ODbL; moderated CC0 place submissions; places are not route inventories. |
| **Saved** | Private user lists of catalogue peaks and routes plus saved climbing spots, caves and places, synced with the record; they never change publisher-list progress. The Saved tab opens this page, which is public to browse only after signing in. |
| **Lists** | The page carries the publisher lists: NH 48, Colorado 14ers (58 named), Munros (282), Adirondack 46, Catskill 33, New England 67, New England Hundred Highest, Northeast 115, Georgia 4,000, California 14ers, the 50 state highpoints, the UIAA Alpine 4000ers, the 14 eight-thousanders, both Seven Summits and both Seven Second Summits definitions, the Volcanic Seven, the 222 Corbetts, the 89 Donalds, the 214 Wainwrights, the 34 Furths and the 231 Grahams. Publisher, edition, rules and shared memberships stay visible. |
| **Log** | Quick log, historical backfill, edit and delete, with a climbing style, custom non-catalogue climbs and day/month/year precision. |
| **Progress** | Started-list rings, current-list focus, days out, climbing styles, completions, annual recap, ten launch marks and JSON/CSV export. |
| **Import** | Documented CSV import with row-level errors and duplicate merge/keep/skip review. |
| **Settings** | Passkey account, display name, units, sync status, local-record import, export and account deletion. |
| **Accounts** | WebAuthn passkeys plus a one-time recovery key; D1-backed profiles, revisioned records and sessions. |

Release checks: `npm test` (183 tests) and `npm run build` pass. The deployed preview browser pass covers account creation, persistence, recovery, deletion and 320/390/desktop layouts.

## Product rules

- **The record comes first.** Every catalogue surface should lead to a climb, a list or a log action; it should not become a separate product.
- **One primary action per screen.** Secondary actions are quiet. Do not duplicate the same CTA in the header and page body.
- **Quiet over clever.** The visual identity is the blue-hour globe, the diamond mark, restrained type and generous space. No game layer, feed or points.
- **Private by default.** No public profiles, location sharing, analytics pixels or third-party tracking. Export and delete remain first-class.
- **Mobile is the primary shell.** The five-item bottom navigation, compact header and full-screen Discover are part of the product, not a fallback.
- **Truth over completeness.** A missing field stays unknown. A list ships only when membership, source, edition and rules are complete.
- **No new surface without evidence.** A feature must answer a current goal or a named open gate.

### Sourced catalogue, personal log

The catalogue is a sourced record of summits. A climb log is personal: the
style describes what the climber did, and a custom climb names an objective the
catalogue does not carry. Neither is promoted into the sourced catalogue, and
neither changes list membership or completion.

A future non-summit catalogue objective — a rock route, boulder problem, ice
line, scramble or cave trip — needs the same bar as every published list: a real
named objective, one live source, access facts, coordinates and an explicit rule
for what belongs. Until then the catalogue stays summits-only rather than
becoming a POI dump.

## Architecture

- React 19 + TypeScript + Vite SPA, React Router, MapLibre GL.
- Hono API in a Cloudflare Worker, deployed through Freebuff Sites.
- Cloudflare D1 for profiles, revisioned user records, sessions, WebAuthn credentials, challenges and recovery-key hashes.
- Passkey-first auth; no passwords, magic links or OAuth. A 32-byte recovery key is shown once and stored only as a hash.
- Catalogue data is bundled and audited in TypeScript seeds; list provenance lives in `docs/data-sources.md`.
- No Postgres/PostGIS, Neon or Better Auth dependency exists in the current build. Those are not current commitments.

## Deployments

| Environment | Role |
|---|---|
| **Freebuff Sites preview** — `terrane-record-qvlmth-preview.freebuff.site` | Canonical account environment. D1, passkey API and the full app. |
| **Freebuff Sites production** — `terrane-record-qvlmth.freebuff.site` | Not published. Starts with an empty D1 database. Publishing is an owner decision. |
| **Vercel** — `terrane-r2d2.vercel.app` | Static SPA mirror. Catalogue and guest browsing work; `/api/*` is absent, so accounts do not work there. `vercel.json` provides the history fallback for reloads. |

Preview and production are separate WebAuthn origins. Passkeys created on one do not authenticate on the other.

## Open gates

| Gate | Why it matters | State |
|---|---|---|
| **Real-device passkey pass** | The browser pass used a software authenticator, not Face ID, Touch ID or a hardware key. | Open |
| **Legal and licensing review** | Publisher facts, source attribution and any future open-data layer need a defensible posture before public launch. | Open |
| **10-user cohort** | The core loop has not been tested with target users or measured for retention. | Open |
| **Production publication and restore** | Production is unpublished; a post-publish health, isolation and D1 restore check is still required. | Open |
| **Vercel account decision** | The Vercel mirror cannot create accounts. Either give it a backend or label it clearly as a static preview. | Open |

## Measures

No analytics collection is configured. The next validation round should answer:

- Can a new user start a list and log or backfill a climb without help?
- Does a user return within 30 days to update the record?
- Are list counts and completions trusted without manual correction?
- Can a user export, delete and recover without confusion or data loss?
- Does the mobile flow hold at 320 px and 390 px?

## Not now

Global atlas ingestion, a global non-summit catalogue, lists beyond the twenty-three peak lists and one route list published here, public profiles, social features, routes or conditions, user photo uploads, GPX, offline maps, custom-list building, paid tiers, native apps and the full badge backlog.

These are not rejected forever. They are deferred until the current record is validated.

## Next decision

The next step is a scope conversation, not a committed roadmap. The questions are:

1. Publish the Sites production environment, or keep the preview as the only account environment?
2. Give Vercel a real backend, or reduce it to an explicitly static mirror?
3. Run the real-device passkey and 10-user validation now, or finish more interface work first?
4. What did the first cohort actually ask for that the current twenty-three lists and record do not provide?
5. What sourced climbing objectives come next — rock routes, boulder problems, ice lines or cave trips — and under what admission bar?

Until those are answered, do not add a new product surface.

## Reference

- [Runbook](runbook.md) — local setup, deployment, storage, data changes, verification.
- [Data sources](data-sources.md) — list membership, provenance, licences and CSV format.
