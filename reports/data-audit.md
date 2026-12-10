# Terrane data audit

Read-only audit, 2026-12-10. No data was changed: no row edited, deleted or added, and every count is unchanged.

The full lists behind every count are in [data-audit.json](data-audit.json). Segments are worst first.

**How the checks were run**

- Coordinates: a point is *whole degree* when both numbers are integers (the shape OpenBeta uses for a regional default), and *missing* when absent or 0,0.
- Country and region: the point is tested against Natural Earth 1:10m boundaries. A point outside its country by less than 2 km is reported as "on the border", not as an error.
- Sections and families are a climbing idea only; the other segments mark that check not applicable.
- Same or near-identical name: one country and region, name equal after removing case, accents, punctuation and a leading article, or 90% similar.
- Close pairs: two published rows less than 200 m apart with different names, ignoring a row and its own ancestors.
- Published rows per segment: climbing map points, activity places, public-access cave systems (one point each), peak records, ferrata routes, alpine objectives.

| # | Segment | Rows | Published | Whole degree / missing | Wrong country / region | Section families with no point | Same-name groups / near pairs | Pairs under 200 m | Inverted | Duplicate / no id | Broken names |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Climbing | 49,785 | 9,142 | 33 / 0 | 1 / 12 | 65 | 136 / 2,632 | 26,345 | 64 | 1 / 8,015 | 19 |
| 2 | Peaks | 6,314 | 6,314 | 0 / 0 | 38 / 0 | n/a | 116 / 88 | 20 | 0 | 0 / 0 | 0 |
| 3 | Via ferrata | 2,061 | 2,061 | 0 / 0 | 0 / 0 | n/a | 86 / 66 | 1,072 | 0 | 0 / 0 | 3 |
| 4 | Activity places | 990 | 990 | 2 / 0 | 0 / 10 | n/a | 0 / 76 | 19 | 0 | 0 / 0 | 0 |
| 5 | Caves | 72,951 | 502 | 0 / 0 | 0 / 0 | n/a | 3 / 0 | 5 | 0 | 0 / 306 | 15 |
| 6 | Alpine | 463 | 463 | 0 / 0 | 1 / 0 | n/a | 1 / 0 | 4 | 0 | 0 / 0 | 0 |

---

## 1. Climbing — worst

Files: `data/climbing-spots/0.json` … `data/climbing-spots/31.json`. 49,785 rows; 9,142 rows are map points; 223 rows are sections.

- **Coordinates: 0 missing, 33 whole degree.** This is the known set. Examples: `The Pass` (-29, 24) in Rocklands, `Hampi` (20, 77) in Karnataka, `Nordwand` (51, 9) in Germany. They keep their page and their count, but the map drops them.
- **Country and region: 1 wrong country, 12 wrong regions, 248 points just outside their country.** `El Huevo` is labelled Spain but sits at 36.10119, 5.78655, inside Algeria. 10 of the 12 region misses are whole-degree rows (`Fredericton` in New Brunswick is at 60, -95). The two that are not: `Lamar Valley` is labelled Wyoming but its point at 47.8117, -112.18276 is in Montana, and `Monte Calisio` is labelled Trento at 42.83, 12.83. The 248 border rows are coastal cliffs and points (`Morro do Maluf`, Brazil), not clear errors.
- **Sections: the rule holds.** No section holds a map point. But 65 crag families ship sections and no point of their own, so the family never appears on the map (`South Side Crags (CLOSED)`, West Virginia, 5 sections; `Mastigouche`, Quebec, 2). 138 other parent rows publish several child points; the largest publishes 36.
- **Same name: 136 identical-name groups, 2,632 near-identical pairs.** Examples: `Szara Płyta` twice in Poland, 30 km apart; `Strażnica` twice in Poland, 410 km apart; `Ślimak` twice in Poland.
- **Close pairs: 26,345 under 200 m, 131 on one exact coordinate.** `Hueco Arete`, `Swallow Cave`, `Mud Puddles` and `Whirlpool Boulder` all sit at -32.08091, 19.05341. 1,901 pairs are under 20 m. Most of the rest are sibling crags in one area, which is expected.
- **Inverted names: 64.** `Palisades, The`, `Buttermilks, The`, `Painted Wall, The`, `Swine (aka Enola Hill), The`. The app already moves the article on display; the data is still inverted.
- **Mountain Project ids: 1 duplicate, 8,015 map points without one.** Id `108093237` is used by `Cedar Bluff` in Illinois and by `Cedar Bluff` in Kansas. The 8,015 rows carry an OpenBeta/OSM key only, so they have no Mountain Project link.
- **Broken names: 19.** 13 double spaces (`Area 2:  The Shelf Road Wall`) and 6 trailing marks (`Stone Door @ Savage Gulf State Park.`, `Buck Mt.`, `*Joshua Tree Bouldering*`).

## 2. Peaks

Files: `src/data/summits.ts` (rosters) and `src/data/worldSummits.ts`, from `data/world-summits.json`. 6,314 published records. Only 62 of them are doability-verified.

- **Coordinates: 0 missing, 0 whole degree.** The catalogue already drops a summit with no real point.
- **Country and region: 38 outside their country, 172 on a border, 8 rows whose country name has no boundary** (`South Georgia and the South Sandwich Islands`, `Israeli-occupied territories`). Clear errors: `Shispare` is labelled Pakistan at lat 6.44083 (the summit is at 36.44); `Palomar Mountain` is labelled Mexico at 33.36348, -116.83639, which is California. The rest are overseas territories and border peaks (`Mount Paget`, `Green Mountain`). Region cannot be checked: 5,990 of 6,314 records carry no region at all.
- **Sections: not applicable.** A peak has no sections.
- **Same name: 116 identical-name groups, 88 near-identical pairs.** `A' Chailleach` appears twice in Scotland at two different Munros; `Beichle` and `Beichlen` are 31 m apart.
- **Close pairs: 20 under 200 m, 9 on one exact coordinate.** `Mount Arrowhead` and `Mount Verstovia` share 57.0589, -135.265; `McDonald Peak` and `Mount Calowahcan` share 47.3828, -113.919; `Hüiten Peak` (Mongolia) and `Tavan Bogd` (Russia) share 49.14583, 87.81917.
- **Inverted names: 0.**
- **Ids: 0 duplicates, 0 missing.** The slug is the id.
- **Broken names: 0.**

## 3. Via ferrata

Files: `src/data/ferrata/routes/*.json`. 2,061 routes.

- **Coordinates: 0 missing, 0 whole degree.**
- **Country: 0 outside, 29 on a border.** No region field is populated, so the region check cannot run.
- **Sections: not applicable as a field, but see close pairs.** One via ferrata arrives as several OSM way sections.
- **Same name: 86 identical-name groups, 66 near-identical pairs.** `Aljaževa` twice in Slovenia, 6 m apart (`way/816171608` and `way/420258162`); `Alte Westwand` twice in Austria, 204 km apart; `Via Ferrata Hoblík - ľavý variant` and `- pravý variant`, 2 m apart.
- **Close pairs: 1,072 under 200 m, 233 under 20 m.** `Jacky` and `Rösenrot` in Austria are 0.2 m apart; `July` and `Rosenkavalier` are 0.2 m apart. This is the segment's main defect: sections of one route ship as separate routes.
- **Inverted names: 0.**
- **Ids: 0 duplicates, 0 missing.** The OSM type and id is the id.
- **Broken names: 3.** `O.L.B.` and `Vía Ferrata John Hogbin Tramo 4 K3+` end in a mark; `SÄULECK - KLETTERSTEIG` is all caps.

## 4. Activity places

File: `data/activity-places.json`. 990 places.

- **Coordinates: 0 missing, 2 whole degree.** `Boundary Waters Canoe Area Wilderness` (48, -91) and `Hayduke Trail` (38, -111).
- **Country and region: 0 outside, 10 wrong regions, 42 on a border, 3 in an overseas territory.** `Slave River` is labelled Alberta but its point at 61.33, -113.61 is in the Northwest Territories; `North Country Trail` is labelled Ohio at 42.93, -85.34 in Michigan; `Lake Michigan` is labelled Indiana at 44.0, -86.75 in Michigan. 18 rows name two countries (`Zambia / Zimbabwe`).
- **Sections: not applicable.**
- **Same name: 0 identical, 76 near-identical pairs.** `MTB Downhills Schienerberg black`, `- blue` and `- red` sit 5 to 8 m apart.
- **Close pairs: 19 under 200 m, 2 on one exact coordinate.** `Paugussett Trail` and `Pomperaug Trail` share 41.38, -73.16; `Nipissing-North Arm Orienteering Trail` and `The Massasauga Provincial Park` share 45.226, -80.056.
- **Inverted names: 0.**
- **Ids: 0 duplicates, 0 missing.**
- **Broken names: 0.**

## 5. Caves

Files: `data/caves/0.json` … `data/caves/31.json`. 72,951 rows; 502 public-access cave systems publish, one point each.

- **Coordinates: 0 missing, 0 whole degree among the 502.**
- **Country: 0 outside, 5 on a border.** There is no region field.
- **Sections: not applicable.** Entrances already group into one point per system.
- **Same name: 3 identical-name groups, 0 near-identical.** `Gruta de las Maravillas` appears in Spain at 41.21131, -1.83305 and at 37.89106, -6.56586; `Crystal Cave` appears twice.
- **Close pairs: 5 under 200 m.** `Sorbas' Caves` and `Cueva del Tesoro` in Spain are 5.6 m apart; `Trezkinn Cave` and `Donna Cave` in Australia are 86 m apart; `Σπήλαια Διρού` and `Σπήλαιο Αλεπότρυπα` are 143 m apart.
- **Inverted names: 0.**
- **Ids: 0 duplicates, 306 of 502 without an OSM id.** Those rows carry only the generated `h…` key, so there is no source element to open.
- **Broken names: 15 published rows with an empty name.** Examples: `n5252813152` (United Kingdom), `n9868791680` (Turkey), `n9688458145` (France).

## 6. Alpine

Files: `src/data/alpine/objectives/*.json`; routes in `src/data/alpine/routes/*.json`. 463 objectives, 1,331 routes.

- **Coordinates: 0 missing, 0 whole degree.** All 1,331 routes have a coordinate.
- **Country: 1 outside, 6 on a border.** `Mawson Peak` is labelled Australia at -53.104444, 73.517778, which is Heard Island, an Australian territory outside the mainland outline; the border rows are real (`Blinnenhorn` Switzerland, `Hochgall` Italy). 382 rows had a testable region, and none failed.
- **Sections: not applicable.**
- **Same name: 1 identical-name group, 0 near-identical pairs.** `Mount Morgan` twice in California: `Q6922255` at 37.4053, -118.733 and `Q6922256` at 37.5113, -118.78.
- **Close pairs: 4 under 200 m.** `South Sister` and `Three Sisters` are 72 m apart (group name against summit name); `Mount Fraser` and `Simon Peak` are 54 m apart.
- **Inverted names: 0.**
- **Ids: 0 duplicates, 0 missing.** The Wikidata QID is the id.
- **Broken names: 0.**

---

## Which segment is worst, and what I would fix first

**Climbing is worst.** It carries every defect class at once, at the largest scale: 33 whole-degree points, one wrong country, a duplicated Mountain Project id, 64 inverted names, 65 crag families with no map point, and 131 pairs of different crags on one coordinate.

**Fix first: the 33 whole-degree climbing rows.** Each one is a regional default, so the catalogue shows a page with a wrong place (Hampi at 20, 77 sits 500 km from Hampi). Ten of them also fail their region check, so one pass of real coordinates clears both defects. Right after that, the 131 climbing pairs that share one coordinate: those put two pins on one spot and hide one place behind the other.

**Quick wins elsewhere:** the 15 empty cave names, the duplicated `Cedar Bluff` Mountain Project id, and the ferrata section pairs, before the International crawl adds more rows of the same shape.
