# Cave catalogue audit

Status: 30 November 2026. This audit processed the existing 72,892 mapped
entrances and 71,219 grouped source records. It did not discover or import new
caves. Every source row remains in `data/caves`; suppressed records are retained
with an audit code and are not loaded into search, the map or a cave page.

> **Automated evidence triage, not human verification.** The labels below come
> from deterministic rules over the source fields. They are not a field check,
> a survey, a permission to enter or a safety claim. No human visited or
> independently confirmed these caves for this audit.

## Classification

| Classification | Code | Source records | Entrances | Publication |
|---|---:|---:|---:|---|
| Verified destination — destination evidence | 0 | 1,295 | 1,321 | Public |
| Verified cave — credible cave identity | 1 | 40,290 | 41,599 | Public |
| Needs review | 2 | 7,565 | 7,763 | Suppressed |
| Duplicate | 3 | 0 | 0 | Suppressed |
| Invalid | 4 | 22,054 | 22,192 | Suppressed |
| Sensitive | 5 | 15 | 17 | Suppressed |

Published total: **41,585 cave records**, **42,920 entrances**, **176 countries**.
Suppressed total: **29,634 records**, **29,972 entrances**. The raw source counts
remain available for review, but the public layer is no longer described as
71,219 verified destinations.

### What the labels mean

- **Verified destination** requires a specific name, a stable OSM id or external
  reference, an external reference and visitor-oriented source data (website,
  operator, opening hours, phone, address, wheelchair or capacity). It means
  the source contains destination evidence; it does not mean the cave is open,
  safe or publicly accessible.
- **Verified cave** requires a specific name and a stable OSM id or external
  reference, but has no visitor-oriented evidence. It is a credible cave
  identity, not a destination claim.
- **Needs review** covers records without a stable OSM id or external reference,
  name-only groups spanning more than 2 km, shared-reference groups spanning
  more than 10 km, and records whose exact coordinates conflict with another
  named record.
- **Duplicate** means a confirmed repeat of an existing source identity. None
  were found. Co-located records with different names are held for review, not
  labelled duplicates without evidence.
- **Invalid** means there is no usable name, the name is only a generic cave
  term, the geometry/country is unusable, or the source explicitly describes a
  mine, quarry, tunnel, gallery, artificial feature or says it is not a cave.
- **Sensitive** means the source explicitly mentions a closure, private access,
  protected bat habitat, archaeology, sacred/tribal sensitivity or restricted
  access. These locations are withheld pending human review.

## Problems found

| Problem | Source records | Entrances | Examples |
|---|---:|---:|---|
| No usable name | 20,915 | 20,923 | `Unnamed cave` and qualifier-only names |
| Generic name only | 828 | 898 | `Cave 24`, `Gruta`, `Cueva`, `Baume`, `převis`, `Aven`, `Sima` |
| Not a cave by source evidence | 311 | 371 | `Galleria WW1`, `Ancienne mine de Rodier`, `Carrière Lanaye supérieure`, a record whose source says it is not a cave |
| No stable identity | 7,488 | 7,665 | Cave World Map core records with no OSM id and no external reference, such as `FMSF HILLS` |
| Name-only grouping over 2 km | 4 | 23 | `Gruta Los Tayos` (13 entrances, 6.5 km), `Caverna presso Aurisina` |
| Group over 10 km | 1 | 2 | `Ватутинки` (12.0 km; shared Wikidata item, still too wide to publish as one cave) |
| Co-located named records | 72 | 73 | `Cueva Cigarrera` / `Cobva Cigarrera`, `Buca pl43` / `Buca pl42` |
| Sensitive source evidence | 15 | 17 | `Špehovka` (archaeology), `Cova Polida` (closed for bats), `Cenote Aktunak` (private), `Tomolol Cave and Sacred Tomb` |
| Confirmed duplicate identity | 0 | 0 | No duplicate OSM element ids or duplicate source identities were found |

The invalid breakdown adds to 22,054 records: 20,915 unnamed + 828 generic + 311
non-cave. The needs-review breakdown adds to 7,565 records: 7,488 no stable
identity + 4 name-only wide groups + 1 shared-reference wide group + 72
co-located records.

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
- The sync grouping rule now uses the same expanded multilingual generic-name
  list as the audit. Future refreshes will not merge entrances merely because
  they share `převis`, `Aven`, `Baume`, `Sima`, `Galleria`, `Boca mina` or
  another feature-class term.
- 72 records share an exact coordinate with another named record. They are not
  auto-merged: the audit cannot establish whether they are separate entrances,
  duplicate names or a source error. They are suppressed for review.
- No confirmed duplicate source identities were found. Exact duplicate OSM
  element ids, duplicate keys and duplicate slugs remain rejected by the sync
  validation.

## Source and access limitations

- OSM element existence was not re-queried against the live OSM API. Ids and
  facts are from the monthly Cave World Map extract checked on 30 November 2026.
- External links were checked for URL form by the sync, not fetched for content,
  relevance or breakage. Multiple links on one record are not treated as
  independent confirmation; most records are one OSM element.
- The extract has no access, protection, closure or permit fields. Sensitivity
  can only be classified from explicit source text. Absence of a tag is not
  evidence of permission or safety.
- Coordinates are valid and in range, but country and region were not
  independently reversed-geocoded for every record. They come from the source.
- The audit cannot tell whether an entrance is safe, accessible, legally open,
  ecologically sensitive or correctly grouped beyond the evidence above.
- No human review was performed for the 1,295 destination labels or the 40,290
  credible-identity labels. Those are automated source-evidence triage. A human
  review queue for suppressed caves is not implemented in this phase; the
  records and audit report are preserved for one.
- The audit did not expand cave discovery. It did not add POIs or use external
  AI research per record.

## Publication and code

- The generated shard row now has a 23rd field, the audit code. Codes 0 and 1
  are published; 2–5 are retained but filtered by `src/lib/caves.ts`.
- Cave pages, search, the Discover suggestions and the optional globe layer all
  use the filtered loader, so a suppressed cave cannot be reached by its old
  slug and is not returned by search or the map.
- Cave pages show the audit label and a plain-language note that it is automated
  evidence triage, not a field check or an access/safety claim.
- `src/data/cavesMeta.ts` carries both raw and published counts.
- The audit is reproducible with `npm run audit:caves`; the sync runs the same
  rules before writing a new snapshot.
- The detailed report, counts and examples are in
  `data/cave-audit-report.json`. Source evidence is never deleted.

## Re-running

```bash
npm run audit:caves
npm test -- --run src/lib/caves.test.ts src/map/caveFeatures.test.ts
npx tsc -b
npm run build
```

`npm run audit:caves` rewrites the 32 generated shards with audit codes, updates
`src/data/cavesMeta.ts` and writes `data/cave-audit-report.json`. It is safe to
run repeatedly; the source rows and their evidence are preserved.
