# Via ferrata duplicate pairs

Generated 2026-12-11 by `python3 scripts/ferrata/run.py fold`.

One row is one route. This report lists every pair of ferrata rows less than
200 m apart, the folds this data allows, and every pair that stays two rows.

## What was measured

- Published rows: **2,061**
- Pairs under 200 m (great-circle distance between row points): **1,116**
- Pairs under 20 m: **235**
- Pairs under 1 m: **9**

The audit in `reports/data-audit.md` counted 1,072 close pairs. It lists a
pair with one identical name in its same-name section instead, so:
1,072 + 44 identical-name pairs = 1,116.

## The four groups

| Group | Pairs | Share |
| --- | ---: | ---: |
| One exact coordinate | 0 | 0.0% |
| Same name | 44 | 3.9% |
| One name inside the other | 35 | 3.1% |
| Different names at different points | 1,037 | 92.9% |

### One exact coordinate

No pair shares one coordinate. The three nearest pairs differ in the
sixth decimal of a degree, which is under one metre:

| Distance | Row A | Row B |
| ---: | --- | --- |
| 0.2 m | Jacky | Rösenrot |
| 0.2 m | July | Rosenkavalier |
| 0.3 m | Schneaggle | Schneaggle: Rechte Variante |

### Same name

One name on two or more rows close together. This is the largest certain
defect: OpenStreetMap splits one route into ways, and the build keeps one
row per way when the gap between the ways is more than 25 m.

| Distance | Row A | Row B |
| ---: | --- | --- |
| 5.9 m | Aljaževa | Aljaževa |
| 24.2 m | Gr. Priel Nordgrat | Gr. Priel Nordgrat |
| 26.7 m | Knott Klettersteig | Knott Klettersteig |
| 28.4 m | Wildenauersteig | Wildenauersteig |
| 31.7 m | Ferrata de Moiry | Ferrata de Moiry |
| 35.1 m | Klettersteig Via Kapf | Klettersteig Via Kapf |
| 37.2 m | Knott Klettersteig | Knott Klettersteig |
| 37.6 m | Draschgrat | Draschgrat |

### One name inside the other

| Distance | Row A | Row B | Reason it stays |
| ---: | --- | --- | --- |
| 0.3 m | Schneaggle | Schneaggle: Rechte Variante | the longer name adds a variant word, so it is an alternative line |
| 1.0 m | Klemmkeil | Klemmkeil Direkt | the longer name adds a variant word, so it is an alternative line |
| 1.3 m | Le toit | Le toit direct | the longer name adds a variant word, so it is an alternative line |
| 2.2 m | #Schlegeis 131 | #Schlegeis 131 Variante C/D | the longer name adds a variant word, so it is an alternative line |
| 11.2 m | Knott Klettersteig | Knott Klettersteig Variante | the longer name adds a variant word, so it is an alternative line |
| 20.3 m | Kleine Scharte (B) | Kleine Scharte (B/C) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 24.1 m | Todtnauer Klettersteig | Todtnauer Klettersteig Notausstieg | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 27.3 m | Reintaler See Klettersteig | Reintaler See Klettersteig (E Variante) | the longer name adds a variant word, so it is an alternative line |
| 28.5 m | Steinwand Klettersteig | Steinwand Klettersteig Rechte Variante | the longer name adds a variant word, so it is an alternative line |
| 35.7 m | Fingersteig | Fingersteig Notausstieg | the longer name adds an approach, exit or descent word, so it is another part of the way |

### Different names at different points

Two named routes at one wall, or a route and its approach, exit or summit
point. Only a name can tell them apart, and the names differ, so no fold is
certain here. The example nearest to one point:

| Distance | Row A | Row B |
| ---: | --- | --- |
| 0.2 m | Jacky | Rösenrot |
| 0.2 m | July | Rosenkavalier |
| 0.5 m | Kuli | Pech Gehabt |
| 0.6 m | Bildungsblick | Bildungsschock |
| 0.6 m | Carevo novo ruho | Nek bu priroda |
| 0.7 m | Hochgefühl | Kleiner Träumer |
| 0.8 m | Banzek | Carevo novo ruho |
| 0.9 m | Coconut | Happy Day |

## What was folded

**43** rows folded into **39** parents.
The parent keeps its own name, coordinate, geometry, grade and source.
The child's identity stays on the parent under `foldedRoutes`, and its
address is in `src/data/ferrata/folded.json`.

| Rule | Folded rows |
| --- | ---: |
| same name twice | 42 |
| section on the parent line | 1 |

| Kept row | Folded row | Distance | Rule | Evidence |
| --- | --- | ---: | --- | --- |
| Aljaževa (`aljazeva-2`) | Aljaževa (`aljazeva`) | 5.9 m | same name twice | one name `Aljaževa` on 2 rows, 5.9 m apart |
| Bankerl-Steig (`bankerl-steig-2`) | Bankerl-Steig (`bankerl-steig`) | 94.8 m | same name twice | one name `Bankerl-Steig` on 2 rows, 94.8 m apart |
| Bärenlochsteig (`barenlochsteig`) | Bärenlochsteig (`barenlochsteig-2`) | 55.7 m | same name twice | one name `Bärenlochsteig` on 2 rows, 55.7 m apart |
| Draschgrat (`draschgrat-2`) | Draschgrat (`draschgrat`) | 37.6 m | same name twice | one name `Draschgrat` on 2 rows, 37.6 m apart |
| Eichertsteig (`eichertsteig-2`) | Eichertsteig (`eichertsteig`) | 147.9 m | same name twice | one name `Eichertsteig` on 2 rows, 147.9 m apart |
| El Chorro Via Ferrata (`el-chorro-via-ferrata-2`) | El Chorro Via Ferrata (`el-chorro-via-ferrata`) | 134.2 m | same name twice | one name `El Chorro Via Ferrata` on 2 rows, 134.2 m apart |
| F9 (`f9-2`) | F9 (`f9`) | 66.5 m | same name twice | one name `F9` on 2 rows, 66.5 m apart |
| Ferrata de Moiry (`ferrata-de-moiry`) | Ferrata de Moiry (`ferrata-de-moiry-2`) | 31.7 m | same name twice | one name `Ferrata de Moiry` on 2 rows, 31.7 m apart |
| Fredsteig (`fredsteig-2`) | Fredsteig (`fredsteig`) | 91.5 m | same name twice | one name `Fredsteig` on 2 rows, 91.5 m apart |
| Geiler Hengst (`geiler-hengst`) | Geiler Hengst (`geiler-hengst-2`) | 153.3 m | same name twice | one name `Geiler Hengst` on 2 rows, 153.3 m apart |
| Georg Jäger-Steig (`georg-jager-steig`) | Georg Jäger-Steig (`georg-jager-steig-2`) | 108.4 m | same name twice | one name `Georg Jäger-Steig` on 4 rows, 108.4 m apart |
| Georg Jäger-Steig (`georg-jager-steig`) | Georg Jäger-Steig (`georg-jager-steig-3`) | 334.0 m | same name twice | one name `Georg Jäger-Steig` on 4 rows, 334.0 m apart |
| Georg Jäger-Steig (`georg-jager-steig`) | Georg Jäger-Steig (`georg-jager-steig-4`) | 283.8 m | same name twice | one name `Georg Jäger-Steig` on 4 rows, 283.8 m apart |
| Gr. Priel Nordgrat (`gr-priel-nordgrat-2`) | Gr. Priel Nordgrat (`gr-priel-nordgrat`) | 24.2 m | same name twice | one name `Gr. Priel Nordgrat` on 2 rows, 24.2 m apart |
| Grafenbergsteig (`grafenbergsteig-3`) | Grafenbergsteig (`grafenbergsteig`) | 74.8 m | same name twice | one name `Grafenbergsteig` on 3 rows, 74.8 m apart |
| Grafenbergsteig (`grafenbergsteig-3`) | Grafenbergsteig (`grafenbergsteig-2`) | 85.6 m | same name twice | one name `Grafenbergsteig` on 3 rows, 85.6 m apart |
| Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | 74.4 m | same name twice | one name `Hirschinger-Klettersteig (B/C)` on 2 rows, 74.4 m apart |
| Hohe Mut Klettersteig (`hohe-mut-klettersteig-2`) | Hohe Mut Klettersteig (`hohe-mut-klettersteig`) | 150.3 m | same name twice | one name `Hohe Mut Klettersteig` on 2 rows, 150.3 m apart |
| Igbulli-Steig (`igbulli-steig-2`) | Igbulli-Steig (`igbulli-steig`) | 85.7 m | same name twice | one name `Igbulli-Steig` on 2 rows, 85.7 m apart |
| Karl-Kantner-Steig (`karl-kantner-steig`) | Karl-Kantner-Steig (`karl-kantner-steig-2`) | 68.3 m | same name twice | one name `Karl-Kantner-Steig` on 2 rows, 68.3 m apart |
| Klettersteig Michel (`klettersteig-michel-2`) | Klettersteig Michel (`klettersteig-michel`) | 122.2 m | same name twice | one name `Klettersteig Michel` on 2 rows, 122.2 m apart |
| Klettersteig Talbach (`klettersteig-talbach`) | Klettersteig (`klettersteig-4`) | 73.3 m | section on the parent line | 100% of its line lies on `Klettersteig Talbach` within 25 m, 73.3 m apart |
| Klettersteig Via Kapf (`klettersteig-via-kapf`) | Klettersteig Via Kapf (`klettersteig-via-kapf-2`) | 35.1 m | same name twice | one name `Klettersteig Via Kapf` on 2 rows, 35.1 m apart |
| Knott Klettersteig (`knott-klettersteig`) | Knott Klettersteig (`knott-klettersteig-2`) | 26.7 m | same name twice | one name `Knott Klettersteig` on 3 rows, 26.7 m apart |
| Knott Klettersteig (`knott-klettersteig`) | Knott Klettersteig (`knott-klettersteig-3`) | 58.0 m | same name twice | one name `Knott Klettersteig` on 3 rows, 58.0 m apart |
| Lärchenturm Klettersteig (`larchenturm-klettersteig-2`) | Lärchenturm Klettersteig (`larchenturm-klettersteig`) | 113.0 m | same name twice | one name `Lärchenturm Klettersteig` on 2 rows, 113.0 m apart |
| Mala Paklenica (`mala-paklenica-2`) | Mala Paklenica (`mala-paklenica`) | 103.8 m | same name twice | one name `Mala Paklenica` on 2 rows, 103.8 m apart |
| Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c-2`) | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c`) | 58.1 m | same name twice | one name `Mauskarspitze Klettersteig (C)` on 2 rows, 58.1 m apart |
| percorso alpinistico del Pointisel (`percorso-alpinistico-del-pointisel`) | percorso alpinistico del Pointisel (`percorso-alpinistico-del-pointisel-2`) | 197.9 m | same name twice | one name `percorso alpinistico del Pointisel` on 2 rows, 197.9 m apart |
| Preinerwandsteig (`preinerwandsteig`) | Preinerwandsteig (`preinerwandsteig-2`) | 76.5 m | same name twice | one name `Preinerwandsteig` on 2 rows, 76.5 m apart |
| Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c-2`) | Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c`) | 92.8 m | same name twice | one name `Rock Metal Climbing (B/C)` on 2 rows, 92.8 m apart |
| Sentiero degli stradini (`sentiero-degli-stradini-2`) | Sentiero degli stradini (`sentiero-degli-stradini`) | 38.1 m | same name twice | one name `Sentiero degli stradini` on 2 rows, 38.1 m apart |
| Via Ferrada Cala del Molí (`via-ferrada-cala-del-moli-2`) | Via Ferrada Cala del Molí (`via-ferrada-cala-del-moli`) | 38.4 m | same name twice | one name `Via Ferrada Cala del Molí` on 2 rows, 38.4 m apart |
| Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | 111.8 m | same name twice | one name `Via Ferrata Arenazzo` on 2 rows, 111.8 m apart |
| Via Ferrata Bec Valletta (`via-ferrata-bec-valletta-2`) | Via Ferrata Bec Valletta (`via-ferrata-bec-valletta-3`) | 104.9 m | same name twice | one name `Via Ferrata Bec Valletta` on 2 rows, 104.9 m apart |
| Via Ferrata Croda Rossa (`via-ferrata-croda-rossa`) | Via Ferrata Croda Rossa (`via-ferrata-croda-rossa-2`) | 97.5 m | same name twice | one name `Via Ferrata Croda Rossa` on 2 rows, 97.5 m apart |
| Via Ferrata des Lacs Robert (`via-ferrata-des-lacs-robert-2`) | Via Ferrata des Lacs Robert (`via-ferrata-des-lacs-robert`) | 73.1 m | same name twice | one name `Via Ferrata des Lacs Robert` on 2 rows, 73.1 m apart |
| Via Ferrata di Casimiro (`via-ferrata-di-casimiro-2`) | Via Ferrata di Casimiro (`via-ferrata-di-casimiro`) | 161.4 m | same name twice | one name `Via Ferrata di Casimiro` on 2 rows, 161.4 m apart |
| Via ferrata "Fortica" (`via-ferrata-fortica`) | Via ferrata "Fortica" (`via-ferrata-fortica-2`) | 184.1 m | same name twice | one name `Via ferrata "Fortica"` on 2 rows, 184.1 m apart |
| Via Ferrata Zandonella (`via-ferrata-zandonella-2`) | Via Ferrata Zandonella (`via-ferrata-zandonella`) | 193.5 m | same name twice | one name `Via Ferrata Zandonella` on 2 rows, 193.5 m apart |
| Wienersteig (`wienersteig-2`) | Wienersteig (`wienersteig`) | 96.8 m | same name twice | one name `Wienersteig` on 2 rows, 96.8 m apart |
| Wildenauersteig (`wildenauersteig-2`) | Wildenauersteig (`wildenauersteig`) | 28.4 m | same name twice | one name `Wildenauersteig` on 2 rows, 28.4 m apart |
| Wilder-Kaiser-Steig (`wilder-kaiser-steig-2`) | Wilder-Kaiser-Steig (`wilder-kaiser-steig`) | 59.2 m | same name twice | one name `Wilder-Kaiser-Steig` on 2 rows, 59.2 m apart |

## What was left, and why

**1,015** pairs stay two rows. Nothing here is folded.

### A row whose name sits inside another name

| Distance | Shorter name | Longer name | Why it stays |
| ---: | --- | --- | --- |
| 0.3 m | Schneaggle | Schneaggle: Rechte Variante | the longer name adds a variant word, so it is an alternative line |
| 1.0 m | Klemmkeil | Klemmkeil Direkt | the longer name adds a variant word, so it is an alternative line |
| 1.3 m | Le toit | Le toit direct | the longer name adds a variant word, so it is an alternative line |
| 2.2 m | #Schlegeis 131 | #Schlegeis 131 Variante C/D | the longer name adds a variant word, so it is an alternative line |
| 11.2 m | Knott Klettersteig | Knott Klettersteig Variante | the longer name adds a variant word, so it is an alternative line |
| 20.3 m | Kleine Scharte (B) | Kleine Scharte (B/C) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 24.1 m | Todtnauer Klettersteig | Todtnauer Klettersteig Notausstieg | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 27.3 m | Reintaler See Klettersteig | Reintaler See Klettersteig (E Variante) | the longer name adds a variant word, so it is an alternative line |
| 28.5 m | Steinwand Klettersteig | Steinwand Klettersteig Rechte Variante | the longer name adds a variant word, so it is an alternative line |
| 35.7 m | Fingersteig | Fingersteig Notausstieg | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 36.5 m | Tauernblick Klettersteig (C) | Tauernblick Klettersteig (C/D) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 45.2 m | Kaiser-Max-Klettersteig | Kaiser-Max-Klettersteig (via Ferrata) | the two lines do not overlap, so they can be two routes |
| 47.5 m | Übungsklettersteig St. Adolari | Übungsklettersteig St. Adolari II (D/E) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 48.7 m | Klettersteig Leogang Nord (C-D) | Klettersteig Leogang Nord (C-D) Teufelsloch-Variante | the longer name adds a variant word, so it is an alternative line |
| 52.3 m | Steinwand Klettersteig | Steinwand Klettersteig Hauptroute | one row is a point route that names the whole line, not a section of it |
| 52.9 m | St. Magdalena Klettersteig | St. Magdalena Klettersteig - Variante E | the longer name adds a variant word, so it is an alternative line |
| 54.4 m | Via Ferrata Jerm'n | Via Ferrata Jerm'n Exit | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 61.5 m | Steinwand Klettersteig | Steinwand Klettersteig Linke Variante | the longer name adds a variant word, so it is an alternative line |
| 65.8 m | Tirolersteig | Tirolersteig Variante | the longer name adds a variant word, so it is an alternative line |
| 73.4 m | Via ferrata El Ranero | Via ferrata El Ranero II | the names differ only by a grade, so one row cannot be dropped without losing it |
| 79.8 m | Sdc | Sdc p1-2 | the longer name adds a pitch number, so it is a part of the route |
| 84.6 m | Via Ferrata Crepa Neigra | Via Ferrata Crepa Neigra - Variante prima cima | the longer name adds a variant word, so it is an alternative line |
| 86.5 m | Übungsklettersteig St. Adolari | Übungsklettersteig St. Adolari I (C/D) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 87.6 m | Übungsklettersteig St. Adolari | Übungsklettersteig St. Adolari IV (C) | the names differ only by a grade, so one row cannot be dropped without losing it |
| 111.7 m | Via Cordata | Via cordata de chabloz | the two lines do not overlap, so they can be two routes |
| 136.4 m | Tabaretta Klettersteig | Tabaretta-Klettersteig - Via ferrata di Punta Tabaretta | one row is a point route that names the whole line, not a section of it |
| 143.9 m | Tegelbergsteig | Tegelbergsteig (Einstieg) | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 144.3 m | Kitzlochklamm Klettersteig | Kitzlochklamm Klettersteig Klammfloh | the two lines do not overlap, so they can be two routes |
| 157.0 m | Ferrata Gianni Aglio | Ferrata Gianni Aglio (deviazione per Torre Aglio) | the longer name adds an approach, exit or descent word, so it is another part of the way |
| 172.3 m | Boèseekofel Klettersteig | Boèseekofel Klettersteig (Piz da Lech) | the two lines do not overlap, so they can be two routes |
| 187.4 m | Klettersteig Braunwald / Eggstöcke | Klettersteig Braunwald / Eggstöcke Teil1 | the two lines do not overlap, so they can be two routes |
| 196.3 m | Via Ferrata Tomaselli Klettersteig | Via Ferrata Tomaselli Klettersteig - Abstieg | the longer name adds an approach, exit or descent word, so it is another part of the way |

### Different names at different points

Counted by the word that separates the names:

| Shape | Pairs |
| --- | ---: |
| two different named routes at one wall | 911 |
| a variant or direct line | 57 |
| an approach, exit or descent row | 15 |

Every pair is in the appendix, with the distance and the decision.

## Counts

| Measure | Before | After |
| --- | ---: | ---: |
| Published via ferrata rows | 2,061 | 2,018 |
| Rows with geometry | 2,061 | 2,018 |
| Pairs under 200 m | 1,116 | 1,015 |

## Appendix: every pair under 200 m

| Distance | Row A | Row B | Decision |
| ---: | --- | --- | --- |
| 0.2 m | Jacky (`jacky`) | Rösenrot (`rosenrot`) | left |
| 0.2 m | July (`july`) | Rosenkavalier (`rosenkavalier`) | left |
| 0.3 m | Schneaggle (`schneaggle`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 0.5 m | Kuli (`kuli`) | Pech Gehabt (`pech-gehabt`) | left |
| 0.6 m | Bildungsblick (`bildungsblick`) | Bildungsschock (`bildungsschock`) | left |
| 0.6 m | Carevo novo ruho (`carevo-novo-ruho`) | Nek bu priroda (`nek-bu-priroda`) | left |
| 0.7 m | Hochgefühl (`hochgefuhl`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 0.8 m | Banzek (`banzek`) | Carevo novo ruho (`carevo-novo-ruho`) | left |
| 0.9 m | Coconut (`coconut`) | Happy Day (`happy-day`) | left |
| 1.0 m | Klemmkeil (`klemmkeil`) | Klemmkeil Direkt (`klemmkeil-direkt`) | left |
| 1.1 m | Fredsteig (`fredsteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 1.1 m | Gipfelsturm (`gipfelsturm`) | Verticale (`verticale`) | left |
| 1.2 m | Banzek (`banzek`) | Nek bu priroda (`nek-bu-priroda`) | left |
| 1.3 m | Le toit (`le-toit`) | Le toit direct (`le-toit-direct`) | left |
| 1.4 m | Goldbichl (`goldbichl`) | Klemmkeil (`klemmkeil`) | left |
| 1.4 m | Klemmkeil (`klemmkeil`) | Verticale (`verticale`) | left |
| 1.6 m | Klemmkeil Direkt (`klemmkeil-direkt`) | Verticale (`verticale`) | left |
| 1.6 m | Na rupu (`na-rupu`) | Nek bu priroda (`nek-bu-priroda`) | left |
| 2.0 m | Coconut (`coconut`) | Hochgefühl (`hochgefuhl`) | left |
| 2.0 m | Pehofer-Aufschwung (`pehofer-aufschwung`) | Staiger-Fenster (`staiger-fenster`) | left |
| 2.0 m | Via Ferrata Hoblík - ľavý variant (`via-ferrata-hoblik-lavy-variant`) | Via Ferrata Hoblík - pravý variant (`via-ferrata-hoblik-pravy-variant`) | left |
| 2.1 m | Goldbichl (`goldbichl`) | Klemmkeil Direkt (`klemmkeil-direkt`) | left |
| 2.2 m | #Schlegeis 131 (`schlegeis-131`) | #Schlegeis 131 Variante C/D (`schlegeis-131-variante-c-d`) | left |
| 2.3 m | Carevo novo ruho (`carevo-novo-ruho`) | Na rupu (`na-rupu`) | left |
| 2.3 m | Gipfelsturm (`gipfelsturm`) | Klemmkeil (`klemmkeil`) | left |
| 2.4 m | Lanový most (`lanovy-most`) | Traverz (`traverz`) | left |
| 2.4 m | Seilkommando (`seilkommando`) | Tamas (`tamas`) | left |
| 2.6 m | Hennes-Steig (`hennes-steig`) | Karolasteig (`karolasteig`) | left |
| 2.6 m | Klettersteig Julius (`klettersteig-julius`) | Klettersteig Karl (`klettersteig-karl`) | left |
| 2.7 m | Banzek (`banzek`) | Na rupu (`na-rupu`) | left |
| 2.7 m | Coconut (`coconut`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 2.8 m | Gipfelsturm (`gipfelsturm`) | Klemmkeil Direkt (`klemmkeil-direkt`) | left |
| 2.8 m | Goldbichl (`goldbichl`) | Verticale (`verticale`) | left |
| 2.9 m | Eva Steig (`eva-steig`) | Tamas (`tamas`) | left |
| 2.9 m | Happy Day (`happy-day`) | Hochgefühl (`hochgefuhl`) | left |
| 3.5 m | Eva Steig (`eva-steig`) | Seilkommando (`seilkommando`) | left |
| 3.5 m | Gipfelsturm (`gipfelsturm`) | Goldbichl (`goldbichl`) | left |
| 3.6 m | Happy Day (`happy-day`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 3.7 m | Gipfelsturm (`gipfelsturm`) | Pumuckl (`pumuckl`) | left |
| 3.8 m | Kinderzimmer Productions (`kinderzimmer-productions`) | Vodoochild (`vodoochild`) | left |
| 3.8 m | Kleine Scharte (B) (`kleine-scharte-b`) | Kleine Scharte (D/E) (`kleine-scharte-d-e`) | left |
| 3.9 m | Brid (A/12) (`brid-a-12`) | Na rupu (`na-rupu`) | left |
| 3.9 m | Heindlpfeiler (`heindlpfeiler`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 4.0 m | La Puta Ruina (`la-puta-ruina`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 4.0 m | Lanový most (`lanovy-most`) | Výstupová (`vystupova`) | left |
| 4.0 m | Por Compromiso (`por-compromiso`) | Ten Sociedad (`ten-sociedad`) | left |
| 4.3 m | La Pava de Alejo (`la-pava-de-alejo`) | La Puta Ruina (`la-puta-ruina`) | left |
| 4.3 m | Pumuckl (`pumuckl`) | Verticale (`verticale`) | left |
| 4.4 m | Abseilpiste (`abseilpiste`) | Memory (`memory`) | left |
| 4.4 m | Draschgrat (`draschgrat-2`) | Duettsteig (`duettsteig`) | left |
| 4.6 m | Por Compromiso (`por-compromiso`) | Por Consiguiente (`por-consiguiente`) | left |
| 4.7 m | Brid (A/12) (`brid-a-12`) | Nek bu priroda (`nek-bu-priroda`) | left |
| 5.0 m | Staiger-Fenster (`staiger-fenster`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 5.0 m | Ten Sociedad (`ten-sociedad`) | Ten Suciedad (`ten-suciedad`) | left |
| 5.1 m | Brid (A/12) (`brid-a-12`) | Carevo novo ruho (`carevo-novo-ruho`) | left |
| 5.3 m | Diabolo (`diabolo`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 5.3 m | El Patito Feo (`el-patito-feo`) | Tuareg (`tuareg`) | left |
| 5.4 m | 2 - Mooskopf (`2-mooskopf`) | 6 - Faulkogel (`6-faulkogel`) | left |
| 5.4 m | Alte Westwand (`alte-westwand-2`) | Via Claudia (`via-claudia`) | left |
| 5.4 m | El Patito Feo (`el-patito-feo`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 5.4 m | Henne-Klettersteig Variante C (`henne-klettersteig-variante-c`) | Henne-Klettersteig Variante D (`henne-klettersteig-variante-d`) | left |
| 5.4 m | Mezcla (`mezcla`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 5.5 m | Lanová siet (`lanova-siet`) | Výzva (`vyzva`) | left |
| 5.6 m | Kleine Scharte (C) (`kleine-scharte-c`) | Kleine Scharte (D/E) (`kleine-scharte-d-e`) | left |
| 5.6 m | Klettersteig Drossen-Hex (`klettersteig-drossen-hex`) | Klettersteig Mooser-Mandl (`klettersteig-mooser-mandl`) | left |
| 5.7 m | Alte Westwand (`alte-westwand-2`) | via Helma (`via-helma`) | left |
| 5.7 m | El Mayor Alijo (`el-mayor-alijo`) | Tuareg (`tuareg`) | left |
| 5.7 m | Klemmkeil Direkt (`klemmkeil-direkt`) | Pumuckl (`pumuckl`) | left |
| 5.7 m | Pavúčia (`pavucia`) | Vtáčia (`vtacia`) | left |
| 5.8 m | Chiquitín (`chiquitin`) | Torero (`torero`) | left |
| 5.8 m | Klemmkeil (`klemmkeil`) | Pumuckl (`pumuckl`) | left |
| 5.9 m | Aljaževa (`aljazeva`) | Aljaževa (`aljazeva-2`) | folded into `aljazeva-2` |
| 5.9 m | Banzek (`banzek`) | Brid (A/12) (`brid-a-12`) | left |
| 5.9 m | Pavúčia (`pavucia`) | Traverz (`traverz`) | left |
| 6.0 m | Adasteig (`adasteig`) | Plattensteig (`plattensteig`) | left |
| 6.1 m | El Mayor Alijo (`el-mayor-alijo`) | La Pava de Alejo (`la-pava-de-alejo`) | left |
| 6.1 m | Kala Jugendklettersteig (`kala-jugendklettersteig`) | Kalo Jugendklettersteig (`kalo-jugendklettersteig`) | left |
| 6.1 m | Klettersteig David (`klettersteig-david`) | Klettersteig Emil (`klettersteig-emil`) | left |
| 6.1 m | Via ferrata Plein Vide 1 (`via-ferrata-plein-vide-1`) | Via ferrata Plein Vide 2 (`via-ferrata-plein-vide-2`) | left |
| 6.2 m | Chiquitín (`chiquitin`) | Diabolo (`diabolo`) | left |
| 6.2 m | GuSto (`gusto`) | Ricco di caprio (`ricco-di-caprio`) | left |
| 6.2 m | Via Ferrata Le Rocher de la Chaux: L'Oeil de l'Eléphant (`via-ferrata-le-rocher-de-la-chaux-l-oeil-de-l-elephant`) | Via Ferrata Le Rocher de la Chaux: La Tête de l’Eléphant (`via-ferrata-le-rocher-de-la-chaux-la-tete-de-l-elephant`) | left |
| 6.3 m | Knorren Nadel Klettersteig (`knorren-nadel-klettersteig`) | Steinbock Klettersteig (`steinbock-klettersteig`) | left |
| 6.3 m | Traverz (`traverz`) | Výstupová (`vystupova`) | left |
| 6.4 m | Ten Suciedad (`ten-suciedad`) | Varón Rojo (`varon-rojo`) | left |
| 6.6 m | Torero (`torero`) | Varón Rojo (`varon-rojo`) | left |
| 6.7 m | Pehofer-Aufschwung (`pehofer-aufschwung`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 6.7 m | Traverz (`traverz`) | Vtáčia (`vtacia`) | left |
| 6.8 m | Lanový most (`lanovy-most`) | Vtáčia (`vtacia`) | left |
| 7.1 m | Almroas (`almroas`) | Die "44" (`die-44`) | left |
| 7.1 m | Goldbichl (`goldbichl`) | Pumuckl (`pumuckl`) | left |
| 7.3 m | La nounours (`la-nounours`) | Victoire sur l'équeville (`victoire-sur-l-equeville`) | left |
| 7.3 m | Ravnogorska Ferata B (`ravnogorska-ferata-b`) | Ravnogorska ferata D (`ravnogorska-ferata-d`) | left |
| 7.4 m | Cărăbuș (`carabus`) | Greierele (`greierele`) | left |
| 7.5 m | Klettersteig Oldtimer (`klettersteig-oldtimer`) | Stöpselsteig (`stopselsteig`) | left |
| 7.7 m | Brezová (`brezova`) | Dubová (`dubova`) | left |
| 7.7 m | Kleine Scharte (B) (`kleine-scharte-b`) | Kleine Scharte (C) (`kleine-scharte-c`) | left |
| 7.8 m | Lanový most (`lanovy-most`) | Pavúčia (`pavucia`) | left |
| 7.8 m | Vtáčia (`vtacia`) | Výstupová (`vystupova`) | left |
| 7.9 m | Rösenrot (`rosenrot`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 8.0 m | Saxer Höhenweg (`saxer-hohenweg`) | Schwartenpfeiler (`schwartenpfeiler`) | left |
| 8.1 m | Lauf forest lauf, rock climb (`lauf-forest-lauf-rock-climb`) | Ulli, da tanzbodn is insa, rock climb (`ulli-da-tanzbodn-is-insa-rock-climb`) | left |
| 8.1 m | Via Claudia (`via-claudia`) | via Helma (`via-helma`) | left |
| 8.2 m | Jacky (`jacky`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 8.2 m | Rösenrot (`rosenrot`) | Schneaggle (`schneaggle`) | left |
| 8.3 m | La Pava de Alejo (`la-pava-de-alejo`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 8.4 m | Jacky (`jacky`) | Schneaggle (`schneaggle`) | left |
| 8.6 m | Übungsklettersteig (B) (`ubungsklettersteig-b`) | Übungsklettersteig (E) (`ubungsklettersteig-e`) | left |
| 8.7 m | Por Consiguiente (`por-consiguiente`) | Ten Sociedad (`ten-sociedad`) | left |
| 8.9 m | Heindlpfeiler (`heindlpfeiler`) | Staiger-Fenster (`staiger-fenster`) | left |
| 8.9 m | K vyhliadke (`k-vyhliadke`) | Lanový rebrík (`lanovy-rebrik`) | left |
| 9.1 m | Aljaževa (`aljazeva-2`) | Pot mojstranških veveric (`pot-mojstranskih-veveric`) | left |
| 9.1 m | Por Compromiso (`por-compromiso`) | Ten Suciedad (`ten-suciedad`) | left |
| 9.4 m | La Puta Ruina (`la-puta-ruina`) | Mezcla (`mezcla`) | left |
| 9.8 m | Cvičná (`cvicna`) | Vtáčia (`vtacia`) | left |
| 10.0 m | Happy Day (`happy-day`) | Schneaggle (`schneaggle`) | left |
| 10.2 m | Happy Day (`happy-day`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 10.3 m | Fredsteig (`fredsteig-2`) | Wienersteig (`wienersteig-2`) | left |
| 10.3 m | Heindlpfeiler (`heindlpfeiler`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 10.4 m | El Mayor Alijo (`el-mayor-alijo`) | La Puta Ruina (`la-puta-ruina`) | left |
| 10.4 m | Luis (`luis`) | X-Tream (`x-tream`) | left |
| 10.5 m | Heindlpfeiler (`heindlpfeiler`) | Pehofer-Aufschwung (`pehofer-aufschwung`) | left |
| 10.7 m | Diabolo (`diabolo`) | El Patito Feo (`el-patito-feo`) | left |
| 10.7 m | Lluvia de Otoño (`lluvia-de-otono`) | Tuareg (`tuareg`) | left |
| 10.8 m | Coconut (`coconut`) | Schneaggle (`schneaggle`) | left |
| 10.8 m | Gams Kitz Klettersteig (A/B) (`gams-kitz-klettersteig-a-b`) | Gams Kitz Klettersteig (var B) (`gams-kitz-klettersteig-var-b`) | left |
| 10.9 m | Klettersteig Drossen-Hex (`klettersteig-drossen-hex`) | Klettersteig Notausstieg (`klettersteig-notausstieg`) | left |
| 11.0 m | Coconut (`coconut`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 11.0 m | El Mayor Alijo (`el-mayor-alijo`) | El Patito Feo (`el-patito-feo`) | left |
| 11.0 m | Pavúčia (`pavucia`) | Výstupová (`vystupova`) | left |
| 11.1 m | Komín (`komin`) | Komínárska (`kominarska`) | left |
| 11.2 m | Knott Klettersteig (`knott-klettersteig`) | Knott Klettersteig Variante (`knott-klettersteig-variante`) | left |
| 11.2 m | La Betta (`la-betta`) | Massimogi il principio dei fori (`massimogi-il-principio-dei-fori`) | left |
| 11.4 m | Ten Sociedad (`ten-sociedad`) | Varón Rojo (`varon-rojo`) | left |
| 11.5 m | Chiquitín (`chiquitin`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 11.6 m | Thäder-Platte (`thader-platte`) | Törlkante (`torlkante`) | left |
| 11.7 m | La Pava de Alejo (`la-pava-de-alejo`) | Tuareg (`tuareg`) | left |
| 11.8 m | Gratklettersteig Kreuzjoch (`gratklettersteig-kreuzjoch`) | Kreuzjoch-Klettersteig Süd (`kreuzjoch-klettersteig-sud`) | left |
| 11.8 m | Kronich-Eisenweg (`kronich-eisenweg`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 12.1 m | Anna Übungsklettersteig (`anna-ubungsklettersteig`) | Tamas (`tamas`) | left |
| 12.1 m | Diabolo (`diabolo`) | Torero (`torero`) | left |
| 12.4 m | Chiquitín (`chiquitin`) | Varón Rojo (`varon-rojo`) | left |
| 12.4 m | Glödis-Südostgrat (`glodis-sudostgrat`) | Variante (`variante`) | left |
| 12.6 m | Via ferrata - K3 (`via-ferrata-k3`) | Via ferrata - K6 (`via-ferrata-k6`) | left |
| 12.8 m | 1 - Jägerseerunde (`1-jagerseerunde`) | 3 - Tappenkar (`3-tappenkar`) | left |
| 12.8 m | Hochgefühl (`hochgefuhl`) | Schneaggle (`schneaggle`) | left |
| 12.9 m | Il lato B della Betta (`il-lato-b-della-betta`) | Massimogi il principio dei fori (`massimogi-il-principio-dei-fori`) | left |
| 13.0 m | Hochgefühl (`hochgefuhl`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 13.0 m | Reifweg (`reifweg`) | Wachthüttelwandkamine (`wachthuttelwandkamine`) | left |
| 13.0 m | Ten Suciedad (`ten-suciedad`) | Torero (`torero`) | left |
| 13.2 m | Burgenländervariante (`burgenlandervariante`) | Eichertsteig (`eichertsteig-2`) | left |
| 13.3 m | Seitensprung rechts (`seitensprung-rechts`) | Übungsklettersteig Rifa (`ubungsklettersteig-rifa`) | left |
| 13.4 m | Anna Übungsklettersteig (`anna-ubungsklettersteig`) | Seilkommando (`seilkommando`) | left |
| 13.4 m | Käseflugvariante (`kaseflugvariante`) | Schärtenverschneidung (`schartenverschneidung`) | left |
| 13.5 m | Cvičná (`cvicna`) | Pavúčia (`pavucia`) | left |
| 13.5 m | Kleiner Träumer (`kleiner-traumer`) | Schneaggle (`schneaggle`) | left |
| 13.6 m | Adasteig (`adasteig`) | Turmsteig (`turmsteig`) | left |
| 13.6 m | La Pava de Alejo (`la-pava-de-alejo`) | Mezcla (`mezcla`) | left |
| 13.7 m | Breites Südrippli (`breites-sudrippli`) | Schmales Südrippli (`schmales-sudrippli`) | left |
| 13.7 m | Kleiner Träumer (`kleiner-traumer`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 13.7 m | Por Consiguiente (`por-consiguiente`) | Ten Suciedad (`ten-suciedad`) | left |
| 13.7 m | Törlkopf Normalweg (`torlkopf-normalweg`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 13.9 m | Knieschläderer (`knieschladerer`) | Schuasta Gangl Klettersteig (`schuasta-gangl-klettersteig`) | left |
| 13.9 m | Plattensteig (`plattensteig`) | Turmsteig (`turmsteig`) | left |
| 14.2 m | Aljaževa (`aljazeva`) | Pot mojstranških veveric (`pot-mojstranskih-veveric`) | folded into `aljazeva-2` |
| 14.3 m | El Mayor Alijo (`el-mayor-alijo`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 14.3 m | Il lato B della Betta (`il-lato-b-della-betta`) | La Betta (`la-betta`) | left |
| 14.6 m | Geisterdach (`geisterdach`) | Jacky (`jacky`) | left |
| 14.9 m | Anna Übungsklettersteig (`anna-ubungsklettersteig`) | Eva Steig (`eva-steig`) | left |
| 14.9 m | Breites Südrippli (`breites-sudrippli`) | Saxer Höhenweg (`saxer-hohenweg`) | left |
| 14.9 m | Geisterdach (`geisterdach`) | Rösenrot (`rosenrot`) | left |
| 15.1 m | Die "44" (`die-44`) | Hefe.Kante (`hefe-kante`) | left |
| 15.1 m | Klettersteig Mooser-Mandl (`klettersteig-mooser-mandl`) | Klettersteig Notausstieg (`klettersteig-notausstieg`) | left |
| 15.2 m | Klettersteig David (`klettersteig-david`) | Klettersteig Julius (`klettersteig-julius`) | left |
| 15.4 m | Por Compromiso (`por-compromiso`) | Varón Rojo (`varon-rojo`) | left |
| 15.6 m | Basic (`basic`) | X-Tream (`x-tream`) | left |
| 15.7 m | 3 - Tappenkar (`3-tappenkar`) | 5 - Ennskraxn (`5-ennskraxn`) | left |
| 15.8 m | NW Übungsklettersteig (`nw-ubungsklettersteig`) | SO Übungsklettersteig (`so-ubungsklettersteig`) | left |
| 15.9 m | Heindlpfeiler (`heindlpfeiler`) | Kronich-Eisenweg (`kronich-eisenweg`) | left |
| 16.0 m | Diabolo (`diabolo`) | Tuareg (`tuareg`) | left |
| 16.0 m | La Puta Ruina (`la-puta-ruina`) | Tuareg (`tuareg`) | left |
| 16.2 m | Cvičná (`cvicna`) | Výstupová (`vystupova`) | left |
| 16.2 m | Schluchtkante (`schluchtkante-2`) | Topolino (`topolino`) | left |
| 16.4 m | Burgenländervariante (`burgenlandervariante`) | Gittisteig (`gittisteig`) | left |
| 16.4 m | Klettersteig David (`klettersteig-david`) | Klettersteig Karl (`klettersteig-karl`) | left |
| 16.5 m | Cvičná (`cvicna`) | Lanový most (`lanovy-most`) | left |
| 16.5 m | Cvičná (`cvicna`) | Traverz (`traverz`) | left |
| 16.5 m | El Mayor Alijo (`el-mayor-alijo`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 16.6 m | Blaueishendl (`blaueishendl`) | Waterpipe (`waterpipe`) | left |
| 16.7 m | Fredi (`fredi`) | Fredsteig (`fredsteig`) | folded into `fredsteig-2` |
| 16.8 m | Chiquitín (`chiquitin`) | El Patito Feo (`el-patito-feo`) | left |
| 16.9 m | 1 - Jägerseerunde (`1-jagerseerunde`) | 4 - Penkkopf (`4-penkkopf`) | left |
| 16.9 m | Kronich-Eisenweg (`kronich-eisenweg`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 17.0 m | El Patito Feo (`el-patito-feo`) | La Pava de Alejo (`la-pava-de-alejo`) | left |
| 17.2 m | Jelšová (`jelsova`) | Výstupová (`vystupova`) | left |
| 17.3 m | Breites Südrippli (`breites-sudrippli`) | Schwartenpfeiler (`schwartenpfeiler`) | left |
| 17.3 m | Lluvia de Otoño (`lluvia-de-otono`) | Torero (`torero`) | left |
| 17.3 m | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c`) | Seilbrücke (B) (`seilbrucke-b`) | folded into `mauskarspitze-klettersteig-c-2` |
| 17.6 m | Fredi (`fredi`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 17.6 m | Kleine Scharte (B/C) (`kleine-scharte-b-c`) | Kleine Scharte (D/E) (`kleine-scharte-d-e`) | left |
| 17.6 m | Rechte Südwandplatten (`rechte-sudwandplatten`) | Südwestkante (`sudwestkante`) | left |
| 17.8 m | Ein Stück vom Himmer (`ein-stuck-vom-himmer`) | Ricco di caprio (`ricco-di-caprio`) | left |
| 17.8 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | left |
| 18.0 m | Ten Sociedad (`ten-sociedad`) | Torero (`torero`) | left |
| 18.1 m | Happy Day (`happy-day`) | Rösenrot (`rosenrot`) | left |
| 18.1 m | Staiger-Fenster (`staiger-fenster`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 18.3 m | Almroas (`almroas`) | Hefe.Kante (`hefe-kante`) | left |
| 18.3 m | Happy Day (`happy-day`) | Jacky (`jacky`) | left |
| 18.3 m | Happy Days (`happy-days`) | Topolino (`topolino`) | left |
| 18.3 m | K vyhliadke (`k-vyhliadke`) | Popod Kríž (`popod-kriz`) | left |
| 18.5 m | Felix' Himmelsleiter (`felix-himmelsleiter`) | Olivers Mariazeller Steig (`olivers-mariazeller-steig`) | left |
| 18.5 m | Komínárska (`kominarska`) | Výzva (`vyzva`) | left |
| 18.6 m | Corniche Verte (`corniche-verte`) | Couloir des Broussailles (`couloir-des-broussailles`) | left |
| 18.6 m | Gallerin-Dach (`gallerin-dach`) | Verlängerung (`verlangerung`) | left |
| 18.7 m | Diabolo (`diabolo`) | Varón Rojo (`varon-rojo`) | left |
| 18.7 m | Kronich-Eisenweg (`kronich-eisenweg`) | Pehofer-Aufschwung (`pehofer-aufschwung`) | left |
| 18.7 m | Kronich-Eisenweg (`kronich-eisenweg`) | Staiger-Fenster (`staiger-fenster`) | left |
| 18.8 m | Chiquitín (`chiquitin`) | Ten Suciedad (`ten-suciedad`) | left |
| 18.9 m | Coconut (`coconut`) | Rösenrot (`rosenrot`) | left |
| 19.0 m | Soldatenweg (`soldatenweg`) | SW Pfeiler (`sw-pfeiler`) | left |
| 19.1 m | Coconut (`coconut`) | Jacky (`jacky`) | left |
| 19.1 m | Puente nepali (`puente-nepali`) | Via ferrata Mirador de Elda (`via-ferrata-mirador-de-elda`) | left |
| 19.3 m | Goldbichl (`goldbichl`) | Goldenes Dachl (`goldenes-dachl`) | left |
| 19.3 m | Klettersteig Zahme Gams (B/C) (`klettersteig-zahme-gams-b-c`) | Klettersteig Zahme Gams (var C) (`klettersteig-zahme-gams-var-c`) | left |
| 19.3 m | Pehofer-Aufschwung (`pehofer-aufschwung`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 19.3 m | Schmales Südrippli (`schmales-sudrippli`) | Schwartenpfeiler (`schwartenpfeiler`) | left |
| 19.4 m | Komín (`komin`) | Trubačova veža (`trubacova-veza`) | left |
| 19.4 m | Lanový rebrík (`lanovy-rebrik`) | Vršatecká ferrata (`vrsatecka-ferrata-2`) | left |
| 19.6 m | East Vertical (`east-vertical`) | Forstenlechner (`forstenlechner`) | left |
| 19.6 m | El Mayor Alijo (`el-mayor-alijo`) | Mezcla (`mezcla`) | left |
| 19.6 m | Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c`) | Seilbrücke (B/C) (`seilbrucke-b-c`) | folded into `rock-metal-climbing-b-c-2` |
| 19.7 m | Most (`most`) | Zostupovka (`zostupovka`) | left |
| 19.9 m | Eichertsteig (`eichertsteig-2`) | Gittisteig (`gittisteig`) | left |
| 19.9 m | Jelšová (`jelsova`) | Lanový most (`lanovy-most`) | left |
| 20.0 m | Punto Y Aparte (`punto-y-aparte`) | Tuareg (`tuareg`) | left |
| 20.1 m | Por Consiguiente (`por-consiguiente`) | Varón Rojo (`varon-rojo`) | left |
| 20.3 m | Basic (`basic`) | Luis (`luis`) | left |
| 20.3 m | Kleine Scharte (B) (`kleine-scharte-b`) | Kleine Scharte (B/C) (`kleine-scharte-b-c`) | left |
| 20.4 m | Klettersteig Pfons Laudes Steig (`klettersteig-pfons-laudes-steig`) | Klettersteig Via Claudia Augusta (`klettersteig-via-claudia-augusta`) | left |
| 20.7 m | Alte Westwand (`alte-westwand`) | Jubiläumsweg (`jubilaumsweg`) | left |
| 20.7 m | Goldenes Dachl (`goldenes-dachl`) | Klemmkeil (`klemmkeil`) | left |
| 20.7 m | Klettersteig Emil (`klettersteig-emil`) | Klettersteig Julius (`klettersteig-julius`) | left |
| 20.8 m | Steinwand Klettersteig Hauptroute (`steinwand-klettersteig-hauptroute`) | Steinwand Klettersteig Linke Variante (`steinwand-klettersteig-linke-variante`) | left |
| 20.9 m | Goldenes Dachl (`goldenes-dachl`) | Klemmkeil Direkt (`klemmkeil-direkt`) | left |
| 21.0 m | Hochgefühl (`hochgefuhl`) | Rösenrot (`rosenrot`) | left |
| 21.0 m | Kleine Scharte (B/C) (`kleine-scharte-b-c`) | Kleine Scharte (C) (`kleine-scharte-c`) | left |
| 21.2 m | Hochgefühl (`hochgefuhl`) | Jacky (`jacky`) | left |
| 21.3 m | El Patito Feo (`el-patito-feo`) | La Puta Ruina (`la-puta-ruina`) | left |
| 21.4 m | Familienklettersteig Mayrhofen (`familienklettersteig-mayrhofen`) | Huterlaner Klettersteig (`huterlaner-klettersteig`) | left |
| 21.5 m | Ballisto (`ballisto`) | Südverschneidung (`sudverschneidung-2`) | left |
| 21.6 m | Kleiner Träumer (`kleiner-traumer`) | Rösenrot (`rosenrot`) | left |
| 21.6 m | Südwestkante (`sudwestkante`) | Westtangente (`westtangente`) | left |
| 21.7 m | Diabolo (`diabolo`) | El Mayor Alijo (`el-mayor-alijo`) | left |
| 21.9 m | Jacky (`jacky`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 22.0 m | Jelšová (`jelsova`) | Traverz (`traverz`) | left |
| 22.0 m | Nepalbrücke (`nepalbrucke`) | Zustieg Klettersteig (`zustieg-klettersteig`) | left |
| 22.0 m | Por Compromiso (`por-compromiso`) | Torero (`torero`) | left |
| 22.1 m | Brunnbachsteig (`brunnbachsteig`) | Klettersteig Oldtimer (`klettersteig-oldtimer`) | left |
| 22.1 m | Chiquitín (`chiquitin`) | Tuareg (`tuareg`) | left |
| 22.1 m | Geisterdach (`geisterdach`) | Jugendzeit (`jugendzeit`) | left |
| 22.1 m | Goldenes Dachl (`goldenes-dachl`) | Verticale (`verticale`) | left |
| 22.1 m | Klettersteig Emil (`klettersteig-emil`) | Klettersteig Karl (`klettersteig-karl`) | left |
| 22.2 m | Happy Days (`happy-days`) | Südwestriss (`sudwestriss`) | left |
| 22.5 m | La Pava de Alejo (`la-pava-de-alejo`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 22.6 m | El Patito Feo (`el-patito-feo`) | Torero (`torero`) | left |
| 22.6 m | Saxer Höhenweg (`saxer-hohenweg`) | Schmales Südrippli (`schmales-sudrippli`) | left |
| 22.7 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | folded into `hirschinger-klettersteig-b-c` |
| 22.8 m | Geisterdach (`geisterdach`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 22.8 m | Gipfelsturm (`gipfelsturm`) | Goldenes Dachl (`goldenes-dachl`) | left |
| 22.9 m | Via ferrata Les Contreforts (`via-ferrata-les-contreforts`) | Via ferrata Plein Vide 1 (`via-ferrata-plein-vide-1`) | left |
| 23.0 m | 3 - Tappenkar (`3-tappenkar`) | 4 - Penkkopf (`4-penkkopf`) | left |
| 23.0 m | Geisterdach (`geisterdach`) | Schneaggle (`schneaggle`) | left |
| 23.0 m | Holzteller (`holzteller`) | Laserz Klettersteig (`laserz-klettersteig`) | left |
| 23.0 m | Via ferrada Cast Urquiza Olmo (`via-ferrada-cast-urquiza-olmo`) | Via ferrada Teletubbies (`via-ferrada-teletubbies`) | left |
| 23.2 m | Alter Schmidkunz (`alter-schmidkunz`) | Neuer Schmidkunzweg (`neuer-schmidkunzweg`) | left |
| 23.3 m | Ein Stück vom Himmer (`ein-stuck-vom-himmer`) | GuSto (`gusto`) | left |
| 23.4 m | Breites Südrippli (`breites-sudrippli`) | Sandürliweg (`sandurliweg`) | left |
| 23.5 m | Brunnbachsteig (`brunnbachsteig`) | Stöpselsteig (`stopselsteig`) | left |
| 23.5 m | Höllenstieg (`hollenstieg`) | Zittergrat (`zittergrat`) | left |
| 23.7 m | Klettersteig King Swing (`klettersteig-king-swing`) | Max-Klettersteig (`max-klettersteig`) | left |
| 23.7 m | Vía Ferrata Escalera al Cielo K3 (`via-ferrata-escalera-al-cielo-k3`) | Vía ferrata Peñaruscos K6 (`via-ferrata-penaruscos-k6`) | left |
| 23.8 m | Chiquitín (`chiquitin`) | Ten Sociedad (`ten-sociedad`) | left |
| 23.8 m | Westgratturm (`westgratturm`) | Zirler Klettersteig (`zirler-klettersteig`) | left |
| 23.9 m | Komínárska (`kominarska`) | Lanová siet (`lanova-siet`) | left |
| 23.9 m | Lluvia de Otoño (`lluvia-de-otono`) | Varón Rojo (`varon-rojo`) | left |
| 24.0 m | Sandürliweg (`sandurliweg`) | Saxer Höhenweg (`saxer-hohenweg`) | left |
| 24.1 m | Bruderherz (`bruderherz`) | Richterkante (`richterkante`) | left |
| 24.1 m | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | folded into `via-ferrata-arenazzo-2` |
| 24.1 m | Todtnauer Klettersteig (`todtnauer-klettersteig`) | Todtnauer Klettersteig Notausstieg (`todtnauer-klettersteig-notausstieg`) | left |
| 24.2 m | Gr. Priel Nordgrat (`gr-priel-nordgrat`) | Gr. Priel Nordgrat (`gr-priel-nordgrat-2`) | folded into `gr-priel-nordgrat-2` |
| 24.2 m | Hennes-Steig (`hennes-steig`) | Sonnensteig (`sonnensteig`) | left |
| 24.7 m | Robansersteig (`robansersteig`) | Steirerspur (`steirerspur`) | left |
| 25.0 m | Diabolo (`diabolo`) | Ten Suciedad (`ten-suciedad`) | left |
| 25.0 m | Dubová (`dubova`) | Pavúčia (`pavucia`) | left |
| 25.0 m | Jelšová (`jelsova`) | Vtáčia (`vtacia`) | left |
| 25.0 m | K vyhliadke (`k-vyhliadke`) | Vršatecká ferrata (`vrsatecka-ferrata-2`) | left |
| 25.3 m | Dubová (`dubova`) | Traverz (`traverz`) | left |
| 25.3 m | El Patito Feo (`el-patito-feo`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 25.3 m | Klettersteig Espresso (`klettersteig-espresso`) | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | left |
| 25.3 m | Mezcla (`mezcla`) | Tuareg (`tuareg`) | left |
| 25.4 m | Jubiläumssteig (`jubilaumssteig`) | Schwarzatalersteig (`schwarzatalersteig`) | left |
| 25.4 m | Lanový rebrík (`lanovy-rebrik`) | Popod Kríž (`popod-kriz`) | left |
| 25.5 m | Elfengarten (`elfengarten`) | Schlangengrube (`schlangengrube`) | left |
| 25.9 m | Das Letzte im Fels (`das-letzte-im-fels`) | Postlerweg (`postlerweg`) | left |
| 25.9 m | Happy Gelu Day (`happy-gelu-day`) | Inflagranti (`inflagranti`) | left |
| 26.1 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | left |
| 26.2 m | 1 - Jägerseerunde (`1-jagerseerunde`) | 5 - Ennskraxn (`5-ennskraxn`) | left |
| 26.4 m | Goldenes Dachl (`goldenes-dachl`) | Pumuckl (`pumuckl`) | left |
| 26.5 m | Karolasteig (`karolasteig`) | Sonnensteig (`sonnensteig`) | left |
| 26.5 m | Klettersteig Julius (`klettersteig-julius`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 26.6 m | Por Consiguiente (`por-consiguiente`) | Torero (`torero`) | left |
| 26.7 m | Knott Klettersteig (`knott-klettersteig`) | Knott Klettersteig (`knott-klettersteig-2`) | folded into `knott-klettersteig` |
| 26.7 m | La Puta Ruina (`la-puta-ruina`) | Lluvia de Otoño (`lluvia-de-otono`) | left |
| 27.1 m | Doppeldach (`doppeldach`) | July (`july`) | left |
| 27.2 m | Dubová (`dubova`) | Lanový most (`lanovy-most`) | left |
| 27.2 m | Duettsteig (`duettsteig`) | Turnerbergsteigersteig (`turnerbergsteigersteig`) | left |
| 27.3 m | 4 - Penkkopf (`4-penkkopf`) | 5 - Ennskraxn (`5-ennskraxn`) | left |
| 27.3 m | Doppeldach (`doppeldach`) | Rosenkavalier (`rosenkavalier`) | left |
| 27.3 m | Reintaler See Klettersteig (`reintaler-see-klettersteig`) | Reintaler See Klettersteig (E Variante) (`reintaler-see-klettersteig-e-variante`) | left |
| 27.6 m | Blaueishendl (`blaueishendl`) | Die Glorreichen 7 (`die-glorreichen-7`) | left |
| 27.6 m | Brezová (`brezova`) | Traverz (`traverz`) | left |
| 27.6 m | Rechte Südwandplatten (`rechte-sudwandplatten`) | Westtangente (`westtangente`) | left |
| 27.6 m | Steinwand Klettersteig Hauptroute (`steinwand-klettersteig-hauptroute`) | Steinwand Klettersteig Rechte Variante (`steinwand-klettersteig-rechte-variante`) | left |
| 27.7 m | Diabolo (`diabolo`) | La Pava de Alejo (`la-pava-de-alejo`) | left |
| 27.7 m | Jelšová (`jelsova`) | Pavúčia (`pavucia`) | left |
| 27.8 m | Chiquitín (`chiquitin`) | El Mayor Alijo (`el-mayor-alijo`) | left |
| 27.8 m | Chiquitín (`chiquitin`) | Por Compromiso (`por-compromiso`) | left |
| 27.9 m | Torero (`torero`) | Tuareg (`tuareg`) | left |
| 28.3 m | Komín (`komin`) | Výzva (`vyzva`) | left |
| 28.4 m | Wildenauersteig (`wildenauersteig`) | Wildenauersteig (`wildenauersteig-2`) | folded into `wildenauersteig-2` |
| 28.5 m | Steinwand Klettersteig (`steinwand-klettersteig`) | Steinwand Klettersteig Rechte Variante (`steinwand-klettersteig-rechte-variante`) | left |
| 28.7 m | Via ferrada Olmo Soler (`via-ferrada-olmo-soler`) | Via ferrada Teletubbies (`via-ferrada-teletubbies`) | left |
| 28.8 m | Via ferrata Les Contreforts (`via-ferrata-les-contreforts`) | Via ferrata Plein Vide 2 (`via-ferrata-plein-vide-2`) | left |
| 28.9 m | Brezová (`brezova`) | Pavúčia (`pavucia`) | left |
| 29.0 m | Klettersteig Karl (`klettersteig-karl`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 29.1 m | Brezová (`brezova`) | Lanový most (`lanovy-most`) | left |
| 29.2 m | El Patito Feo (`el-patito-feo`) | Varón Rojo (`varon-rojo`) | left |
| 29.7 m | Florasteig (`florasteig`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 30.1 m | Diabolo (`diabolo`) | Ten Sociedad (`ten-sociedad`) | left |
| 30.1 m | Via ferrada Feliz Navidad (`via-ferrada-feliz-navidad`) | Via ferrada Urquiza Olmo (`via-ferrada-urquiza-olmo`) | left |
| 30.3 m | Dubová (`dubova`) | Vtáčia (`vtacia`) | left |
| 30.3 m | Grünstein Klettersteig - Hotelroute (`grunstein-klettersteig-hotelroute`) | Grünstein Klettersteig - Isidorvariante (`grunstein-klettersteig-isidorvariante`) | left |
| 30.3 m | Klettersteig Limberg-Zwerg (`klettersteig-limberg-zwerg`) | Klettersteig Notausstieg (`klettersteig-notausstieg`) | left |
| 30.3 m | Lluvia de Otoño (`lluvia-de-otono`) | Ten Suciedad (`ten-suciedad`) | left |
| 30.4 m | Klettersteig David (`klettersteig-david`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 30.4 m | Komínárska (`kominarska`) | Trubačova veža (`trubacova-veza`) | left |
| 30.6 m | El Patito Feo (`el-patito-feo`) | Mezcla (`mezcla`) | left |
| 30.7 m | Lluvia de Otoño (`lluvia-de-otono`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 30.8 m | Klettersteig Emil (`klettersteig-emil`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 30.9 m | Draschgrat (`draschgrat-2`) | Turnerbergsteigersteig (`turnerbergsteigersteig`) | left |
| 31.0 m | Dubová (`dubova`) | Výstupová (`vystupova`) | left |
| 31.3 m | Happy Days (`happy-days`) | Schluchtkante (`schluchtkante-2`) | left |
| 31.4 m | Gino Gianna (`gino-gianna`) | Man Ilia (`man-ilia`) | left |
| 31.7 m | Ferrata de Moiry (`ferrata-de-moiry`) | Ferrata de Moiry (`ferrata-de-moiry-2`) | folded into `ferrata-de-moiry` |
| 31.7 m | Sandürliweg (`sandurliweg`) | Schwartenpfeiler (`schwartenpfeiler`) | left |
| 31.9 m | Lanová siet (`lanova-siet`) | Most (`most`) | left |
| 32.0 m | Cvičná (`cvicna`) | Jelšová (`jelsova`) | left |
| 32.0 m | Diabolo (`diabolo`) | La Puta Ruina (`la-puta-ruina`) | left |
| 32.5 m | Brezová (`brezova`) | Výstupová (`vystupova`) | left |
| 32.5 m | Chiquitín (`chiquitin`) | Por Consiguiente (`por-consiguiente`) | left |
| 32.9 m | Geisterdach (`geisterdach`) | Happy Day (`happy-day`) | left |
| 33.0 m | Grümpel (`grumpel`) | July (`july`) | left |
| 33.0 m | Grümpel (`grumpel`) | Rosenkavalier (`rosenkavalier`) | left |
| 33.0 m | Knott Klettersteig (`knott-klettersteig-2`) | Knott Klettersteig Variante (`knott-klettersteig-variante`) | folded into `knott-klettersteig` |
| 33.1 m | Steinwand Klettersteig Linke Variante (`steinwand-klettersteig-linke-variante`) | Steinwand Klettersteig Rechte Variante (`steinwand-klettersteig-rechte-variante`) | left |
| 33.2 m | Le soleil brille pour tout le monde (`le-soleil-brille-pour-tout-le-monde`) | Via Francesca (`via-francesca`) | left |
| 33.4 m | Komín (`komin`) | Lanová siet (`lanova-siet`) | left |
| 33.5 m | El Mayor Alijo (`el-mayor-alijo`) | Torero (`torero`) | left |
| 33.6 m | Brezová (`brezova`) | Vtáčia (`vtacia`) | left |
| 33.7 m | Rote Säule Klettersteig - Variante C (`rote-saule-klettersteig-variante-c`) | Rote Säule Klettersteig - Variante E (`rote-saule-klettersteig-variante-e`) | left |
| 33.8 m | Chiquitín (`chiquitin`) | La Pava de Alejo (`la-pava-de-alejo`) | left |
| 33.8 m | Coconut (`coconut`) | Geisterdach (`geisterdach`) | left |
| 33.9 m | Klettersteig Oldtimer (`klettersteig-oldtimer`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 34.1 m | Diabolo (`diabolo`) | Por Compromiso (`por-compromiso`) | left |
| 34.1 m | Südwestriss (`sudwestriss`) | Topolino (`topolino`) | left |
| 34.3 m | Bärenhöhle Simms Wasserfall (`barenhohle-simms-wasserfall`) | Klettersteig Simms Wasserfall (`klettersteig-simms-wasserfall`) | left |
| 34.4 m | Happy Gelu Day (`happy-gelu-day`) | Shorty (`shorty`) | left |
| 34.4 m | Tuareg (`tuareg`) | Varón Rojo (`varon-rojo`) | left |
| 34.7 m | Kuli (`kuli`) | Next Top Modell (`next-top-modell`) | left |
| 34.8 m | Jakobsweg (`jakobsweg`) | Wirtskante (`wirtskante`) | left |
| 35.0 m | Ferata Mučevo C (`ferata-mucevo-c`) | Ferata Mučevo E (`ferata-mucevo-e`) | left |
| 35.0 m | Jacky (`jacky`) | Jugendzeit (`jugendzeit`) | left |
| 35.1 m | Klettersteig Via Kapf (`klettersteig-via-kapf`) | Klettersteig Via Kapf (`klettersteig-via-kapf-2`) | folded into `klettersteig-via-kapf` |
| 35.2 m | Brunnbachsteig (`brunnbachsteig`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 35.2 m | Jugendzeit (`jugendzeit`) | Rösenrot (`rosenrot`) | left |
| 35.2 m | Next Top Modell (`next-top-modell`) | Pech Gehabt (`pech-gehabt`) | left |
| 35.3 m | Inflagranti (`inflagranti`) | Shorty (`shorty`) | left |
| 35.3 m | Lluvia de Otoño (`lluvia-de-otono`) | Ten Sociedad (`ten-sociedad`) | left |
| 35.6 m | El Patito Feo (`el-patito-feo`) | Ten Suciedad (`ten-suciedad`) | left |
| 35.7 m | 2 - Mooskopf (`2-mooskopf`) | 5 - Ennskraxn (`5-ennskraxn`) | left |
| 35.7 m | Fingersteig (`fingersteig`) | Fingersteig Notausstieg (`fingersteig-notausstieg`) | left |
| 35.8 m | Geisterdach (`geisterdach`) | Hochgefühl (`hochgefuhl`) | left |
| 36.0 m | Diabolo (`diabolo`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 36.0 m | Ferrata Via Avalon (`ferrata-via-avalon`) | Ferrata Via Mirko (`ferrata-via-mirko`) | left |
| 36.1 m | Lluvia de Otoño (`lluvia-de-otono`) | Mezcla (`mezcla`) | left |
| 36.1 m | Via ferrada Cast Urquiza Olmo (`via-ferrada-cast-urquiza-olmo`) | Via ferrada Olmo Soler (`via-ferrada-olmo-soler`) | left |
| 36.2 m | Vía ferrata Castillo de Salvatierra (`via-ferrata-castillo-de-salvatierra`) | Vía ferrata Sierra de la Villa (`via-ferrata-sierra-de-la-villa`) | left |
| 36.3 m | Kinderzimmer Productions (`kinderzimmer-productions`) | Rampe (`rampe`) | left |
| 36.4 m | Della Regina Rocca Doria (`della-regina-rocca-doria`) | Della Regina Zwischenausstieg (`della-regina-zwischenausstieg`) | left |
| 36.5 m | Geisterdach (`geisterdach`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 36.5 m | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | left |
| 36.6 m | Ham-Ham (`ham-ham`) | Waterpipe (`waterpipe`) | left |
| 36.8 m | Clavijas de Cotatuero (`clavijas-de-cotatuero`) | Via ferrata Clavijas de Cotatuero (`via-ferrata-clavijas-de-cotatuero`) | left |
| 36.9 m | Direkte Südwand (`direkte-sudwand`) | Doktor Ziegenbock (`doktor-ziegenbock`) | left |
| 37.2 m | Klettersteig Weiße Gams (D) (`klettersteig-weiße-gams-d`) | Klettersteig Weiße Gams (var E) (`klettersteig-weiße-gams-var-e`) | left |
| 37.2 m | Knott Klettersteig (`knott-klettersteig-2`) | Knott Klettersteig (`knott-klettersteig-3`) | folded into `knott-klettersteig` |
| 37.2 m | Sandürliweg (`sandurliweg`) | Schmales Südrippli (`schmales-sudrippli`) | left |
| 37.4 m | Logic Line (`logic-line`) | Waterpipe (`waterpipe`) | left |
| 37.4 m | Most (`most`) | Výzva (`vyzva`) | left |
| 37.6 m | Draschgrat (`draschgrat`) | Draschgrat (`draschgrat-2`) | folded into `draschgrat-2` |
| 37.8 m | Draschgrat (`draschgrat`) | Duettsteig (`duettsteig`) | folded into `draschgrat-2` |
| 38.1 m | Chiquitín (`chiquitin`) | La Puta Ruina (`la-puta-ruina`) | left |
| 38.1 m | Sentiero degli stradini (`sentiero-degli-stradini`) | Sentiero degli stradini (`sentiero-degli-stradini-2`) | folded into `sentiero-degli-stradini-2` |
| 38.2 m | Cvičná (`cvicna`) | Dubová (`dubova`) | left |
| 38.2 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | left |
| 38.4 m | Direkte Gamsalmplatte (`direkte-gamsalmplatte`) | Doriweg (`doriweg`) | left |
| 38.4 m | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | Ponte Prova (`ponte-prova`) | left |
| 38.4 m | Via Ferrada Cala del Molí (`via-ferrada-cala-del-moli`) | Via Ferrada Cala del Molí (`via-ferrada-cala-del-moli-2`) | folded into `via-ferrada-cala-del-moli-2` |
| 38.5 m | 5 - Ennskraxn (`5-ennskraxn`) | 6 - Faulkogel (`6-faulkogel`) | left |
| 38.5 m | Brezová (`brezova`) | Jelšová (`jelsova`) | left |
| 38.7 m | Diabolo (`diabolo`) | Por Consiguiente (`por-consiguiente`) | left |
| 38.7 m | Peternpfad (`peternpfad`) | Plattenführe (`plattenfuhre`) | left |
| 38.8 m | Via ferrata de la Videmanette 1 (`via-ferrata-de-la-videmanette-1`) | Via ferrata de la Videmanette 3 (`via-ferrata-de-la-videmanette-3`) | left |
| 38.9 m | Fun in the sun (`fun-in-the-sun`) | Thronleiter (`thronleiter`) | left |
| 39.0 m | Die Glorreichen 7 (`die-glorreichen-7`) | Käptn Blaueis (`kaptn-blaueis`) | left |
| 39.0 m | Übungsklettersteig St. Adolari I (C/D) (`ubungsklettersteig-st-adolari-i-c-d`) | Übungsklettersteig St. Adolari II (D/E) (`ubungsklettersteig-st-adolari-ii-d-e`) | left |
| 39.1 m | Felix-Kuen-Steig (`felix-kuen-steig`) | Hundskopf Ostgrat (`hundskopf-ostgrat`) | left |
| 39.3 m | Lluvia de Otoño (`lluvia-de-otono`) | Por Compromiso (`por-compromiso`) | left |
| 39.6 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | left |
| 39.6 m | La Pava de Alejo (`la-pava-de-alejo`) | Torero (`torero`) | left |
| 39.7 m | Les Via Ferrata Jules Carret: Grotte à Carret (`les-via-ferrata-jules-carret-grotte-a-carret`) | Les Via Ferrata Jules Carret:Le P'tchi (`les-via-ferrata-jules-carret-le-p-tchi`) | left |
| 39.9 m | Die Glorreichen 7 (`die-glorreichen-7`) | Waterpipe (`waterpipe`) | left |
| 40.0 m | Flowers and Nurses (`flowers-and-nurses`) | Nurses and Screws (`nurses-and-screws`) | left |
| 40.1 m | El Mayor Alijo (`el-mayor-alijo`) | Varón Rojo (`varon-rojo`) | left |
| 40.1 m | Rampe (`rampe`) | Vodoochild (`vodoochild`) | left |
| 40.2 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | folded into `hirschinger-klettersteig-b-c` |
| 40.4 m | Dubová (`dubova`) | Jelšová (`jelsova`) | left |
| 40.6 m | El Patito Feo (`el-patito-feo`) | Ten Sociedad (`ten-sociedad`) | left |
| 40.6 m | Via ferrata descente (`via-ferrata-descente`) | Via ferrata Les Contreforts (`via-ferrata-les-contreforts`) | left |
| 40.8 m | Doppeldach (`doppeldach`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 40.8 m | Ten Suciedad (`ten-suciedad`) | Tuareg (`tuareg`) | left |
| 41.0 m | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c-2`) | Seilbrücke (B) (`seilbrucke-b`) | left |
| 41.2 m | Klettersteig Drossen-Hex (`klettersteig-drossen-hex`) | Klettersteig Limberg-Zwerg (`klettersteig-limberg-zwerg`) | left |
| 41.2 m | Moritz-Klettersteig (`moritz-klettersteig`) | Stöpselsteig (`stopselsteig`) | left |
| 41.3 m | Diabolo (`diabolo`) | Mezcla (`mezcla`) | left |
| 41.5 m | Doppeldach (`doppeldach`) | Hochgefühl (`hochgefuhl`) | left |
| 41.5 m | Katzenkopfsteig (`katzenkopfsteig`) | Zimmersteig (`zimmersteig`) | left |
| 41.7 m | Ham-Ham (`ham-ham`) | Logic Line (`logic-line`) | left |
| 42.1 m | Brunnkogel Nordwest-Grat (UIAA III) (`brunnkogel-nordwest-grat-uiaa-iii`) | Vöcklabrucker-Pfeiler (`vocklabrucker-pfeiler`) | left |
| 42.1 m | Chiquitín (`chiquitin`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 42.4 m | Brezová (`brezova`) | Cvičná (`cvicna`) | left |
| 42.4 m | Jugendzeit (`jugendzeit`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 42.5 m | Direkte neue Richterkante (`direkte-neue-richterkante`) | Richterkante (`richterkante`) | left |
| 42.6 m | Accès Via Ferrata "La Voie du Paradis" (`acces-via-ferrata-la-voie-du-paradis`) | Via Ferrata "La Voie du Paradis" 1/2 (`via-ferrata-la-voie-du-paradis-1-2`) | left |
| 42.6 m | Jugendzeit (`jugendzeit`) | Schneaggle (`schneaggle`) | left |
| 42.6 m | P'friem (`p-friem`) | Plattenweg rechts (`plattenweg-rechts`) | left |
| 43.0 m | Hüttengrat (`huttengrat-2`) | Westtangente (`westtangente`) | left |
| 43.0 m | Klettersteig Piz Trovat I (`klettersteig-piz-trovat-i`) | Klettersteig Piz Trovat II (E) (`klettersteig-piz-trovat-ii-e`) | left |
| 43.3 m | Crazy-Eddy Klettersteig (`crazy-eddy-klettersteig`) | Silzer Klettersteig (`silzer-klettersteig`) | left |
| 43.3 m | Popod Kríž (`popod-kriz`) | Vršatecká ferrata (`vrsatecka-ferrata-2`) | left |
| 43.5 m | Coconut (`coconut`) | Doppeldach (`doppeldach`) | left |
| 43.5 m | Grünstein Klettersteig - Hotelroute (`grunstein-klettersteig-hotelroute`) | Grünstein Klettersteig - Räuberleiter (`grunstein-klettersteig-rauberleiter`) | left |
| 43.6 m | Platenweg Variante (`platenweg-variante`) | Plattenweg rechts (`plattenweg-rechts`) | left |
| 43.9 m | La Puta Ruina (`la-puta-ruina`) | Torero (`torero`) | left |
| 44.0 m | Lluvia de Otoño (`lluvia-de-otono`) | Por Consiguiente (`por-consiguiente`) | left |
| 44.4 m | Doppeldach (`doppeldach`) | Happy Day (`happy-day`) | left |
| 44.6 m | El Patito Feo (`el-patito-feo`) | Por Compromiso (`por-compromiso`) | left |
| 45.2 m | Kaiser-Max-Klettersteig (`kaiser-max-klettersteig`) | Kaiser-Max-Klettersteig (via Ferrata) (`kaiser-max-klettersteig-via-ferrata`) | left |
| 45.2 m | Klettersteig Limberg-Zwerg (`klettersteig-limberg-zwerg`) | Klettersteig Mooser-Mandl (`klettersteig-mooser-mandl`) | left |
| 45.4 m | Ferata Renke 1 (`ferata-renke-1`) | Ferata Renke 2 (`ferata-renke-2`) | left |
| 45.8 m | Klettersteig Franz (`klettersteig-franz`) | Klettersteig Karl (`klettersteig-karl`) | left |
| 45.8 m | Ten Sociedad (`ten-sociedad`) | Tuareg (`tuareg`) | left |
| 46.0 m | Klettersteig Franz (`klettersteig-franz`) | Klettersteig Julius (`klettersteig-julius`) | left |
| 46.1 m | Emergency exit for Ferrata (`emergency-exit-for-ferrata`) | Via Ferrata Rio Sallagoni (`via-ferrata-rio-sallagoni`) | left |
| 46.1 m | La Pava de Alejo (`la-pava-de-alejo`) | Varón Rojo (`varon-rojo`) | left |
| 46.3 m | Route A (`route-a`) | Route B (`route-b`) | left |
| 46.4 m | El Mayor Alijo (`el-mayor-alijo`) | Ten Suciedad (`ten-suciedad`) | left |
| 46.5 m | Hühnerleiter (`huhnerleiter`) | Ingrid und Harald (`ingrid-und-harald`) | left |
| 46.6 m | 2 - Mooskopf (`2-mooskopf`) | 3 - Tappenkar (`3-tappenkar`) | left |
| 46.9 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | folded into `hirschinger-klettersteig-b-c` |
| 47.0 m | Klettersteig Franz (`klettersteig-franz`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 47.4 m | Chiquitín (`chiquitin`) | Mezcla (`mezcla`) | left |
| 47.4 m | Trubačova veža (`trubacova-veza`) | Výzva (`vyzva`) | left |
| 47.5 m | Übungsklettersteig St. Adolari (`ubungsklettersteig-st-adolari`) | Übungsklettersteig St. Adolari II (D/E) (`ubungsklettersteig-st-adolari-ii-d-e`) | left |
| 47.8 m | Punto Y Aparte (`punto-y-aparte`) | Torero (`torero`) | left |
| 48.5 m | Blaueishendl (`blaueishendl`) | Ham-Ham (`ham-ham`) | left |
| 48.7 m | Klettersteig Leogang Nord (C-D) (`klettersteig-leogang-nord-c-d`) | Klettersteig Leogang Nord (C-D) Teufelsloch-Variante (`klettersteig-leogang-nord-c-d-teufelsloch-variante`) | left |
| 49.2 m | El Patito Feo (`el-patito-feo`) | Por Consiguiente (`por-consiguiente`) | left |
| 49.8 m | Por Compromiso (`por-compromiso`) | Tuareg (`tuareg`) | left |
| 49.8 m | Via ferrata descente (`via-ferrata-descente`) | Via ferrata Plein Vide 1 (`via-ferrata-plein-vide-1`) | left |
| 50.0 m | Schluchtkante (`schluchtkante-2`) | Südwestriss (`sudwestriss`) | left |
| 50.4 m | La Puta Ruina (`la-puta-ruina`) | Varón Rojo (`varon-rojo`) | left |
| 50.5 m | 3 - Tappenkar (`3-tappenkar`) | 6 - Faulkogel (`6-faulkogel`) | left |
| 51.2 m | direkte Westkante (`direkte-westkante`) | Klettersteig Ettaler Mandl (`klettersteig-ettaler-mandl`) | left |
| 51.2 m | Gratklettersteig Kreuzjoch (`gratklettersteig-kreuzjoch`) | Kreuzjoch-Klettersteig Ost (`kreuzjoch-klettersteig-ost`) | left |
| 51.4 m | El Mayor Alijo (`el-mayor-alijo`) | Ten Sociedad (`ten-sociedad`) | left |
| 51.4 m | Klettersteig Lehner Wasserfall (`klettersteig-lehner-wasserfall`) | Lehner Wasserfall Klettersteig - Sektion 2 (E) (`lehner-wasserfall-klettersteig-sektion-2-e`) | left |
| 51.4 m | Lanová siet (`lanova-siet`) | Zostupovka (`zostupovka`) | left |
| 51.5 m | Das Letzte im Fels (`das-letzte-im-fels`) | Elfengarten (`elfengarten`) | left |
| 51.6 m | Neukirchner Turm - Nordgrat (III+) (`neukirchner-turm-nordgrat-iii`) | Neukirchner Turm - Variante Südschlucht (III+) (`neukirchner-turm-variante-sudschlucht-iii`) | left |
| 51.8 m | Fingersteig Notausstieg (`fingersteig-notausstieg`) | Klettersteig Fingersteig (Einstieg) (`klettersteig-fingersteig-einstieg`) | left |
| 52.0 m | Heidi Klettersteig (`heidi-klettersteig`) | Kali Kinderklettersteig (`kali-kinderklettersteig`) | left |
| 52.0 m | Hüttengrat (`huttengrat-2`) | Rechte Südwandplatten (`rechte-sudwandplatten`) | left |
| 52.1 m | Happy Day (`happy-day`) | Jugendzeit (`jugendzeit`) | left |
| 52.2 m | Lanová siet (`lanova-siet`) | Trubačova veža (`trubacova-veza`) | left |
| 52.3 m | Postlgrat (`postlgrat`) | Postlsteig (`postlsteig`) | left |
| 52.3 m | Steinwand Klettersteig (`steinwand-klettersteig`) | Steinwand Klettersteig Hauptroute (`steinwand-klettersteig-hauptroute`) | left |
| 52.5 m | La Pava de Alejo (`la-pava-de-alejo`) | Ten Suciedad (`ten-suciedad`) | left |
| 52.9 m | St. Magdalena Klettersteig (`st-magdalena-klettersteig`) | St. Magdalena Klettersteig - Variante E (`st-magdalena-klettersteig-variante-e`) | left |
| 52.9 m | Törlkante (`torlkante`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 53.0 m | Coconut (`coconut`) | Jugendzeit (`jugendzeit`) | left |
| 53.1 m | Mezcla (`mezcla`) | Torero (`torero`) | left |
| 53.5 m | Blaueishendl (`blaueishendl`) | Logic Line (`logic-line`) | left |
| 53.5 m | Georg Jäger-Steig (`georg-jager-steig-3`) | Georg Jäger-Steig (`georg-jager-steig-4`) | folded into `georg-jager-steig` |
| 53.6 m | Anna Übungsklettersteig (`anna-ubungsklettersteig`) | SO Übungsklettersteig (`so-ubungsklettersteig`) | left |
| 53.6 m | Blutspur (`blutspur`) | ÖTK-Steig (`otk-steig`) | left |
| 53.9 m | Ponte Prova (`ponte-prova`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | folded into `via-ferrata-arenazzo-2` |
| 54.3 m | Doppeldach (`doppeldach`) | Schneaggle (`schneaggle`) | left |
| 54.3 m | Punto Y Aparte (`punto-y-aparte`) | Varón Rojo (`varon-rojo`) | left |
| 54.4 m | Klettersteig Espresso (`klettersteig-espresso`) | Max-Klettersteig (`max-klettersteig`) | left |
| 54.4 m | Por Consiguiente (`por-consiguiente`) | Tuareg (`tuareg`) | left |
| 54.4 m | Via Ferrata Jerm'n (`via-ferrata-jerm-n`) | Via Ferrata Jerm'n Exit (`via-ferrata-jerm-n-exit`) | left |
| 54.5 m | Doppeldach (`doppeldach`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 54.8 m | Via ferrata descente (`via-ferrata-descente`) | Via ferrata Plein Vide 2 (`via-ferrata-plein-vide-2`) | left |
| 55.0 m | Hochgefühl (`hochgefuhl`) | Jugendzeit (`jugendzeit`) | left |
| 55.2 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | left |
| 55.2 m | Komínárska (`kominarska`) | Most (`most`) | left |
| 55.4 m | El Mayor Alijo (`el-mayor-alijo`) | Por Compromiso (`por-compromiso`) | left |
| 55.4 m | Les Via Ferrata de Bellevaux: La Grotte de Cristal (`les-via-ferrata-de-bellevaux-la-grotte-de-cristal`) | Les Via Ferrata de Bellevaux: Le Châtelard (`les-via-ferrata-de-bellevaux-le-chatelard`) | left |
| 55.6 m | Jugendzeit (`jugendzeit`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 55.7 m | Bärenlochsteig (`barenlochsteig`) | Bärenlochsteig (`barenlochsteig-2`) | folded into `barenlochsteig` |
| 55.8 m | Klettersteig King Swing (`klettersteig-king-swing`) | Stöpselsteig (`stopselsteig`) | left |
| 56.0 m | Florasteig (`florasteig`) | Klettersteig Julius (`klettersteig-julius`) | left |
| 56.5 m | Fredsteig (`fredsteig-2`) | Hintsteinersteig (`hintsteinersteig`) | left |
| 56.7 m | La Puta Ruina (`la-puta-ruina`) | Ten Suciedad (`ten-suciedad`) | left |
| 56.9 m | Výzva (`vyzva`) | Zostupovka (`zostupovka`) | left |
| 57.0 m | Höhenweg Klettersteig (Ewige Wand) (`hohenweg-klettersteig-ewige-wand`) | Josef Klettersteig (Ewige Wand) (`josef-klettersteig-ewige-wand`) | left |
| 57.5 m | La Pava de Alejo (`la-pava-de-alejo`) | Ten Sociedad (`ten-sociedad`) | left |
| 58.0 m | Knott Klettersteig (`knott-klettersteig`) | Knott Klettersteig (`knott-klettersteig-3`) | folded into `knott-klettersteig` |
| 58.0 m | Knott Klettersteig (`knott-klettersteig-3`) | Knott Klettersteig Variante (`knott-klettersteig-variante`) | folded into `knott-klettersteig` |
| 58.1 m | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c`) | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c-2`) | folded into `mauskarspitze-klettersteig-c-2` |
| 58.4 m | Florasteig (`florasteig`) | Klettersteig Emil (`klettersteig-emil`) | left |
| 58.4 m | Florasteig (`florasteig`) | Klettersteig Karl (`klettersteig-karl`) | left |
| 58.7 m | Florasteig (`florasteig`) | Klettersteig Franz (`klettersteig-franz`) | left |
| 58.7 m | Neuer Innerkoflersteig (`neuer-innerkoflersteig`) | ÖTK-Steig (`otk-steig`) | left |
| 58.8 m | Draschgrat (`draschgrat`) | Turnerbergsteigersteig (`turnerbergsteigersteig`) | folded into `draschgrat-2` |
| 59.1 m | Klettersteig King Swing (`klettersteig-king-swing`) | Klettersteig Oldtimer (`klettersteig-oldtimer`) | left |
| 59.2 m | Wilder-Kaiser-Steig (`wilder-kaiser-steig`) | Wilder-Kaiser-Steig (`wilder-kaiser-steig-2`) | folded into `wilder-kaiser-steig-2` |
| 59.3 m | 1 - Jägerseerunde (`1-jagerseerunde`) | 2 - Mooskopf (`2-mooskopf`) | left |
| 59.4 m | Florasteig (`florasteig`) | Klettersteig David (`klettersteig-david`) | left |
| 59.4 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | left |
| 59.6 m | Doppeldach (`doppeldach`) | Grümpel (`grumpel`) | left |
| 59.6 m | Hüttengrat (`huttengrat-2`) | Südwestkante (`sudwestkante`) | left |
| 59.6 m | Mezcla (`mezcla`) | Varón Rojo (`varon-rojo`) | left |
| 59.9 m | Kronich-Eisenweg (`kronich-eisenweg`) | Törlkante (`torlkante`) | left |
| 60.0 m | El Mayor Alijo (`el-mayor-alijo`) | Por Consiguiente (`por-consiguiente`) | left |
| 60.6 m | Punto Y Aparte (`punto-y-aparte`) | Ten Suciedad (`ten-suciedad`) | left |
| 60.8 m | Klettersteig David (`klettersteig-david`) | Klettersteig Franz (`klettersteig-franz`) | left |
| 60.9 m | Neustädtergrat (`neustadtergrat`) | Stadelwandverschneidung (`stadelwandverschneidung`) | left |
| 61.0 m | [19] Klettersteig Reckmoos - Henne (`19-klettersteig-reckmoos-henne`) | Henne-Klettersteig Variante C (`henne-klettersteig-variante-c`) | left |
| 61.0 m | Großer Schoberstein Südwestgrat (UIAA II) (`großer-schoberstein-sudwestgrat-uiaa-ii`) | Kleiner Schoberstein Südgrat (UIAA II) (`kleiner-schoberstein-sudgrat-uiaa-ii`) | left |
| 61.1 m | Katzenkopfkamine (`katzenkopfkamine`) | Kleeblattsteig (`kleeblattsteig`) | left |
| 61.4 m | Kreuzjoch-Klettersteig Ost (`kreuzjoch-klettersteig-ost`) | Kreuzjoch-Klettersteig Süd (`kreuzjoch-klettersteig-sud`) | left |
| 61.5 m | La Pava de Alejo (`la-pava-de-alejo`) | Por Compromiso (`por-compromiso`) | left |
| 61.5 m | Steinwand Klettersteig (`steinwand-klettersteig`) | Steinwand Klettersteig Linke Variante (`steinwand-klettersteig-linke-variante`) | left |
| 61.6 m | Familienklettersteig (`familienklettersteig`) | Klettersteig Endorphin (`klettersteig-endorphin`) | left |
| 61.6 m | Ferrata Caspai - Variante difficile (`ferrata-caspai-variante-difficile`) | Ferrata Caspai - Variante facile (`ferrata-caspai-variante-facile`) | left |
| 61.6 m | Hintsteinersteig (`hintsteinersteig`) | Wienersteig (`wienersteig-2`) | left |
| 61.7 m | La Puta Ruina (`la-puta-ruina`) | Ten Sociedad (`ten-sociedad`) | left |
| 61.8 m | Heindlpfeiler (`heindlpfeiler`) | Törlkante (`torlkante`) | left |
| 61.8 m | Ponte Prova (`ponte-prova`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | left |
| 61.9 m | Bruderherz (`bruderherz`) | Direkte neue Richterkante (`direkte-neue-richterkante`) | left |
| 62.1 m | Platenweg Variante (`platenweg-variante`) | Plattenweg links (`plattenweg-links`) | left |
| 62.4 m | Doppeldach (`doppeldach`) | Rösenrot (`rosenrot`) | left |
| 62.6 m | Doppeldach (`doppeldach`) | Jacky (`jacky`) | left |
| 62.6 m | Gelbe-Wand-Steig (`gelbe-wand-steig`) | Tegelbergsteig (Einstieg) (`tegelbergsteig-einstieg`) | left |
| 62.9 m | 2 - Mooskopf (`2-mooskopf`) | 4 - Penkkopf (`4-penkkopf`) | left |
| 63.1 m | 1 - Jägerseerunde (`1-jagerseerunde`) | 6 - Faulkogel (`6-faulkogel`) | left |
| 63.1 m | Kleeblattsteig (`kleeblattsteig`) | Zimmersteig (`zimmersteig`) | left |
| 63.2 m | Via Ferrata Bambini (`via-ferrata-bambini`) | Via Ferrata Piccoli (`via-ferrata-piccoli`) | left |
| 63.3 m | Katzenkopfkamine (`katzenkopfkamine`) | Katzenkopfsteig (`katzenkopfsteig`) | left |
| 63.4 m | Komín (`komin`) | Most (`most`) | left |
| 63.5 m | Klettersteig Leogang Nord (C-D) (`klettersteig-leogang-nord-c-d`) | Normalweg (`normalweg-2`) | left |
| 63.5 m | Klettersteig Sölden Moosalm (`klettersteig-solden-moosalm`) | Moosalm (`moosalm`) | left |
| 63.6 m | 98 Octans (`98-octans`) | Via del Carles (`via-del-carles`) | left |
| 63.6 m | Via ferrata alla Pietra di Bismantova (settore 2) o Ferrata degli Alpini (`via-ferrata-alla-pietra-di-bismantova-settore-2-o-ferrata-degli-alpini`) | Via Ferrata Orto Del Mandorlo (`via-ferrata-orto-del-mandorlo`) | left |
| 63.7 m | Klettersteig Gams (`klettersteig-gams`) | Klettersteig Krippenstein Nordwand (`klettersteig-krippenstein-nordwand`) | left |
| 64.4 m | Arena-Variante (`arena-variante`) | Bürgeralm-Panorama-Klettersteig (`burgeralm-panorama-klettersteig`) | left |
| 64.4 m | Klettersteig Laudecksteig (`klettersteig-laudecksteig`) | Klettersteig Pfons Laudes Steig (`klettersteig-pfons-laudes-steig`) | left |
| 64.4 m | Thäder-Platte (`thader-platte`) | Waissnix-Verschneidung (`waissnix-verschneidung`) | left |
| 64.5 m | Ferrata dei Picasass (`ferrata-dei-picasass`) | Ferrata La Miccia (`ferrata-la-miccia`) | left |
| 65.0 m | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | left |
| 65.4 m | Klettersteig Emil (`klettersteig-emil`) | Klettersteig Franz (`klettersteig-franz`) | left |
| 65.5 m | 4 - Penkkopf (`4-penkkopf`) | 6 - Faulkogel (`6-faulkogel`) | left |
| 65.5 m | SO Übungsklettersteig (`so-ubungsklettersteig`) | Tamas (`tamas`) | left |
| 65.6 m | Punto Y Aparte (`punto-y-aparte`) | Ten Sociedad (`ten-sociedad`) | left |
| 65.7 m | La Puta Ruina (`la-puta-ruina`) | Por Compromiso (`por-compromiso`) | left |
| 65.7 m | Törlkante (`torlkante`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 65.8 m | [19] Klettersteig Reckmoos - Henne (`19-klettersteig-reckmoos-henne`) | Henne-Klettersteig Variante D (`henne-klettersteig-variante-d`) | left |
| 65.8 m | Tirolersteig (`tirolersteig`) | Tirolersteig Variante (`tirolersteig-variante`) | left |
| 65.9 m | Adasteig (`adasteig`) | O.L.B. (`o-l-b`) | left |
| 65.9 m | Mezcla (`mezcla`) | Ten Suciedad (`ten-suciedad`) | left |
| 66.0 m | Fingersteig (`fingersteig`) | Klettersteig Fingersteig (Einstieg) (`klettersteig-fingersteig-einstieg`) | left |
| 66.0 m | Westgrat Klettersteig (`westgrat-klettersteig`) | Westwand Klettersteig (`westwand-klettersteig`) | left |
| 66.1 m | La Pava de Alejo (`la-pava-de-alejo`) | Por Consiguiente (`por-consiguiente`) | left |
| 66.2 m | Seilkommando (`seilkommando`) | SO Übungsklettersteig (`so-ubungsklettersteig`) | left |
| 66.5 m | F9 (`f9`) | F9 (`f9-2`) | folded into `f9-2` |
| 66.5 m | O.L.B. (`o-l-b`) | Plattensteig (`plattensteig`) | left |
| 66.6 m | Blaueishendl (`blaueishendl`) | Käptn Blaueis (`kaptn-blaueis`) | left |
| 66.8 m | Hunerkogel Klettersteig (`hunerkogel-klettersteig`) | Skywalk (`skywalk`) | left |
| 67.0 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | left |
| 67.0 m | Via Ferrata La Roche au Dade - Itinéraire Ludique (`via-ferrata-la-roche-au-dade-itineraire-ludique`) | Via Ferrata La Roche au Dade - Parcours Initial (`via-ferrata-la-roche-au-dade-parcours-initial`) | left |
| 67.4 m | Elfengarten (`elfengarten`) | Postlerweg (`postlerweg`) | left |
| 67.6 m | Klettersteig Leogang Nord (C-D) Teufelsloch-Variante (`klettersteig-leogang-nord-c-d-teufelsloch-variante`) | Klettersteig Leogang Süd (D/E) (`klettersteig-leogang-sud-d-e`) | left |
| 67.9 m | Auf die Schnelle (`auf-die-schnelle`) | P'friem (`p-friem`) | left |
| 67.9 m | July (`july`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 68.1 m | Kleiner Träumer (`kleiner-traumer`) | Rosenkavalier (`rosenkavalier`) | left |
| 68.2 m | Nieberlsteig (`nieberlsteig`) | Wienersteig (`wienersteig-2`) | left |
| 68.3 m | Karl-Kantner-Steig (`karl-kantner-steig`) | Karl-Kantner-Steig (`karl-kantner-steig-2`) | folded into `karl-kantner-steig` |
| 68.3 m | Pensionistenpfad (`pensionistenpfad`) | Tirolersteig (`tirolersteig`) | left |
| 68.4 m | Eva Steig (`eva-steig`) | SO Übungsklettersteig (`so-ubungsklettersteig`) | left |
| 68.6 m | Ferrata dei Tre Signori (difficile) (`ferrata-dei-tre-signori-difficile`) | Ferrata dei Tre Signori (media) (`ferrata-dei-tre-signori-media`) | left |
| 68.6 m | Hochgefühl (`hochgefuhl`) | July (`july`) | left |
| 68.7 m | Hochgefühl (`hochgefuhl`) | Rosenkavalier (`rosenkavalier`) | left |
| 69.2 m | Anna Übungsklettersteig (`anna-ubungsklettersteig`) | NW Übungsklettersteig (`nw-ubungsklettersteig`) | left |
| 69.5 m | Via Ferrata des Gentianes: Androsace (`via-ferrata-des-gentianes-androsace`) | Via Ferrata des Gentianes: Edelweiss (`via-ferrata-des-gentianes-edelweiss`) | left |
| 69.6 m | Départ Via Ferrata de l'Arsine (`depart-via-ferrata-de-l-arsine`) | Via Ferrata de l'Arsine (`via-ferrata-de-l-arsine`) | left |
| 69.6 m | Por Compromiso (`por-compromiso`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 70.0 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Schmiedsteig (`schmiedsteig`) | left |
| 70.1 m | Moni-Klettersteig (`moni-klettersteig`) | Via Steinbock (`via-steinbock`) | left |
| 70.2 m | Die Glorreichen 7 (`die-glorreichen-7`) | Logic Line (`logic-line`) | left |
| 70.3 m | La Puta Ruina (`la-puta-ruina`) | Por Consiguiente (`por-consiguiente`) | left |
| 70.3 m | P'friem (`p-friem`) | Platenweg Variante (`platenweg-variante`) | left |
| 70.5 m | Staiger-Fenster (`staiger-fenster`) | Törlkante (`torlkante`) | left |
| 70.6 m | Coconut (`coconut`) | July (`july`) | left |
| 70.7 m | Anderls Neubeginn (`anderls-neubeginn`) | Logic Line (`logic-line`) | left |
| 70.8 m | Coconut (`coconut`) | Rosenkavalier (`rosenkavalier`) | left |
| 70.9 m | Mezcla (`mezcla`) | Ten Sociedad (`ten-sociedad`) | left |
| 71.1 m | Kronich-Eisenweg (`kronich-eisenweg`) | Thäder-Platte (`thader-platte`) | left |
| 71.4 m | Fredsteig (`fredsteig`) | Technikersteig (`technikersteig`) | folded into `fredsteig-2` |
| 71.4 m | Technikersteig (`technikersteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 71.5 m | Happy Day (`happy-day`) | July (`july`) | left |
| 71.6 m | Happy Day (`happy-day`) | Rosenkavalier (`rosenkavalier`) | left |
| 71.6 m | Katzenkopfkamine (`katzenkopfkamine`) | Zimmersteig (`zimmersteig`) | left |
| 71.9 m | Pehofer-Aufschwung (`pehofer-aufschwung`) | Törlkante (`torlkante`) | left |
| 72.5 m | Hochkarpfeiler (VI) (`hochkarpfeiler-vi`) | Nordost-Grat (IV-) Zustieg (`nordost-grat-iv-zustieg`) | left |
| 72.5 m | Klettersteig Braunwald / Eggstöcke Teil1 (`klettersteig-braunwald-eggstocke-teil1-2`) | Klettersteig Braunwald / Eggstöcke Teil2 (`klettersteig-braunwald-eggstocke-teil2`) | left |
| 72.7 m | Bergkameraden Steig (`bergkameraden-steig`) | Walchseerunde (`walchseerunde`) | left |
| 73.0 m | Hochgraben (`hochgraben`) | Tirolersteig Variante (`tirolersteig-variante`) | left |
| 73.1 m | Via Ferrata des Lacs Robert (`via-ferrata-des-lacs-robert`) | Via Ferrata des Lacs Robert (`via-ferrata-des-lacs-robert-2`) | folded into `via-ferrata-des-lacs-robert-2` |
| 73.3 m | Klettersteig (`klettersteig-4`) | Klettersteig Talbach (`klettersteig-talbach`) | folded into `klettersteig-talbach` |
| 73.4 m | Heindlpfeiler (`heindlpfeiler`) | Thäder-Platte (`thader-platte`) | left |
| 73.4 m | Via ferrata El Ranero (`via-ferrata-el-ranero`) | Via ferrata El Ranero II (`via-ferrata-el-ranero-ii`) | left |
| 73.5 m | Pensionistenpfad (`pensionistenpfad`) | Tirolersteig Variante (`tirolersteig-variante`) | left |
| 73.7 m | Grünstein Klettersteig - Isidorvariante (`grunstein-klettersteig-isidorvariante`) | Grünstein Klettersteig - Räuberleiter (`grunstein-klettersteig-rauberleiter`) | left |
| 73.9 m | Brunnerweg (`brunnerweg`) | Stadelwandgrat (`stadelwandgrat`) | left |
| 74.2 m | Por Consiguiente (`por-consiguiente`) | Punto Y Aparte (`punto-y-aparte`) | left |
| 74.3 m | Eichertsteig (`eichertsteig-2`) | Wagnersteig (`wagnersteig`) | left |
| 74.4 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | folded into `hirschinger-klettersteig-b-c` |
| 74.5 m | Primi sogni (`primi-sogni`) | Via ferrata Colodri (`via-ferrata-colodri`) | left |
| 74.5 m | Via ferrata de la Videmanette 2 (`via-ferrata-de-la-videmanette-2`) | Via ferrata de la Videmanette 3 (`via-ferrata-de-la-videmanette-3`) | left |
| 74.8 m | Grafenbergsteig (`grafenbergsteig`) | Grafenbergsteig (`grafenbergsteig-3`) | folded into `grafenbergsteig-3` |
| 74.9 m | Komínárska (`kominarska`) | Zostupovka (`zostupovka`) | left |
| 74.9 m | Mezcla (`mezcla`) | Por Compromiso (`por-compromiso`) | left |
| 75.0 m | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | left |
| 75.2 m | Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c-2`) | Seilbrücke (B/C) (`seilbrucke-b-c`) | left |
| 75.5 m | Die Glorreichen 7 (`die-glorreichen-7`) | Ham-Ham (`ham-ham`) | left |
| 76.2 m | Klettersteig Feldkurat Hosp / Via Ferrata Cappellano Hosp (`klettersteig-feldkurat-hosp-via-ferrata-cappellano-hosp`) | Klettersteig Toblinger Knoten / Via Ferrata Torre di Toblin (`klettersteig-toblinger-knoten-via-ferrata-torre-di-toblin`) | left |
| 76.3 m | Jánošíkova diera (`janosikova-diera`) | Most (`most`) | left |
| 76.5 m | Preinerwandsteig (`preinerwandsteig`) | Preinerwandsteig (`preinerwandsteig-2`) | folded into `preinerwandsteig` |
| 76.8 m | Das Letzte im Fels (`das-letzte-im-fels`) | Schlangengrube (`schlangengrube`) | left |
| 76.9 m | Käptn Blaueis (`kaptn-blaueis`) | Waterpipe (`waterpipe`) | left |
| 77.0 m | Via Ferrata Giovanni Barbara (`via-ferrata-giovanni-barbara`) | Via Ferrata Lucio Dalaiti (`via-ferrata-lucio-dalaiti`) | left |
| 77.2 m | Doppeldach (`doppeldach`) | Geisterdach (`geisterdach`) | left |
| 77.3 m | Thäder-Platte (`thader-platte`) | Törlkopf Normalweg (`torlkopf-normalweg`) | left |
| 77.8 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Max-Klettersteig (`max-klettersteig`) | left |
| 78.0 m | Klettersteig Espresso (`klettersteig-espresso`) | Klettersteig King Swing (`klettersteig-king-swing`) | left |
| 78.1 m | Fredsteig (`fredsteig-2`) | Nieberlsteig (`nieberlsteig`) | left |
| 78.2 m | Frauenluckensteig (`frauenluckensteig`) | Matthias Prinner Klettersteig (`matthias-prinner-klettersteig`) | left |
| 78.2 m | Jánošíkova diera (`janosikova-diera`) | Zostupovka (`zostupovka`) | left |
| 78.2 m | Klettersteig Via Kapf (`klettersteig-via-kapf-2`) | Klettersteig Via Kessi (`klettersteig-via-kessi`) | folded into `klettersteig-via-kapf` |
| 78.5 m | Max-Klettersteig (`max-klettersteig`) | Stöpselsteig (`stopselsteig`) | left |
| 78.6 m | Klettersteig Leogang Nord (C-D) Teufelsloch-Variante (`klettersteig-leogang-nord-c-d-teufelsloch-variante`) | Normalweg (`normalweg-2`) | left |
| 79.2 m | Fredi (`fredi`) | Fredsteig (`fredsteig-2`) | left |
| 79.3 m | Brunnbachsteig (`brunnbachsteig`) | Klettersteig King Swing (`klettersteig-king-swing`) | left |
| 79.4 m | Mezcla (`mezcla`) | Por Consiguiente (`por-consiguiente`) | left |
| 79.5 m | O.L.B. (`o-l-b`) | Turmsteig (`turmsteig`) | left |
| 79.8 m | Sdc (`sdc`) | Sdc p1-2 (`sdc-p1-2`) | left |
| 80.3 m | Via attrezzata Giulio Segata (`via-attrezzata-giulio-segata`) | Via ferrata del Doss d'Abramo (`via-ferrata-del-doss-d-abramo`) | left |
| 80.7 m | Nasenwand Klettersteig Ginzling (`nasenwand-klettersteig-ginzling`) | Notabstieg (`notabstieg`) | left |
| 80.8 m | Matthias Prinner Klettersteig (`matthias-prinner-klettersteig`) | Völlerin-Steig (`vollerin-steig`) | left |
| 80.8 m | Most (`most`) | Trubačova veža (`trubacova-veza`) | left |
| 80.9 m | Via ferrada Sergi (`via-ferrada-sergi`) | Via ferrata - K3 (`via-ferrata-k3`) | left |
| 81.1 m | Katzenkopfsteig (`katzenkopfsteig`) | Loswandkamine (`loswandkamine`) | left |
| 81.1 m | NW Übungsklettersteig (`nw-ubungsklettersteig`) | Tamas (`tamas`) | left |
| 81.2 m | Ausstieg Koppenkarstein Westgrat (`ausstieg-koppenkarstein-westgrat`) | Klettersteig Koppenkarstein (`klettersteig-koppenkarstein`) | left |
| 81.2 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | left |
| 81.3 m | Fredi (`fredi`) | Technikersteig (`technikersteig`) | left |
| 81.4 m | July (`july`) | Schneaggle (`schneaggle`) | left |
| 81.4 m | Klettersteig Laudecksteig (`klettersteig-laudecksteig`) | Klettersteig Via Claudia Augusta (`klettersteig-via-claudia-augusta`) | left |
| 81.4 m | Leiterlsteig (`leiterlsteig`) | Teufelsgrat (`teufelsgrat`) | left |
| 81.5 m | Rosenkavalier (`rosenkavalier`) | Schneaggle (`schneaggle`) | left |
| 81.6 m | July (`july`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 81.7 m | Rosenkavalier (`rosenkavalier`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 81.8 m | Rosina - Klettersteig (`rosina-klettersteig`) | Schleierwasserfall-Leiter (`schleierwasserfall-leiter`) | left |
| 81.9 m | Frauenluckensteig (`frauenluckensteig`) | Völlerin-Steig (`vollerin-steig`) | left |
| 81.9 m | NW Übungsklettersteig (`nw-ubungsklettersteig`) | Seilkommando (`seilkommando`) | left |
| 82.0 m | Anderls Neubeginn (`anderls-neubeginn`) | Ham-Ham (`ham-ham`) | left |
| 82.1 m | Staiger-Fenster (`staiger-fenster`) | Thäder-Platte (`thader-platte`) | left |
| 82.4 m | Klettersteig Oldtimer (`klettersteig-oldtimer`) | Max-Klettersteig (`max-klettersteig`) | left |
| 82.5 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | folded into `hirschinger-klettersteig-b-c` |
| 82.9 m | Michelangelo (`michelangelo`) | Postlerweg (`postlerweg`) | left |
| 83.0 m | Fredi (`fredi`) | Wienersteig (`wienersteig-2`) | left |
| 83.1 m | Felix' Himmelsleiter (`felix-himmelsleiter`) | Tristans Kirchbogensteig (`tristans-kirchbogensteig`) | left |
| 83.1 m | Gittisteig (`gittisteig`) | Wagnersteig (`wagnersteig`) | left |
| 83.1 m | Jubiläumssteig (`jubilaumssteig`) | Wienersteig (`wienersteig-3`) | left |
| 83.1 m | Komín (`komin`) | Zostupovka (`zostupovka`) | left |
| 83.5 m | Pehofer-Aufschwung (`pehofer-aufschwung`) | Thäder-Platte (`thader-platte`) | left |
| 83.9 m | Klettersteig Weichtalklamm (`klettersteig-weichtalklamm`) | Naturfreunde Klettersteige Weichtalhaus (`naturfreunde-klettersteige-weichtalhaus`) | left |
| 84.0 m | Burgenländervariante (`burgenlandervariante`) | Technikersteig (`technikersteig`) | left |
| 84.0 m | Eva Steig (`eva-steig`) | NW Übungsklettersteig (`nw-ubungsklettersteig`) | left |
| 84.6 m | Via Ferrata Crepa Neigra (`via-ferrata-crepa-neigra`) | Via Ferrata Crepa Neigra - Variante prima cima (`via-ferrata-crepa-neigra-variante-prima-cima`) | left |
| 85.3 m | Piccola Ferrata (`piccola-ferrata`) | Rudl-Eller-Weg (`rudl-eller-weg`) | left |
| 85.6 m | Grafenbergsteig (`grafenbergsteig-2`) | Grafenbergsteig (`grafenbergsteig-3`) | folded into `grafenbergsteig-3` |
| 85.7 m | Cresta Accademica (`cresta-accademica`) | Via Gervasutti (`via-gervasutti`) | left |
| 85.7 m | Igbulli-Steig (`igbulli-steig`) | Igbulli-Steig (`igbulli-steig-2`) | folded into `igbulli-steig-2` |
| 86.1 m | Via Ferrata Rocher Blanc: Via de Droite (`via-ferrata-rocher-blanc-via-de-droite`) | Via Ferrata Rocher Blanc: Via de Gauche (`via-ferrata-rocher-blanc-via-de-gauche`) | left |
| 86.2 m | Klettersteig Franz (`klettersteig-franz`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 86.2 m | Klettersteig King Swing (`klettersteig-king-swing`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 86.5 m | Übungsklettersteig St. Adolari (`ubungsklettersteig-st-adolari`) | Übungsklettersteig St. Adolari I (C/D) (`ubungsklettersteig-st-adolari-i-c-d`) | left |
| 86.6 m | Eichertsteig (`eichertsteig`) | Wagnersteig (`wagnersteig`) | folded into `eichertsteig-2` |
| 87.1 m | Burgenländervariante (`burgenlandervariante`) | Wagnersteig (`wagnersteig`) | left |
| 87.2 m | Katzenkopfkamine (`katzenkopfkamine`) | Loswandkamine (`loswandkamine`) | left |
| 87.3 m | Eichertsteig (`eichertsteig-2`) | Technikersteig (`technikersteig`) | left |
| 87.6 m | Übungsklettersteig St. Adolari (`ubungsklettersteig-st-adolari`) | Übungsklettersteig St. Adolari IV (C) (`ubungsklettersteig-st-adolari-iv-c`) | left |
| 87.8 m | Les Via Ferrata du Diable: Via Ferrata des Angelots (`les-via-ferrata-du-diable-via-ferrata-des-angelots`) | Les Via Ferrata du Diable: Via Ferrata des Diablotins (`les-via-ferrata-du-diable-via-ferrata-des-diablotins`) | left |
| 88.1 m | Postalm Klettersteig D (`postalm-klettersteig-d`) | Postalm Klettersteig F Variante (`postalm-klettersteig-f-variante`) | left |
| 88.4 m | Via ferrata de la Videmanette 1 (`via-ferrata-de-la-videmanette-1`) | Via ferrata de la Videmanette 2 (`via-ferrata-de-la-videmanette-2`) | left |
| 88.5 m | Départ Via Ferrata du Parc Thermal (`depart-via-ferrata-du-parc-thermal`) | Via Ferrata du Parc Thermal (`via-ferrata-du-parc-thermal-2`) | left |
| 89.0 m | Jánošíkova diera (`janosikova-diera`) | Lanová siet (`lanova-siet`) | left |
| 89.0 m | Katzenkopfsteig (`katzenkopfsteig`) | Kleeblattsteig (`kleeblattsteig`) | left |
| 89.1 m | Gelbe-Wand-Steig (`gelbe-wand-steig`) | Tegelbergsteig (`tegelbergsteig`) | left |
| 89.2 m | Brettschmankerl (`brettschmankerl`) | Sommer, Sonne, Sonnenschein (`sommer-sonne-sonnenschein`) | left |
| 89.4 m | July (`july`) | Rösenrot (`rosenrot`) | left |
| 89.4 m | Karl-Kantner-Steig (`karl-kantner-steig`) | Raxenmäuersteig (`raxenmauersteig`) | left |
| 89.6 m | Rosenkavalier (`rosenkavalier`) | Rösenrot (`rosenrot`) | left |
| 89.7 m | Jacky (`jacky`) | July (`july`) | left |
| 89.8 m | Jacky (`jacky`) | Rosenkavalier (`rosenkavalier`) | left |
| 90.3 m | Passerelle / Hängebrücke (`passerelle-hangebrucke`) | Via ferrata descente (`via-ferrata-descente`) | left |
| 90.4 m | Bärenlochsteig (`barenlochsteig-2`) | Wildfährte (`wildfahrte-3`) | folded into `barenlochsteig` |
| 90.5 m | Klettersteig Espresso (`klettersteig-espresso`) | Schmiedsteig (`schmiedsteig`) | left |
| 90.8 m | Kofelsteig (`kofelsteig`) | Linke Achsel (`linke-achsel`) | left |
| 90.9 m | Cimone Couloir (`cimone-couloir`) | Matterhornstiege (`matterhornstiege`) | left |
| 90.9 m | Klettersteig Karl (`klettersteig-karl`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 91.0 m | Hirschinger-Klettersteig (A/B) (`hirschinger-klettersteig-a-b`) | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | left |
| 91.4 m | Klamml (`klamml`) | Klettersteig Klamml (`klettersteig-klamml`) | left |
| 91.5 m | Fredsteig (`fredsteig`) | Fredsteig (`fredsteig-2`) | folded into `fredsteig-2` |
| 91.6 m | Jánošíkova diera (`janosikova-diera`) | Výzva (`vyzva`) | left |
| 91.8 m | Fredsteig (`fredsteig-2`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 92.4 m | Jägihorn-Klettersteig (`jagihorn-klettersteig`) | Zitterpartie Klettersteig (`zitterpartie-klettersteig`) | left |
| 92.4 m | Postlerweg (`postlerweg`) | Schlangengrube (`schlangengrube`) | left |
| 92.5 m | Klettersteig Obergurgl Zirbenwald (`klettersteig-obergurgl-zirbenwald`) | Nepalbrücke (`nepalbrucke`) | left |
| 92.5 m | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | left |
| 92.8 m | Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c`) | Rock Metal Climbing (B/C) (`rock-metal-climbing-b-c-2`) | folded into `rock-metal-climbing-b-c-2` |
| 92.9 m | Hunerschartensteig (`hunerschartensteig`) | Skywalk (`skywalk`) | left |
| 93.4 m | Klettersteig Julius (`klettersteig-julius`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 93.5 m | Via ferrada Sergi (`via-ferrada-sergi`) | Via ferrata - K6 (`via-ferrata-k6`) | left |
| 93.7 m | Ferrata Via Avalon (`ferrata-via-avalon`) | Ferrata Via Barbara (`ferrata-via-barbara`) | left |
| 94.2 m | Les Via Ferrata du Diable: La Montée au Ciel (`les-via-ferrata-du-diable-la-montee-au-ciel`) | Les Via Ferrata du Diable: Via Ferrata des Angelots (`les-via-ferrata-du-diable-via-ferrata-des-angelots`) | left |
| 94.6 m | Koban-Prunner-Weg (`koban-prunner-weg`) | Weg der 26er (`weg-der-26er`) | left |
| 94.8 m | Bankerl-Steig (`bankerl-steig`) | Bankerl-Steig (`bankerl-steig-2`) | folded into `bankerl-steig-2` |
| 95.5 m | Galitzenklammklettersteig (`galitzenklammklettersteig`) | Klettersteig der 24er Hochgebirgsjäger (`klettersteig-der-24er-hochgebirgsjager`) | left |
| 95.8 m | Luft unter den Sohlen (`luft-unter-den-sohlen`) | Weg der Oberkärntner Jäger (`weg-der-oberkarntner-jager`) | left |
| 96.2 m | Das Letzte im Fels (`das-letzte-im-fels`) | Michelangelo (`michelangelo`) | left |
| 96.2 m | Doppeldach (`doppeldach`) | Jugendzeit (`jugendzeit`) | left |
| 96.4 m | Fredsteig (`fredsteig`) | Wienersteig (`wienersteig-2`) | folded into `fredsteig-2` |
| 96.6 m | Höllentalsteig Brett (`hollentalsteig-brett`) | Höllentalsteig Leiter (`hollentalsteig-leiter`) | left |
| 96.8 m | Wienersteig (`wienersteig`) | Wienersteig (`wienersteig-2`) | folded into `wienersteig-2` |
| 96.9 m | Altmann Südkamin (WS / II) (`altmann-sudkamin-ws-ii`) | Schaffhauser Kamin (WS / III) (`schaffhauser-kamin-ws-iii`) | left |
| 97.0 m | Cresta Accademica (`cresta-accademica`) | Via Alotto (`via-alotto`) | left |
| 97.5 m | Via ferrada Cal Curt (`via-ferrada-cal-curt`) | Via ferrada Roques d'Empalomar (`via-ferrada-roques-d-empalomar`) | left |
| 97.5 m | Via Ferrata Croda Rossa (`via-ferrata-croda-rossa`) | Via Ferrata Croda Rossa (`via-ferrata-croda-rossa-2`) | folded into `via-ferrata-croda-rossa` |
| 97.6 m | Via ferrata Cueva de la Ventana (`via-ferrata-cueva-de-la-ventana`) | Via ferrata Fuente Gorda (`via-ferrata-fuente-gorda`) | left |
| 97.7 m | Plattenweg links (`plattenweg-links`) | Plattenweg rechts (`plattenweg-rechts`) | left |
| 98.0 m | KS Rigidalstockgrat (`ks-rigidalstockgrat`) | KS Rigidalstockwand (`ks-rigidalstockwand`) | left |
| 98.1 m | Jánošíkova diera (`janosikova-diera`) | Komín (`komin`) | left |
| 98.1 m | Richterweg (`richterweg`) | Stadelwandverschneidung (`stadelwandverschneidung`) | left |
| 98.3 m | Springlessteig (`springlessteig`) | Tobi-Steig (`tobi-steig`) | left |
| 98.4 m | Les Via Ferrata du Diable: La Montée au Ciel (`les-via-ferrata-du-diable-la-montee-au-ciel`) | Les Via Ferrata du Diable: La Traversée des Anges (`les-via-ferrata-du-diable-la-traversee-des-anges`) | left |
| 98.5 m | Auf die Schnelle (`auf-die-schnelle`) | Plattenweg rechts (`plattenweg-rechts`) | left |
| 98.7 m | Brunnerweg (`brunnerweg`) | Richterweg (`richterweg`) | left |
| 98.7 m | Ferrata de Vallon (`ferrata-de-vallon`) | Ferrata Vallon (`ferrata-vallon`) | left |
| 98.7 m | Jánošíkova diera (`janosikova-diera`) | Komínárska (`kominarska`) | left |
| 99.7 m | Notabstieg (`notabstieg-2`) | Panorama Klettersteig (`panorama-klettersteig`) | left |
| 99.9 m | Käptn Blaueis (`kaptn-blaueis`) | Logic Line (`logic-line`) | left |
| 100.0 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Ponte Prova (`ponte-prova`) | left |
| 100.0 m | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | left |
| 100.1 m | Grümpel (`grumpel`) | Kleiner Träumer (`kleiner-traumer`) | left |
| 100.2 m | Trubačova veža (`trubacova-veza`) | Zostupovka (`zostupovka`) | left |
| 100.3 m | Gittisteig (`gittisteig`) | Technikersteig (`technikersteig`) | left |
| 100.4 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c-2`) | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | folded into `hirschinger-klettersteig-b-c` |
| 100.4 m | Olivers Mariazeller Steig (`olivers-mariazeller-steig`) | Tristans Kirchbogensteig (`tristans-kirchbogensteig`) | left |
| 100.5 m | Via Alotto (`via-alotto`) | Via Gervasutti (`via-gervasutti`) | left |
| 100.7 m | Grümpel (`grumpel`) | Hochgefühl (`hochgefuhl`) | left |
| 100.8 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Klettersteig King Swing (`klettersteig-king-swing`) | left |
| 101.0 m | P'friem (`p-friem`) | Plattenweg links (`plattenweg-links`) | left |
| 101.9 m | Brunnbachsteig (`brunnbachsteig`) | Max-Klettersteig (`max-klettersteig`) | left |
| 102.7 m | Coconut (`coconut`) | Grümpel (`grumpel`) | left |
| 102.8 m | Jánošíkova diera (`janosikova-diera`) | Trubačova veža (`trubacova-veza`) | left |
| 103.5 m | Anderls Neubeginn (`anderls-neubeginn`) | Waterpipe (`waterpipe`) | left |
| 103.5 m | Ferrata Fregio (`ferrata-fregio`) | Ferrata Ginestre (`ferrata-ginestre`) | left |
| 103.6 m | Gebirgsvereinssteig (`gebirgsvereinssteig`) | Wildenauersteig (`wildenauersteig-2`) | left |
| 103.6 m | Grümpel (`grumpel`) | Happy Day (`happy-day`) | left |
| 103.6 m | Klettersteig David (`klettersteig-david`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 103.6 m | Sentiero Attrezzato Pianazzola-Dalò (`sentiero-attrezzato-pianazzola-dalo`) | Via Ferrata Pietro Biasini al Sench di Dalò (`via-ferrata-pietro-biasini-al-sench-di-dalo`) | left |
| 103.8 m | Mala Paklenica (`mala-paklenica`) | Mala Paklenica (`mala-paklenica-2`) | folded into `mala-paklenica-2` |
| 104.1 m | Hirschinger-Klettersteig (C/D) (`hirschinger-klettersteig-c-d`) | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | left |
| 104.3 m | Geisterdach (`geisterdach`) | July (`july`) | left |
| 104.4 m | Geisterdach (`geisterdach`) | Rosenkavalier (`rosenkavalier`) | left |
| 104.8 m | Führerweg (`fuhrerweg`) | Heroldweg (`heroldweg`) | left |
| 104.9 m | Via Ferrata Bec Valletta (`via-ferrata-bec-valletta-2`) | Via Ferrata Bec Valletta (`via-ferrata-bec-valletta-3`) | folded into `via-ferrata-bec-valletta-2` |
| 106.4 m | Hochgraben (`hochgraben`) | Tirolersteig (`tirolersteig`) | left |
| 107.5 m | Schwarzatalersteig (`schwarzatalersteig`) | Wienersteig (`wienersteig-3`) | left |
| 108.4 m | Georg Jäger-Steig (`georg-jager-steig`) | Georg Jäger-Steig (`georg-jager-steig-2`) | folded into `georg-jager-steig` |
| 109.5 m | Haserlstiege (`haserlstiege`) | Matterhornstiege (`matterhornstiege`) | left |
| 109.5 m | Klettersteig Emil (`klettersteig-emil`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 109.8 m | Bergkameraden Steig (`bergkameraden-steig`) | Ottenalm Direttissima (`ottenalm-direttissima`) | left |
| 109.8 m | Falken-Steig (`falken-steig`) | Murmel - Steig (`murmel-steig`) | left |
| 109.8 m | Max-Klettersteig (`max-klettersteig`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 110.6 m | Klettersteig Obergurgl Zirbenwald (`klettersteig-obergurgl-zirbenwald`) | Zustieg Klettersteig (`zustieg-klettersteig`) | left |
| 111.7 m | Via Cordata (`via-cordata`) | Via cordata de chabloz (`via-cordata-de-chabloz`) | left |
| 111.8 m | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | folded into `via-ferrata-arenazzo-2` |
| 111.9 m | Blutspur (`blutspur`) | Neuer Innerkoflersteig (`neuer-innerkoflersteig`) | left |
| 111.9 m | Gaislochsteig (`gaislochsteig-2`) | Gustav-Jahn-Steig (`gustav-jahn-steig`) | left |
| 112.5 m | Eisenerzer Klettersteig (`eisenerzer-klettersteig`) | Pfaffenstein SW-Kante (`pfaffenstein-sw-kante`) | left |
| 112.6 m | Direkter SW-Kantensockel (`direkter-sw-kantensockel`) | Pfaffenstein SW-Kante (`pfaffenstein-sw-kante`) | left |
| 112.7 m | Klettersteig Via Kapf (`klettersteig-via-kapf`) | Klettersteig Via Kessi (`klettersteig-via-kessi`) | left |
| 113.0 m | Lärchenturm Klettersteig (`larchenturm-klettersteig`) | Lärchenturm Klettersteig (`larchenturm-klettersteig-2`) | folded into `larchenturm-klettersteig-2` |
| 113.3 m | Grümpel (`grumpel`) | Schneaggle (`schneaggle`) | left |
| 113.4 m | Ham-Ham (`ham-ham`) | Käptn Blaueis (`kaptn-blaueis`) | left |
| 113.5 m | Via ferrata Urkübel (`via-ferrata-urkubel`) | Weitmoserklettersteig (B/C) (`weitmoserklettersteig-b-c`) | left |
| 113.6 m | Grümpel (`grumpel`) | Schneaggle: Rechte Variante (`schneaggle-rechte-variante`) | left |
| 113.8 m | Gaisersteig (`gaisersteig`) | Trüffelsau (`truffelsau`) | left |
| 113.9 m | Königschusswandsteig (`konigschusswandsteig`) | Malersteig (`malersteig`) | left |
| 114.2 m | Gebirgsvereinssteig (`gebirgsvereinssteig`) | Grafenbergsteig (`grafenbergsteig-3`) | left |
| 114.2 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | left |
| 115.5 m | Klettersteig Peter (`klettersteig-peter`) | Zustiegs-Steig (`zustiegs-steig`) | left |
| 115.9 m | Gebirgsvereinssteig (`gebirgsvereinssteig`) | Wildenauersteig (`wildenauersteig`) | folded into `wildenauersteig-2` |
| 116.0 m | Fredi (`fredi`) | Nieberlsteig (`nieberlsteig`) | left |
| 116.2 m | Klettersteig Leogang Nord (C-D) (`klettersteig-leogang-nord-c-d`) | Klettersteig Leogang Süd (D/E) (`klettersteig-leogang-sud-d-e`) | left |
| 116.7 m | Bärenlochsteig (`barenlochsteig`) | Wildfährte (`wildfahrte-3`) | left |
| 118.5 m | Ferrata Via Barbara (`ferrata-via-barbara`) | Ferrata Via Mirko (`ferrata-via-mirko`) | left |
| 119.3 m | Klettersteig Hias (`klettersteig-hias`) | Rosina - Klettersteig (`rosina-klettersteig`) | left |
| 119.5 m | Haidsteig (`haidsteig`) | Malersteig (`malersteig`) | left |
| 119.8 m | Kaminsteig (`kaminsteig`) | Schustersteig (`schustersteig`) | left |
| 119.9 m | Anderls Neubeginn (`anderls-neubeginn`) | Blaueishendl (`blaueishendl`) | left |
| 119.9 m | Via Ferrata Rocher du Saint-Julien: La Nouvelle Venue (`via-ferrata-rocher-du-saint-julien-la-nouvelle-venue`) | Via Ferrata Rocher du Saint-Julien: La Pitchouno (`via-ferrata-rocher-du-saint-julien-la-pitchouno`) | left |
| 120.4 m | Loswandkamine (`loswandkamine`) | Zimmersteig (`zimmersteig`) | left |
| 121.3 m | Grümpel (`grumpel`) | Rösenrot (`rosenrot`) | left |
| 121.5 m | Grümpel (`grumpel`) | Jacky (`jacky`) | left |
| 121.6 m | Hintsteinersteig (`hintsteinersteig`) | Nieberlsteig (`nieberlsteig`) | left |
| 122.1 m | Gaisersteig (`gaisersteig`) | Postlsteig (`postlsteig`) | left |
| 122.2 m | Klettersteig Michel (`klettersteig-michel`) | Klettersteig Michel (`klettersteig-michel-2`) | folded into `klettersteig-michel-2` |
| 122.4 m | Vía Ferrata Cresta Sobrón. Tramo 1 (K2) (`via-ferrata-cresta-sobron-tramo-1-k2`) | Vía Ferrata Cresta Sobrón. Tramo 2 (K3) (`via-ferrata-cresta-sobron-tramo-2-k3`) | left |
| 122.6 m | Draschgrat (`draschgrat`) | ÖAK-Jubiläumsweg (`oak-jubilaumsweg`) | folded into `draschgrat-2` |
| 123.1 m | Schlossalmblick (Laabkopf) Klettersteig (D) (`schlossalmblick-laabkopf-klettersteig-d`) | Übungsklettersteig (E) (`ubungsklettersteig-e`) | left |
| 123.3 m | Jugendzeit (`jugendzeit`) | July (`july`) | left |
| 123.4 m | Jugendzeit (`jugendzeit`) | Rosenkavalier (`rosenkavalier`) | left |
| 123.9 m | Passerelle / Hängebrücke (`passerelle-hangebrucke`) | Via ferrata Les Contreforts (`via-ferrata-les-contreforts`) | left |
| 125.1 m | Sdc (`sdc`) | Via ferrata "Fausto Susatti" (`via-ferrata-fausto-susatti`) | left |
| 125.3 m | Fun in the sun (`fun-in-the-sun`) | Panorama (`panorama`) | left |
| 125.7 m | Brunnerweg (`brunnerweg`) | Direkte neue Richterkante (`direkte-neue-richterkante`) | left |
| 126.1 m | Eichertsteig (`eichertsteig`) | Nieberlsteig (`nieberlsteig`) | folded into `eichertsteig-2` |
| 126.1 m | Erlebnissteig (`erlebnissteig`) | Kletterpark und Flyfox Mittelberg (`kletterpark-und-flyfox-mittelberg`) | left |
| 126.3 m | Fredi (`fredi`) | Hintsteinersteig (`hintsteinersteig`) | left |
| 126.3 m | Mingma-Steig (`mingma-steig`) | Via Steinbock (`via-steinbock`) | left |
| 126.4 m | Laxersteig Klettersteig (`laxersteig-klettersteig`) | Schützensteig Klettersteig (`schutzensteig-klettersteig`) | left |
| 126.7 m | Klettersteig "Jubiläumssteig" (`klettersteig-jubilaumssteig`) | Westgrat Klettersteig (`westgrat-klettersteig`) | left |
| 127.1 m | Heidi Klettersteig (`heidi-klettersteig`) | Kalo Jugendklettersteig (`kalo-jugendklettersteig`) | left |
| 127.4 m | 98 Octans (`98-octans`) | Apia (`apia`) | left |
| 127.6 m | Pfeilspitzwand Klettersteig (`pfeilspitzwand-klettersteig`) | Zimmereben Klettersteig (`zimmereben-klettersteig`) | left |
| 127.6 m | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | left |
| 127.9 m | Klettersteig Braunwald / Eggstöcke Abstieg (`klettersteig-braunwald-eggstocke-abstieg`) | Klettersteig Braunwald / Eggstöcke Teil1 (`klettersteig-braunwald-eggstocke-teil1-2`) | left |
| 128.4 m | Tierbergli-Klettersteig (`tierbergli-klettersteig-2`) | Umgehung Schlüsselstelle (`umgehung-schlusselstelle`) | left |
| 128.5 m | Happy Gelu Day (`happy-gelu-day`) | Hurra die Gams (`hurra-die-gams`) | left |
| 128.9 m | ÖTK-Steig (`otk-steig`) | Völlerin-Steig (`vollerin-steig`) | left |
| 129.2 m | Vorderer Karlspitze Südostgrat (`vorderer-karlspitze-sudostgrat`) | Wirtskante (`wirtskante`) | left |
| 130.7 m | Klettersteig Espresso (`klettersteig-espresso`) | Stöpselsteig (`stopselsteig`) | left |
| 130.8 m | Übungsklettersteig St. Adolari II (D/E) (`ubungsklettersteig-st-adolari-ii-d-e`) | Übungsklettersteig St. Adolari IV (C) (`ubungsklettersteig-st-adolari-iv-c`) | left |
| 131.5 m | Sternschnuppe (`sternschnuppe`) | Willis weiter Weg (`willis-weiter-weg`) | left |
| 131.6 m | Schlossalmblick (Laabkopf) Klettersteig (D) (`schlossalmblick-laabkopf-klettersteig-d`) | Übungsklettersteig (B) (`ubungsklettersteig-b`) | left |
| 131.8 m | Ferrata Innerkofler - De-Luca / Klettersteig Paternkofel (`ferrata-innerkofler-de-luca-klettersteig-paternkofel`) | Patern Gallerie und Kriegssteige (`patern-gallerie-und-kriegssteige`) | left |
| 132.0 m | Via Ferrata du Fenouillèdes: La Panoramique (`via-ferrata-du-fenouilledes-la-panoramique`) | Via Ferrata du Fenouillèdes: La Pichona (`via-ferrata-du-fenouilledes-la-pichona`) | left |
| 132.2 m | Hurra die Gams (`hurra-die-gams`) | Shorty (`shorty`) | left |
| 132.6 m | Fredsteig (`fredsteig`) | Nieberlsteig (`nieberlsteig`) | folded into `fredsteig-2` |
| 132.7 m | East Vertical (`east-vertical`) | Kleiner Buchstein Südwestgrat (`kleiner-buchstein-sudwestgrat`) | left |
| 132.9 m | Bärenlochsteig (`barenlochsteig-2`) | Wildfährte (`wildfahrte`) | folded into `barenlochsteig` |
| 132.9 m | Heidi Klettersteig (`heidi-klettersteig`) | Kala Jugendklettersteig (`kala-jugendklettersteig`) | left |
| 133.1 m | Speedy-Klettersteig (`speedy-klettersteig`) | Türkenkopf Klettersteig (`turkenkopf-klettersteig`) | left |
| 133.2 m | Klettersteig Leogang Süd (D/E) (`klettersteig-leogang-sud-d-e`) | Normalweg (`normalweg-2`) | left |
| 133.3 m | Richterweg (`richterweg`) | Stadelwandgrat (`stadelwandgrat`) | left |
| 133.5 m | Nieberlsteig (`nieberlsteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 133.6 m | Via ferrata alla Pietra di Bismantova (settore 1) (`via-ferrata-alla-pietra-di-bismantova-settore-1`) | Via ferrata alla Pietra di Bismantova (settore 2) o Ferrata degli Alpini (`via-ferrata-alla-pietra-di-bismantova-settore-2-o-ferrata-degli-alpini`) | left |
| 134.2 m | El Chorro Via Ferrata (`el-chorro-via-ferrata`) | El Chorro Via Ferrata (`el-chorro-via-ferrata-2`) | folded into `el-chorro-via-ferrata-2` |
| 134.4 m | Fredsteig (`fredsteig`) | Hintsteinersteig (`hintsteinersteig`) | folded into `fredsteig-2` |
| 134.4 m | Hintsteinersteig (`hintsteinersteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 134.9 m | Hüttengrat (`huttengrat-2`) | Nordwestgrat (`nordwestgrat`) | left |
| 135.0 m | Neuer Innerkoflersteig (`neuer-innerkoflersteig`) | Völlerin-Steig (`vollerin-steig`) | left |
| 135.4 m | Klettersteig Espresso (`klettersteig-espresso`) | Klettersteig Oldtimer (`klettersteig-oldtimer`) | left |
| 136.0 m | Geisterdach (`geisterdach`) | Grümpel (`grumpel`) | left |
| 136.2 m | Auf die Schnelle (`auf-die-schnelle`) | Platenweg Variante (`platenweg-variante`) | left |
| 136.4 m | Tabaretta Klettersteig (`tabaretta-klettersteig`) | Tabaretta-Klettersteig - Via ferrata di Punta Tabaretta (`tabaretta-klettersteig-via-ferrata-di-punta-tabaretta`) | left |
| 136.6 m | Brunnerweg (`brunnerweg`) | Richterkante (`richterkante`) | left |
| 136.7 m | Forstenlechner (`forstenlechner`) | Kleiner Buchstein Südwestgrat (`kleiner-buchstein-sudwestgrat`) | left |
| 136.8 m | Hunerkogel Klettersteig (`hunerkogel-klettersteig`) | Hunerschartensteig (`hunerschartensteig`) | left |
| 137.3 m | Blutspur (`blutspur`) | Völlerin-Steig (`vollerin-steig`) | left |
| 137.4 m | Neustädtergrat (`neustadtergrat`) | Richterweg (`richterweg`) | left |
| 137.9 m | Rigelekante (`rigelekante`) | Wie a Klassiker (`wie-a-klassiker`) | left |
| 138.0 m | Nordwestgrat (`nordwestgrat`) | Westtangente (`westtangente`) | left |
| 138.1 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | left |
| 138.8 m | Südwandsteig, AV428c (`sudwandsteig-av428c`) | Wildental Klettersteig, AV428b (`wildental-klettersteig-av428b`) | left |
| 139.1 m | Ferrata Maria e Andrea Ferrari - Ra Bujela (`ferrata-maria-e-andrea-ferrari-ra-bujela`) | Ferrata Ra Pegna (`ferrata-ra-pegna`) | left |
| 139.2 m | Passerelle / Hängebrücke (`passerelle-hangebrucke`) | Via ferrata Plein Vide 1 (`via-ferrata-plein-vide-1`) | left |
| 139.3 m | Fleischbank Nordgrat (`fleischbank-nordgrat`) | Via Classica (`via-classica`) | left |
| 139.3 m | Florasteig (`florasteig`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 139.4 m | Saalfeldner Höhenweg, AV428 (`saalfeldner-hohenweg-av428`) | Wildental Klettersteig, AV428b (`wildental-klettersteig-av428b`) | left |
| 139.5 m | Maiklsteig Klettersteig (`maiklsteig-klettersteig`) | Wilder-Kaiser-Steig (`wilder-kaiser-steig-4`) | left |
| 139.7 m | Karl-Kantner-Steig (`karl-kantner-steig-2`) | Raxenmäuersteig (`raxenmauersteig`) | folded into `karl-kantner-steig` |
| 139.7 m | Klettersteig Braunwald / Eggstöcke Abstieg (`klettersteig-braunwald-eggstocke-abstieg`) | Klettersteig Braunwald / Eggstöcke Teil2 (`klettersteig-braunwald-eggstocke-teil2`) | left |
| 140.0 m | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | Tauernblick Klettersteig (C/D) (`tauernblick-klettersteig-c-d`) | left |
| 140.4 m | Anderls Neubeginn (`anderls-neubeginn`) | Die Glorreichen 7 (`die-glorreichen-7`) | left |
| 142.8 m | Gemstritt + Adlerhorst (`gemstritt-adlerhorst`) | KS Rigidalstockwand (`ks-rigidalstockwand`) | left |
| 143.0 m | Springlessteig (`springlessteig`) | Steirerspur (`steirerspur`) | left |
| 143.0 m | Technikersteig (`technikersteig`) | Wagnersteig (`wagnersteig`) | left |
| 143.5 m | Hirschinger-Klettersteig (B/C) (`hirschinger-klettersteig-b-c`) | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | left |
| 143.7 m | Eichertsteig (`eichertsteig-2`) | Fredsteig (`fredsteig`) | folded into `fredsteig-2` |
| 143.8 m | Gaisersteig (`gaisersteig`) | Postlgrat (`postlgrat`) | left |
| 143.9 m | Hochgraben (`hochgraben`) | Pensionistenpfad (`pensionistenpfad`) | left |
| 143.9 m | Tegelbergsteig (`tegelbergsteig`) | Tegelbergsteig (Einstieg) (`tegelbergsteig-einstieg`) | left |
| 144.2 m | Kali Kinderklettersteig (`kali-kinderklettersteig`) | Kalo Jugendklettersteig (`kalo-jugendklettersteig`) | left |
| 144.3 m | Eichertsteig (`eichertsteig-2`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 144.3 m | Kitzlochklamm Klettersteig (`kitzlochklamm-klettersteig`) | Kitzlochklamm Klettersteig Klammfloh (`kitzlochklamm-klettersteig-klammfloh`) | left |
| 144.3 m | Klettersteig #Schlegeis 131 (`klettersteig-schlegeis-131`) | #Schlegeis 131 The Wall (`schlegeis-131-the-wall`) | left |
| 144.4 m | Mingma-Steig (`mingma-steig`) | Moni-Klettersteig (`moni-klettersteig`) | left |
| 144.6 m | Passerelle / Hängebrücke (`passerelle-hangebrucke`) | Via ferrata Plein Vide 2 (`via-ferrata-plein-vide-2`) | left |
| 144.7 m | Kleeblattsteig (`kleeblattsteig`) | Loswandkamine (`loswandkamine`) | left |
| 144.9 m | Erkersteig (`erkersteig`) | Hildegardsteig (`hildegardsteig`) | left |
| 144.9 m | Max-Klettersteig (`max-klettersteig`) | Schmiedsteig (`schmiedsteig`) | left |
| 145.1 m | Ponte Prova (`ponte-prova`) | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | left |
| 145.2 m | Burgenländervariante (`burgenlandervariante`) | Fredsteig (`fredsteig`) | folded into `fredsteig-2` |
| 145.6 m | Eichertsteig (`eichertsteig-2`) | Fredi (`fredi`) | left |
| 145.7 m | Burgenländervariante (`burgenlandervariante`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 145.7 m | Der Eiserne Weg (`der-eiserne-weg`) | Rammelkante (`rammelkante`) | left |
| 146.5 m | Klettersteig Hias (`klettersteig-hias`) | Schleierwasserfall-Leiter (`schleierwasserfall-leiter`) | left |
| 146.6 m | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | folded into `via-ferrata-arenazzo-2` |
| 147.0 m | Haidsteig (`haidsteig`) | Neuer Haidsteig (`neuer-haidsteig`) | left |
| 147.0 m | Via ferrata Miraveche Silanes K3 (`via-ferrata-miraveche-silanes-k3`) | Via ferrata Miraveche Silanes K4 (`via-ferrata-miraveche-silanes-k4`) | left |
| 147.1 m | 6 - Faulkogel (`6-faulkogel`) | Kesselfall Klettersteig (`kesselfall-klettersteig`) | left |
| 147.2 m | Elfengarten (`elfengarten`) | Michelangelo (`michelangelo`) | left |
| 147.9 m | Eichertsteig (`eichertsteig`) | Eichertsteig (`eichertsteig-2`) | folded into `eichertsteig-2` |
| 148.0 m | Saalfeldner Höhenweg, AV428 (`saalfeldner-hohenweg-av428-2`) | Südwandsteig, AV428c (`sudwandsteig-av428c`) | left |
| 148.2 m | Via Ferrata Arenazzo (`via-ferrata-arenazzo-2`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | left |
| 148.3 m | Dopaminklettersteig (`dopaminklettersteig`) | Klettersteig Endorphin (`klettersteig-endorphin`) | left |
| 148.6 m | Burgenländervariante (`burgenlandervariante`) | Fredi (`fredi`) | left |
| 148.9 m | Kala Jugendklettersteig (`kala-jugendklettersteig`) | Kali Kinderklettersteig (`kali-kinderklettersteig`) | left |
| 148.9 m | Trüffelsau (`truffelsau`) | Turnerbergsteigersteig (`turnerbergsteigersteig`) | left |
| 149.0 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | folded into `via-ferrata-arenazzo-2` |
| 149.1 m | Dopaminklettersteig (`dopaminklettersteig`) | Familienklettersteig (`familienklettersteig`) | left |
| 149.2 m | Gebirgsvereinssteig (`gebirgsvereinssteig`) | Grafenbergsteig (`grafenbergsteig-2`) | folded into `grafenbergsteig-3` |
| 149.5 m | Gebirgsvereinssteig (`gebirgsvereinssteig`) | Grafenbergsteig (`grafenbergsteig`) | folded into `grafenbergsteig-3` |
| 150.1 m | 2 - Mooskopf (`2-mooskopf`) | Kesselfall Klettersteig (`kesselfall-klettersteig`) | left |
| 150.2 m | Draschgrat (`draschgrat-2`) | ÖAK-Jubiläumsweg (`oak-jubilaumsweg`) | left |
| 150.3 m | Hohe Mut Klettersteig (`hohe-mut-klettersteig`) | Hohe Mut Klettersteig (`hohe-mut-klettersteig-2`) | folded into `hohe-mut-klettersteig-2` |
| 151.0 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Stöpselsteig (`stopselsteig`) | left |
| 151.1 m | Ponte Prova (`ponte-prova`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | left |
| 151.6 m | Via Ferrata Rocher du Saint-Julien: La Nouvelle Venue (`via-ferrata-rocher-du-saint-julien-la-nouvelle-venue`) | Via Ferrata Rocher du Saint-Julien: La Testouriasso (`via-ferrata-rocher-du-saint-julien-la-testouriasso`) | left |
| 151.8 m | Hundskopfklettersteig (Sektion 1) (`hundskopfklettersteig-sektion-1`) | Stripsenkopf Klettersteig (`stripsenkopf-klettersteig`) | left |
| 152.4 m | Jakobsweg (`jakobsweg`) | Vorderer Karlspitze Südostgrat (`vorderer-karlspitze-sudostgrat`) | left |
| 152.9 m | Duettsteig (`duettsteig`) | ÖAK-Jubiläumsweg (`oak-jubilaumsweg`) | left |
| 152.9 m | Hurra die Gams (`hurra-die-gams`) | Inflagranti (`inflagranti`) | left |
| 153.1 m | Casa Zmeului (`casa-zmeului`) | Peretele Zânelor (`peretele-zanelor`) | left |
| 153.3 m | Brunnbachsteig (`brunnbachsteig`) | Klettersteig Espresso (`klettersteig-espresso`) | left |
| 153.3 m | Geiler Hengst (`geiler-hengst`) | Geiler Hengst (`geiler-hengst-2`) | folded into `geiler-hengst` |
| 154.5 m | Adrenalinklettersteig (`adrenalinklettersteig`) | Galitzenklammklettersteig (`galitzenklammklettersteig`) | left |
| 155.6 m | Dachstein Randkluft-Klettersteig (`dachstein-randkluft-klettersteig`) | Schulter Klettersteig Dachstein (`schulter-klettersteig-dachstein`) | left |
| 155.7 m | Grümpel (`grumpel`) | Jugendzeit (`jugendzeit`) | left |
| 156.3 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Klettersteig Oldtimer (`klettersteig-oldtimer`) | left |
| 156.4 m | Robansersteig (`robansersteig`) | Wolfsteig (`wolfsteig`) | left |
| 156.5 m | Panorama (`panorama`) | Thronleiter (`thronleiter`) | left |
| 156.6 m | Galitzenklammklettersteig (`galitzenklammklettersteig`) | Klettersteig Endorphin (`klettersteig-endorphin`) | left |
| 157.0 m | Ferrata Gianni Aglio (`ferrata-gianni-aglio`) | Ferrata Gianni Aglio (deviazione per Torre Aglio) (`ferrata-gianni-aglio-deviazione-per-torre-aglio`) | left |
| 157.2 m | Nordwestgrat (`nordwestgrat`) | Südwestkante (`sudwestkante`) | left |
| 157.6 m | Direkter SW-Kantensockel (`direkter-sw-kantensockel`) | Eisenerzer Klettersteig (`eisenerzer-klettersteig`) | left |
| 157.7 m | Ponte Arenazzo 1 (`ponte-arenazzo-1`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | left |
| 157.9 m | Hilde-Klettersteig (`hilde-klettersteig`) | Klettersteig Peter (`klettersteig-peter`) | left |
| 158.5 m | Ferrata del Calderone (`ferrata-del-calderone`) | Ferrata "Ricci" (`ferrata-ricci`) | left |
| 158.5 m | Grafenbergsteig (`grafenbergsteig`) | Grafenbergsteig (`grafenbergsteig-2`) | folded into `grafenbergsteig-3` |
| 158.8 m | Dopaminklettersteig (`dopaminklettersteig`) | Galitzenklammklettersteig (`galitzenklammklettersteig`) | left |
| 159.3 m | Bruderherz (`bruderherz`) | Brunnerweg (`brunnerweg`) | left |
| 159.3 m | Heroldweg (`heroldweg`) | Stripsenzahn (`stripsenzahn`) | left |
| 159.7 m | Pot čez Žrelo (`pot-cez-zrelo`) | Slovenska pot (`slovenska-pot`) | left |
| 160.4 m | Fredsteig (`fredsteig-2`) | Technikersteig (`technikersteig`) | left |
| 160.6 m | Ferrata Cuore alla Croce (`ferrata-cuore-alla-croce`) | via del cuore alla croce (`via-del-cuore-alla-croce`) | left |
| 160.9 m | Burgenländervariante (`burgenlandervariante`) | Eichertsteig (`eichertsteig`) | folded into `eichertsteig-2` |
| 161.1 m | Fredsteig (`fredsteig`) | Gittisteig (`gittisteig`) | folded into `fredsteig-2` |
| 161.1 m | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | Via Ferrata Belvedere (`via-ferrata-belvedere`) | left |
| 161.4 m | Via Ferrata di Casimiro (`via-ferrata-di-casimiro`) | Via Ferrata di Casimiro (`via-ferrata-di-casimiro-2`) | folded into `via-ferrata-di-casimiro-2` |
| 161.6 m | Gittisteig (`gittisteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 162.0 m | Ricco di caprio (`ricco-di-caprio`) | Steinsee Klettersteig (`steinsee-klettersteig`) | left |
| 162.3 m | GuSto (`gusto`) | Steinsee Klettersteig (`steinsee-klettersteig`) | left |
| 162.5 m | Eichertsteig (`eichertsteig`) | Gittisteig (`gittisteig`) | folded into `eichertsteig-2` |
| 163.7 m | Technikersteig (`technikersteig`) | Wienersteig (`wienersteig-2`) | left |
| 163.9 m | Fredi (`fredi`) | Gittisteig (`gittisteig`) | left |
| 164.0 m | Direkte neue Richterkante (`direkte-neue-richterkante`) | Stadelwandgrat (`stadelwandgrat`) | left |
| 164.1 m | Bärenlochsteig (`barenlochsteig`) | Wildfährte (`wildfahrte`) | left |
| 164.1 m | Klettersteig Espresso (`klettersteig-espresso`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 164.3 m | Alter Haidsteig (`alter-haidsteig`) | Neuer Haidsteig (`neuer-haidsteig`) | left |
| 165.2 m | Nordwestgrat (`nordwestgrat`) | Rechte Südwandplatten (`rechte-sudwandplatten`) | left |
| 166.9 m | Auf die Schnelle (`auf-die-schnelle`) | Plattenweg links (`plattenweg-links`) | left |
| 167.2 m | Via Ferrata La Cascade de l'Oule: Le Grand Dièdre (`via-ferrata-la-cascade-de-l-oule-le-grand-diedre`) | Via Ferrata La Cascade de l'Oule: Vire des Lavandières (`via-ferrata-la-cascade-de-l-oule-vire-des-lavandieres`) | left |
| 167.3 m | Klettersteig Wartsteinband (`klettersteig-wartsteinband`) | Sternschnuppe (`sternschnuppe`) | left |
| 167.3 m | Robansersteig (`robansersteig`) | Springlessteig (`springlessteig`) | left |
| 167.4 m | Les Via Ferrata du Diable: Le Chemin de la Vierge (`les-via-ferrata-du-diable-le-chemin-de-la-vierge`) | Les Via Ferrata du Diable: Via Ferrata des Rois Mages (`les-via-ferrata-du-diable-via-ferrata-des-rois-mages`) | left |
| 168.2 m | Hirschinger-Klettersteig (D/E) (`hirschinger-klettersteig-d-e`) | Tauernblick Klettersteig (C) (`tauernblick-klettersteig-c`) | left |
| 168.3 m | Huterlaner Klettersteig (`huterlaner-klettersteig`) | Zimmereben Klettersteig (`zimmereben-klettersteig`) | left |
| 168.5 m | Eichertsteig (`eichertsteig`) | Fredi (`fredi`) | folded into `eichertsteig-2` |
| 168.5 m | Klettersteig King Swing (`klettersteig-king-swing`) | Schmiedsteig (`schmiedsteig`) | left |
| 168.6 m | Übungsklettersteig St. Adolari I (C/D) (`ubungsklettersteig-st-adolari-i-c-d`) | Übungsklettersteig St. Adolari IV (C) (`ubungsklettersteig-st-adolari-iv-c`) | left |
| 169.0 m | Klettersteig Winkelturm Ostgrad (`klettersteig-winkelturm-ostgrad`) | Kletterstieg Winkelturm/Clampil (`kletterstieg-winkelturm-clampil`) | left |
| 169.4 m | Fredi (`fredi`) | Wagnersteig (`wagnersteig`) | left |
| 169.4 m | Notabstieg (`notabstieg-2`) | Pannorama Klettersteig (`pannorama-klettersteig`) | left |
| 170.0 m | Rocher Saint-Pierre (`rocher-saint-pierre`) | Via Ferrata Rocher Saint-Pierre II (`via-ferrata-rocher-saint-pierre-ii`) | left |
| 170.3 m | Anderls Neubeginn (`anderls-neubeginn`) | Käptn Blaueis (`kaptn-blaueis`) | left |
| 170.4 m | Les Via Ferrata de Bellevaux: Cascade des Nants (`les-via-ferrata-de-bellevaux-cascade-des-nants`) | Les Via Ferrata de Bellevaux: La Grotte de Cristal (`les-via-ferrata-de-bellevaux-la-grotte-de-cristal`) | left |
| 171.1 m | Südwandsteig (III-) (`sudwandsteig-iii`) | Tonisteig (`tonisteig`) | left |
| 171.4 m | Ein Stück vom Himmer (`ein-stuck-vom-himmer`) | Steinsee Klettersteig (`steinsee-klettersteig`) | left |
| 171.4 m | Les Via Ferrata du Diable: La Descente aux Enfers et la Montée au Purgatoire (`les-via-ferrata-du-diable-la-descente-aux-enfers-et-la-montee-au-purgatoire`) | Les Via Ferrata du Diable: Via Ferrata des Angelots (`les-via-ferrata-du-diable-via-ferrata-des-angelots`) | left |
| 172.3 m | Boèseekofel Klettersteig (`boeseekofel-klettersteig`) | Boèseekofel Klettersteig (Piz da Lech) (`boeseekofel-klettersteig-piz-da-lech`) | left |
| 172.6 m | Michelangelo (`michelangelo`) | Schlangengrube (`schlangengrube`) | left |
| 172.8 m | Brunnbachsteig (`brunnbachsteig`) | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | left |
| 173.3 m | Klettersteig "Jubiläumssteig" (`klettersteig-jubilaumssteig`) | Westwand Klettersteig (`westwand-klettersteig`) | left |
| 173.5 m | Alpenvereinssteig (`alpenvereinssteig`) | Gustav Jahn Steig (`gustav-jahn-steig-2`) | left |
| 174.6 m | Adrenalinklettersteig (`adrenalinklettersteig`) | Klettersteig der 24er Hochgebirgsjäger (`klettersteig-der-24er-hochgebirgsjager`) | left |
| 174.7 m | Fredsteig (`fredsteig`) | Wagnersteig (`wagnersteig`) | folded into `fredsteig-2` |
| 175.2 m | Les Via Ferrata du Diable: La Traversée des Anges (`les-via-ferrata-du-diable-la-traversee-des-anges`) | Les Via Ferrata du Diable: Via Ferrata des Angelots (`les-via-ferrata-du-diable-via-ferrata-des-angelots`) | left |
| 175.5 m | Duettsteig (`duettsteig`) | Trüffelsau (`truffelsau`) | left |
| 175.6 m | Wagnersteig (`wagnersteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 175.9 m | Georg Jäger-Steig (`georg-jager-steig-2`) | Georg Jäger-Steig (`georg-jager-steig-4`) | folded into `georg-jager-steig` |
| 176.3 m | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c-2`) | Weitmoserklettersteig (B/C) (`weitmoserklettersteig-b-c-2`) | left |
| 176.8 m | Saalfeldner Höhenweg, AV428 (`saalfeldner-hohenweg-av428-2`) | Wildental Klettersteig, AV428b (`wildental-klettersteig-av428b`) | left |
| 177.7 m | Mauerläufer Klettersteig (D/E) (`mauerlaufer-klettersteig-d-e`) | Schöngänge (`schongange`) | left |
| 177.7 m | Steirerspur (`steirerspur`) | Wolfsteig (`wolfsteig`) | left |
| 178.2 m | 2 Länderklettersteig (`2-landerklettersteig`) | Walsersteig (`walsersteig`) | left |
| 178.5 m | Bert-Rinesch Klettersteig (`bert-rinesch-klettersteig`) | Steh auf Manderl (`steh-auf-manderl`) | left |
| 178.6 m | Draschgrat (`draschgrat-2`) | Trüffelsau (`truffelsau`) | left |
| 178.8 m | ÖAK-Jubiläumsweg (`oak-jubilaumsweg`) | Turnerbergsteigersteig (`turnerbergsteigersteig`) | left |
| 179.0 m | Himmelsleiter (Intersport Klettersteig) (`himmelsleiter-intersport-klettersteig`) | Intersport Klettersteig (`intersport-klettersteig-2`) | left |
| 179.1 m | Ponte Arenazzo 2 (`ponte-arenazzo-2`) | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | left |
| 179.6 m | Eichertsteig (`eichertsteig`) | Wienersteig (`wienersteig-2`) | folded into `eichertsteig-2` |
| 179.6 m | Ottenalm Direttissima (`ottenalm-direttissima`) | Walchseerunde (`walchseerunde`) | left |
| 180.5 m | Stadelwandgrat (`stadelwandgrat`) | Stadelwandverschneidung (`stadelwandverschneidung`) | left |
| 180.8 m | Eichertsteig (`eichertsteig`) | Fredsteig (`fredsteig`) | folded into `fredsteig-2` |
| 181.4 m | Brunnerweg (`brunnerweg`) | Stadelwandverschneidung (`stadelwandverschneidung`) | left |
| 181.9 m | Eichertsteig (`eichertsteig`) | Wienersteig (`wienersteig`) | folded into `wienersteig-2` |
| 182.0 m | Les Via Ferrata du Diable: La Montée au Ciel (`les-via-ferrata-du-diable-la-montee-au-ciel`) | Les Via Ferrata du Diable: Via Ferrata des Diablotins (`les-via-ferrata-du-diable-via-ferrata-des-diablotins`) | left |
| 182.0 m | Ponti Tibetani di Sasso di Castalda (`ponti-tibetani-di-sasso-di-castalda`) | Via Ferrata Arenazzo (`via-ferrata-arenazzo`) | folded into `via-ferrata-arenazzo-2` |
| 182.6 m | Koschlak-Klettersteig (`koschlak-klettersteig`) | Türkenkopf Klettersteig (`turkenkopf-klettersteig`) | left |
| 182.6 m | Steinberger Weg Cellon (`steinberger-weg-cellon`) | Via ferrata Senza Confini (`via-ferrata-senza-confini`) | left |
| 182.6 m | Vía Ferrata Cresta Sobrón. Tramo 2 (K3) (`via-ferrata-cresta-sobron-tramo-2-k3`) | Vía Ferrata Cresta Sobrón. Tramo 3 (K4) (`via-ferrata-cresta-sobron-tramo-3-k4`) | left |
| 183.0 m | Nieberlsteig (`nieberlsteig`) | Technikersteig (`technikersteig`) | left |
| 183.2 m | Apia (`apia`) | Via del Carles (`via-del-carles`) | left |
| 183.2 m | Les Via Ferrata du Diable: La Descente aux Enfers et la Montée au Purgatoire (`les-via-ferrata-du-diable-la-descente-aux-enfers-et-la-montee-au-purgatoire`) | Les Via Ferrata du Diable: Via Ferrata des Diablotins (`les-via-ferrata-du-diable-via-ferrata-des-diablotins`) | left |
| 183.3 m | Eichertsteig (`eichertsteig`) | Technikersteig (`technikersteig`) | folded into `eichertsteig-2` |
| 183.5 m | Kletterpark und Flyfox Mittelberg (`kletterpark-und-flyfox-mittelberg`) | Murmeltiersteig (`murmeltiersteig`) | left |
| 183.7 m | Grünstein - Intersport Renoth Gipfelwand (`grunstein-intersport-renoth-gipfelwand`) | Grünstein Klettersteig - Isidorvariante (`grunstein-klettersteig-isidorvariante`) | left |
| 184.1 m | Via ferrata "Fortica" (`via-ferrata-fortica`) | Via ferrata "Fortica" (`via-ferrata-fortica-2`) | folded into `via-ferrata-fortica` |
| 184.5 m | Nieberlsteig (`nieberlsteig`) | Wagnersteig (`wagnersteig`) | left |
| 185.6 m | 5 - Ennskraxn (`5-ennskraxn`) | Kesselfall Klettersteig (`kesselfall-klettersteig`) | left |
| 185.8 m | 1. Band (`1-band`) | Berchtesgadener Weg (`berchtesgadener-weg`) | left |
| 186.0 m | Gemstritt + Adlerhorst (`gemstritt-adlerhorst`) | KS Rigidalstockgrat (`ks-rigidalstockgrat`) | left |
| 186.1 m | Seilbrücke (B) (`seilbrucke-b`) | Weitmoserklettersteig (B/C) (`weitmoserklettersteig-b-c-2`) | left |
| 186.2 m | Höhenglücksteig (`hohenglucksteig`) | Via Ferrata Piccoli (`via-ferrata-piccoli`) | left |
| 186.4 m | Klettersteig Gosauschmied Hammer (`klettersteig-gosauschmied-hammer`) | Moritz-Klettersteig (`moritz-klettersteig`) | left |
| 186.5 m | Bügeleisenkante (`bugeleisenkante`) | Laserz Klettersteig (`laserz-klettersteig`) | left |
| 186.9 m | Eichertsteig (`eichertsteig`) | Fredsteig (`fredsteig-2`) | folded into `eichertsteig-2` |
| 187.4 m | Klettersteig Braunwald / Eggstöcke (`klettersteig-braunwald-eggstocke`) | Klettersteig Braunwald / Eggstöcke Teil1 (`klettersteig-braunwald-eggstocke-teil1`) | left |
| 187.5 m | Grafenbergsteig (`grafenbergsteig`) | Wildenauersteig (`wildenauersteig-2`) | folded into `grafenbergsteig-3` |
| 188.4 m | Familienklettersteig Mayrhofen (`familienklettersteig-mayrhofen`) | Zimmereben Klettersteig (`zimmereben-klettersteig`) | left |
| 189.4 m | Dahoam is Dahoam (`dahoam-is-dahoam`) | Hochthron-Klettersteig (`hochthron-klettersteig`) | left |
| 189.4 m | Richterkante (`richterkante`) | Stadelwandgrat (`stadelwandgrat`) | left |
| 191.6 m | Grafenbergsteig (`grafenbergsteig-3`) | Wildenauersteig (`wildenauersteig-2`) | left |
| 192.2 m | Arête Ouest du Ponset (`arete-ouest-du-ponset`) | La Diagonale (`la-diagonale`) | left |
| 192.5 m | Klettersteig Gams (`klettersteig-gams`) | Klettersteig Himmeleck (`klettersteig-himmeleck`) | left |
| 192.6 m | Prechtig (`prechtig`) | Schluchtkante (`schluchtkante-2`) | left |
| 192.8 m | Cimone Couloir (`cimone-couloir`) | Haserlstiege (`haserlstiege`) | left |
| 193.5 m | Via Ferrata Zandonella (`via-ferrata-zandonella`) | Via Ferrata Zandonella (`via-ferrata-zandonella-2`) | folded into `via-ferrata-zandonella-2` |
| 194.2 m | Gorjanska (`gorjanska`) | Kugyjeva (`kugyjeva`) | left |
| 194.6 m | Blutspur (`blutspur`) | Matthias Prinner Klettersteig (`matthias-prinner-klettersteig`) | left |
| 194.6 m | Caino e Abele (`caino-e-abele`) | Sdc p1-2 (`sdc-p1-2`) | left |
| 195.1 m | Mauskarspitze Klettersteig (C) (`mauskarspitze-klettersteig-c`) | Weitmoserklettersteig (B/C) (`weitmoserklettersteig-b-c-2`) | folded into `mauskarspitze-klettersteig-c-2` |
| 195.5 m | Banch de Campagnacia (`banch-de-campagnacia`) | Via Ferrata Bepi Zac (`via-ferrata-bepi-zac`) | left |
| 195.5 m | Bügeleisenkante (`bugeleisenkante`) | Holzteller (`holzteller`) | left |
| 196.1 m | 3 - Tappenkar (`3-tappenkar`) | Kesselfall Klettersteig (`kesselfall-klettersteig`) | left |
| 196.3 m | Via Ferrata Tomaselli Klettersteig (`via-ferrata-tomaselli-klettersteig`) | Via Ferrata Tomaselli Klettersteig - Abstieg (`via-ferrata-tomaselli-klettersteig-abstieg`) | left |
| 196.9 m | Via ferrata alla Pietra di Bismantova (settore 1) (`via-ferrata-alla-pietra-di-bismantova-settore-1`) | Via Ferrata Orto Del Mandorlo (`via-ferrata-orto-del-mandorlo`) | left |
| 196.9 m | Via Ferrata Rocher Saint-Pierre I (`via-ferrata-rocher-saint-pierre-i`) | Via Ferrata Rocher Saint-Pierre II (`via-ferrata-rocher-saint-pierre-ii`) | left |
| 197.2 m | Gams Kitz Klettersteig (A/B) (`gams-kitz-klettersteig-a-b`) | Klettersteig Weiße Gams (D) (`klettersteig-weiße-gams-d`) | left |
| 197.6 m | Frauenluckensteig (`frauenluckensteig`) | Neuer Innerkoflersteig (`neuer-innerkoflersteig`) | left |
| 197.7 m | Martinsteig (`martinsteig`) | Raxenmäuersteig (`raxenmauersteig`) | left |
| 197.9 m | Amon Klettersteig (`amon-klettersteig`) | Übergang Steiner Scharte (`ubergang-steiner-scharte`) | left |
| 197.9 m | percorso alpinistico del Pointisel (`percorso-alpinistico-del-pointisel`) | percorso alpinistico del Pointisel (`percorso-alpinistico-del-pointisel-2`) | folded into `percorso-alpinistico-del-pointisel` |
| 199.0 m | Blutspur (`blutspur`) | Postlgrat (`postlgrat`) | left |
| 199.4 m | Les Via Ferrata du Diable: La Descente aux Enfers et la Montée au Purgatoire (`les-via-ferrata-du-diable-la-descente-aux-enfers-et-la-montee-au-purgatoire`) | Les Via Ferrata du Diable: La Traversée des Anges (`les-via-ferrata-du-diable-la-traversee-des-anges`) | left |
| 199.5 m | 2º escape Vía Ferrata de Valdeón (`2o-escape-via-ferrata-de-valdeon`) | Vía Ferrata de Valdeón (`via-ferrata-de-valdeon`) | left |
| 199.6 m | Hochthron-Klettersteig (`hochthron-klettersteig`) | Südwand (`sudwand`) | left |
| 199.7 m | ÖTK-Steig (`otk-steig`) | Postlgrat (`postlgrat`) | left |
