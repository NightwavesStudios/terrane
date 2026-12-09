# Alpine baseline

Written 2026-12-09 before the alpine import.

## Existing summit data

- Peak and volcano rows: **7,970**
- By band: atlas: 643, reach: 370, reach-more: 6,957.
- Rows with no Wikidata id: 0
- Rows with no elevation: 3,430
- Rows with no usable coordinate: 0
- Names shared by more than one row: 130

## Existing climbing data

- Climbing canonical entities: 83,894
- Climbing published rows: 56,829
- The climbing export has no route table and no alpine discipline. Every row is an
  area, crag, sector or boulder; `alpine` is absent from `entity_disciplines`.

## Existing records with alpine evidence

- Peak rows whose name matches an OpenBeta area that reports alpine, ice or mixed climbs: **91**
- OpenBeta areas extracted for this build: 3,174
- A name match is evidence, not proof: the same peak name can belong to two summits.

## Records that need research

- Peak rows that an import could not trust as it stands: **3,593**
- By reason: no elevation: 3,430, shared name: 273. A row can have more than one reason, so these counts overlap.
- The check is the same for each row: confirm the summit identity, its position and
  its height against a citable source before an import uses the row.

## Records that should not enter the Alpine category

- Peak rows that are lookouts, hills, forested summits or viewpoints: no first ascent,
  no glacier and no route. They stay ordinary destinations.
- Named subsidiary tops with no prominence statement and no documented ascent.
- Rows with no coordinate: they cannot be published as an objective.

## Data model recommendations

1. Keep the existing summit row as the destination. An alpine objective points at it
   by Wikidata id and does not duplicate the mountain.
2. Store the objective and its routes in two tables. A mountain is not a route, and one
   mountain can hold many routes.
3. Keep the qualification score, its five criteria and the raw evidence per objective,
   so a score can be re-derived without a new import.
4. Keep every source row with its licence. A derived score is not a source.
5. Do not migrate the existing summit tables. The alpine export is additive.

## Named gaps before the import

- Wikidata first-ascent statements available in the cache: 1,550 rows.
- The Himalayan Database, Camptocamp and the AAJ cannot be ingested under their terms.
- OSM glacier evidence is deferred, so environment evidence in this build comes from
  Wikidata glacier coordinates.
