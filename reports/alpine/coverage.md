# Alpine coverage

Generated 2026-12-09 by `npm run alpine:build`.

- Published objectives: **463**
- Published routes: **1,331** of 7,132 discovered
- Objectives with at least one route: 271
- Objectives with a normal route only: 94
- Objectives with more than one route: 177
- Objectives with no route record: 192

## Published objectives by country

| Country | Total | Tier 1 | Tier 2 | Tier 3 |
| --- | ---: | ---: | ---: | ---: |
| United States | 260 | 114 | 36 | 110 |
| Canada | 116 | 27 | 28 | 61 |
| Austria | 20 | 0 | 2 | 18 |
| Switzerland | 10 | 0 | 3 | 7 |
| Italy | 7 | 0 | 0 | 7 |
| Nepal | 5 | 3 | 0 | 2 |
| Norway | 5 | 0 | 0 | 5 |
| People's Republic of China | 4 | 1 | 0 | 3 |
| Colombia | 3 | 3 | 0 | 0 |
| Ecuador | 3 | 3 | 0 | 0 |
| France | 3 | 0 | 0 | 3 |
| India | 3 | 3 | 0 | 0 |
| New Zealand | 3 | 0 | 1 | 2 |
| Russia | 3 | 2 | 0 | 1 |
| Slovenia | 3 | 0 | 0 | 3 |
| Mexico | 2 | 2 | 0 | 0 |
| Pakistan | 2 | 1 | 0 | 1 |
| Spain | 2 | 0 | 0 | 2 |
| Venezuela | 2 | 0 | 0 | 2 |
| Antarctica | 1 | 0 | 0 | 1 |
| Argentina | 1 | 0 | 0 | 1 |
| Australia | 1 | 0 | 0 | 1 |
| Germany | 1 | 0 | 0 | 1 |
| Kazakhstan | 1 | 0 | 0 | 1 |
| Soviet Union | 1 | 1 | 0 | 0 |
| Sweden | 1 | 0 | 0 | 1 |

## Published objectives by mountain range

| Range | Objectives |
| --- | ---: |
| Sierra Nevada | 42 |
| Bow Range | 24 |
| Wind River Range | 24 |
| Teton Range | 16 |
| Cascade Range | 14 |
| Front Range | 13 |
| North Cascades | 12 |
| Park Ranges | 12 |
| Palisades | 10 |
| Stubai Alps | 8 |
| Winston Churchill Range | 8 |
| Ötztal Alps | 7 |
| Canadian Rockies | 7 |
| Lewis Range | 6 |
| Purcell Mountains | 5 |
| Rainbow Range | 5 |
| Skagit Range | 5 |
| Waddington Range | 5 |
| Evolution Group | 5 |
| Oregon Cascades | 5 |
| San Juan Mountains | 5 |
| Garibaldi Ranges | 4 |
| Selkirk Mountains | 4 |
| Himalayas | 4 |
| Mahalangur Himal | 4 |
| Scandinavian Mountains | 4 |
| Alaska Range | 4 |
| Cathedral Range | 4 |
| Elk Mountains | 4 |
| Great Western Divide | 4 |
| Olympic Mountains | 4 |
| Silvretta Alps | 3 |
| Pacific Ranges | 3 |
| Sir Donald Range | 3 |
| Andes | 3 |
| Pennine Alps | 3 |
| Lost River Range | 3 |
| Sawatch Range | 3 |
| Sierra Blanca | 3 |
| White Mountains | 3 |
| Baffin Mountains | 2 |
| Ball Range | 2 |
| Saint Elias Mountains | 2 |
| Sawback Range | 2 |
| Waputik Mountains | 2 |
| Waputik Range | 2 |
| Cordillera Central | 2 |
| Mont Blanc massif | 2 |
| Lepontine Alps | 2 |
| Trans-Mexican Volcanic Belt | 2 |
| Southern Alps / Kā Tiritiri o te Moana | 2 |
| Central Kamnik–Savinja Alps | 2 |
| Uri Alps | 2 |
| Beartooth Mountains | 2 |
| Big Horn Mountains | 2 |
| California Cascades | 2 |
| Chigmit Mountains | 2 |
| Inconsolable Range | 2 |
| Kings-Kern Divide | 2 |
| Mummy Range | 2 |

## Gaps

- Route-level coverage comes from OpenBeta only, and its alpine climbs are almost all in the United States and Canada.
- A route publishes only under a published objective. When the unit correction moved a United States objective into research, its routes moved with it: 1,331 of 1,611 routes publish.
- The Himalayan Database is not ingested: its licence forbids distributing any part of its data. It stays a manual reference.
- Camptocamp.org and the American Alpine Journal are not ingested: bulk extraction needs permission. They are link targets only.
- OSM glacier, ridge and climbing evidence is deferred: a second world extract pass would compete with a running climbing harvest.
- English Wikipedia and Wikidata are one lineage, not two; only OpenBeta adds an independent lineage.
- Environment evidence can come from a classified alpine range (scripts/alpine/alpine-ranges.json). The list is short and matched on the Wikidata range name, so a sub-range that is not in it gets no range points.
- A summit with no route, no glacier within 5 km and no alpine-range match stays a research candidate, however well known it is: K2 (score 68) and Aconcagua (no first-ascent statement in Wikidata, score 57) are not published.
- Heights are metres. A value above 8,848.86 is read as feet in the bulk pass, and every object near the gate is re-read with the unit its Wikidata statement states. A value with no stated unit keeps the source number, is marked (bound), and is not published.
- Region is resolved from Natural Earth admin-1 for published rows only; an empty region means the lookup found no unit.
- Existence is not access: no row makes a claim about permission, closure or conditions.
