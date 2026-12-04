# Cave catalogue audit

Status: 4 December 2026. This audit processes the existing OpenStreetMap
catalogue and the Wikidata show-cave snapshot. It adds a small number of show
caves the OSM extract does not contain; it does not invent entrances or copy a
cave survey. Every suppressed row remains in `data/caves` with its identity and
access codes and review reason.

> **Automated evidence triage, not human verification.** The labels below come
> from deterministic rules over source fields. They are not a field check, a
> booking, an opening-hours check, a permission to enter or a safety claim. No
> human visited or independently confirmed these caves for this audit.

## Two questions

A cave is public only when **both** answers are yes:

1. **Identity** — is this a specific, stably identified cave rather than a
   generic name, a duplicate, a non-cave or an unresolved group?
2. **Access** — does a source say the cave is open to the public?

The second question is new. The previous audit published 41,585 wild-cave
records because it only asked the first. Most were mapped entrances with no
public-access evidence, so they are now retained but not public.

### Identity classification

| Classification | Code | Source records | Entrances | Publication |
|---|---:|---:|---:|---|
| Verified destination — destination evidence | 0 | 1,306 | 1,336 | With access |
| Verified cave — credible cave identity | 1 | 40,602 | 41,918 | With access |
| Needs review | 2 | 7,317 | 7,505 | Suppressed |
| Duplicate | 3 | 0 | 0 | Suppressed |
| Invalid | 4 | 22,038 | 22,175 | Suppressed |
| Sensitive | 5 | 15 | 17 | Suppressed |

A matched Wikidata show-cave item now counts as the external reference a
hash-keyed OSM core record lacked. That repairs 243 named records that were
previously suppressed as `no stable identity`; 16 unnamed or generic records
also take the show-cave label as their name. A show-cave match bypasses only the
co-located identity conflict, not a generic name, a non-cave classification or
a sensitive record.

### Access classification

| Classification | Code | Source records | Entrances | Publication |
|---|---:|---:|---:|---|
| Open to the public | 0 | 503 | 556 | With identity |
| Access not established | 1 | 70,767 | 72,386 | Suppressed |
| Closed or restricted | 2 | 8 | 9 | Suppressed |

**Published total: 502 cave records, 554 entrances, 57 countries.** 39 records
have destination evidence and 463 have a credible cave identity. One of the 503
access-open records is suppressed because its name is not a cave record
(`Ocean public access`); it stays available for review.

The 8 closed or restricted records are explicit source closures or restrictions:
for example a locked cave, a permit-only cave, a burial site not open to visitors
and a cave closed to protect bats. A closure in the text overrides a show-cave
class.

## What counts as public access

The OSM extract has no `access`, `fee`, `tourism` or protection field.
`opening_hours=24/7`, `wheelchair=yes` and a website all appear on wild caves,
so none of them is accepted as proof. The same is true of a nearby entrance: a
show cave 200 m away does not make this cave open.

Positive evidence is:

- the cave's own Wikidata item is classed as a **show cave** (Q2232001: a cave
  "managed by an organization and made accessible to the general public,
  usually for an entrance fee"); or
- the source text explicitly says **show cave, tourist cave, open to the
  public, public or guided tours, free entry, entrance fee, ticket office,
  visitor centre, illuminated cave or installed walkways**; or
- the source name uses an explicit show-cave term such as `Schauhöhle` or
  `grotte touristique`.

Eight records are public on source text alone: Pha Kuang Cave, Nova Grgosova
špilja, Jelenca, Željnske jame, Trezkinn Cave, Donna Cave, Hidden Cave and
Royal Arch Cave. Their reasons are stored on the row.

A phrase such as `Tourist Cave: No` or `Guided tours: no` is removed before the
positive test, so it cannot grant access by itself. A park, reserve, cemetery,
memorial, museum or natural arch is not a cave record even when a show cave is
nearby, and is excluded.

### Matching the Wikidata show caves

The snapshot (`data/cave-access.json`, CC0 1.0, checked 4 December 2026) holds
547 show caves with a valid coordinate. Each is matched to the OSM catalogue by,
in order:

1. the same Wikidata item on an entrance (`wikidata` tag);
2. a label or alias in any language within 2 km of an entrance;
3. an entrance within 100 m.

The result: **435 show caves linked to an OSM record, 59 added as their own
record, 38 unresolved, 8 excluded as non-caves.** Seven show-cave items share an
already-matched cave record, so they add no page. The matching evidence is stored
on every published row: 307 by name, 164 by Wikidata item (including the 59
additions) and 23 by coordinate.

A show cave with no OSM entrance within 2 km is added as a record keyed by a
name-and-position hash. It carries the Wikidata item, name, country and
coordinate; its page says that no OSM element id was published. A show cave
100 m–2 km from an entrance is listed as unresolved rather than merged with a
nearby cave, because the source does not establish that the entrance is the same
cave. The unresolved list, with the nearest mapped entrance, is in the report.

## Problems found

| Problem | Source records | Entrances | Examples |
|---|---:|---:|---|
| No usable name | 20,899 | 20,906 | `Unnamed cave` and qualifier-only names |
| Generic name only | 828 | 898 | `Cave 24`, `Gruta`, `Cueva`, `Baume`, `převis`, `Aven`, `Sima` |
| Not a cave by source evidence | 311 | 371 | `Galleria WW1`, `Ancienne mine de Rodier`, `Carrière Lanaye supérieure` |
| No stable identity | 7,241 | 7,408 | Core records with no OSM id and no external reference |
| Name-only grouping over 2 km | 4 | 23 | `Gruta Los Tayos` (13 entrances, 6.5 km) |
| Group over 10 km | 1 | 2 | `Ватутинки` (12.0 km) |
| Co-located named records | 71 | 72 | `Cueva Cigarrera` / `Cobva Cigarrera` |
| Sensitive source evidence | 15 | 17 | `Špehovka` (archaeology), `Cova Polida` (closed for bats) |
| Confirmed duplicate identity | 0 | 0 | No duplicate OSM element ids or duplicate source identities |

The invalid breakdown is 20,899 unnamed + 828 generic + 311 non-cave = 22,038.
The needs-review breakdown is 7,241 no stable identity + 4 name-only wide groups
+ 1 shared-reference wide group + 71 co-located = 7,317.

## Grouping corrections

- The source snapshot still contains its original group assignments. The audit
  does not rewrite a group and delete its entrances; it suppresses a group that
  fails admission and keeps every member row.
- Twelve name-only groups span more than 2 km. Eight are generic names and are
  invalid; four specific-name groups are held for review. The largest is
  `Gruta Los Tayos` with 13 entrances across 6.5 km.
- Three shared-reference groups span more than 2 km. Two remain published
  because the shared Wikipedia/Wikidata identity is credible; the 12 km
  `Ватутинки` group is held for review.
- The sync grouping rule uses the same expanded multilingual generic-name list
  as the audit. A future refresh will not merge entrances merely because they
  share `převis`, `Aven`, `Baume`, `Sima`, `Galleria`, `Boca mina` or another
  feature-class term.
- 71 records share an exact coordinate with another named record. A show-cave
  match resolves the identity of one of them; the rest are suppressed for
  review, not auto-merged.
- No confirmed duplicate source identities were found. Exact duplicate OSM
  element ids, duplicate keys and duplicate slugs remain rejected by the sync
  validation.

## Source and access limitations

- OSM element existence was not re-queried against the live API. Ids and facts
  are from the monthly Cave World Map extract checked on 30 November 2026.
- External links were checked for URL form by the sync, not fetched for content,
  relevance or breakage. Multiple links on one record are not treated as
  independent confirmation; most records are one OSM element.
- Public access is evidence from Wikidata and source text, not a current
  opening-hours check. A show cave can close seasonally, for bats, for
  maintenance or permanently after the snapshot.
- The Wikidata snapshot is a class query, not a manual review of all 547 items.
  An item can be misclassified or stale; eight park, reserve, cemetery and
  memorial items were excluded by name, but the class is not a human review.
- A name or alias match within 2 km and a coordinate match within 100 m are
  identity inferences. The evidence is printed on the page and stored in the
  report so a wrong match can be reviewed.
- Coordinates are valid and in range, but country and region were not
  independently reverse-geocoded for every record. They come from the source.
- The audit cannot tell whether an entrance is safe, legally open, ecologically
  sensitive or correctly grouped beyond the evidence above.
- No human review was performed for the 502 published labels. Those are
  automated source-evidence triage. Suppressed records and their reasons are
  preserved for a human queue.
- The audit did not discover every show cave on Earth. Wikidata's class is
  incomplete, and 38 known items remain unresolved against the OSM extract.

## Publication and code

- The generated shard row now has 26 fields. Field 22 is the identity code,
  23 the access code, 24 the access reason and 25 the matched Wikidata item.
  Codes 0 and 1 pass identity; only access code 0 is public.
- Cave pages, search, Discover and the globe layer use the same filtered
  loader, so a suppressed cave cannot be reached by its old slug and is not
  returned by search or the map.
- Cave pages show the access label, its evidence sentence and a Wikidata source
  row when an item matched. They keep the safety caveat and say that the label
  is not a booking or a field check.
- `src/data/cavesMeta.ts` carries raw, identity, access and show-cave counts.
- The audit is reproducible with `npm run audit:caves`; the sync runs the same
  rules before writing a new snapshot.
- `npm run sync:cave-access` refreshes the Wikidata snapshot from SPARQL. The
  Sunday cave workflow runs it before `sync:caves`, so a refresh cannot silently
  keep an old access list.
- The detailed report, counts, evidence and examples are in
  `data/cave-audit-report.json`. Source evidence is never deleted.

## Re-running

```bash
npm run sync:cave-access
npm run audit:caves
npm test -- --run src/lib/caves.test.ts src/map/caveFeatures.test.ts
npx tsc -b
npm run build
```

`npm run audit:caves` rewrites the 32 generated shards with both codes, updates
`src/data/cavesMeta.ts` and writes `data/cave-audit-report.json`. It is safe to
run repeatedly: it drops only the non-cave records it generated itself, and a
second run produces byte-identical shards, metadata and report.
