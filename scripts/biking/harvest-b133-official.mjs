#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-thirty-third queue batch: the next 45 queued regions
 * in order, starting at ar-mendoza — 14 more Argentina provinces, 4 Australia regions
 * (New South Wales, Jervis Bay Territory, Macquarie Island, Lord Howe Island), 9 Austria
 * provinces, 11 Belgium provinces and 7 Brazil states.
 *
 * Austria: GIP.at OGD Bikeroutes (package C, CC BY 4.0, Datenquelle: gip.gv.at) is an official
 * open route-line feed with Mountainbike Strecke and Singletrail lines. Its MTB routes are
 * imported as official trails for the eight Austria regions with GIP MTB routes
 * (Niederösterreich, Oberösterreich, Burgenland, Vorarlberg, Salzburg, Kärnten, Steiermark and
 * Wien), and their OpenStreetMap map-only fill is withheld. Tirol is already held in the parent
 * `austria` record (Land Tirol / TIRIS Radrouten Tirol, 736 official trails) and is not
 * republished; OSM map-only candidates for at-tirol stay map-only unless the overlap filter
 * matches a parent record.
 *
 * Argentina, Australia, Belgium and Brazil: no reusable official MTB route-line feed was found
 * for these provinces and states; OSM map-only candidates stay map-only unless the overlap
 * filter matches a parent record.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-23";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ar-mendoza",
  "ar-neuquen",
  "ar-chubut",
  "ar-rio-negro-argentina",
  "ar-santa-cruz-argentina",
  "ar-tierra-del-fuego",
  "ar-buenos-aires",
  "ar-ciudad-de-buenos-aires",
  "ar-santa-fe",
  "ar-tucuman",
  "ar-santiago-del-estero",
  "ar-san-luis",
  "ar-la-pampa",
  "ar-cordoba",
  "au-new-south-wales",
  "au-jervis-bay-territory",
  "au-macquarie-island",
  "au-lord-howe-island",
  "at-niederosterreich",
  "at-oberosterreich",
  "at-burgenland",
  "at-vorarlberg",
  "at-tirol",
  "at-salzburg",
  "at-karnten",
  "at-steiermark",
  "at-wien",
  "be-west-flanders",
  "be-hainaut",
  "be-namur",
  "be-luxembourg-belgium",
  "be-liege",
  "be-east-flanders",
  "be-antwerp",
  "be-limburg-belgium",
  "be-brussels",
  "be-flemish-brabant",
  "be-walloon-brabant",
  "br-rio-grande-do-sul",
  "br-roraima",
  "br-para-brazil",
  "br-acre",
  "br-amapa",
  "br-mato-grosso-do-sul",
  "br-parana",
];

const CHECKS_BY_PREFIX = {
  ar: {
    name: "Administración de Parques Nacionales (argentina.gob.ar/parquesnacionales), Argentine provincial governments and open-data portals, datos.gob.ar and OSM/HDX road datasets",
    url: "https://www.argentina.gob.ar/parquesnacionales/experiencias-del-turismo-de-naturaleza/cicloturismo",
    licence: "government-work-attribution",
    licenceUrl: "https://www.argentina.gob.ar/",
    reason:
      "Argentina was already checked for the parent country record `argentina` (source `ar-apn-nahuel-huapi-mtb`: the Nahuel Huapi MTB page offers GPX/KML/GeoJSON without a stated licence and the APN open-data catalogue has no route geometry); these ten provinces were checked again for this batch: no official open-licensed feed of cycling or MTB route lines was found in datos.gob.ar, the provincial open-data portals, the provincial tourism ministries or Administración de Parques Nacionales pages (APN's cicloturismo page describes riding options as text; park pages give map viewers without licensed cycling-route files, for example the El Palmar map page); Buenos Aires City open data publishes ciclovías GeoJSON under CC BY 2.5 AR, but these are urban bike lanes in the federal capital, not mountain-bike trails and not in these provinces; community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; the parent `argentina` record holds its 133 map-only trails and 0 official trails; OSM map-only candidates for these provinces stay map-only unless the overlap filter matches a parent record at the same name and point",
    sourceType:
      "The parent `argentina` record check `ar-apn-nahuel-huapi-mtb` and the batch check found no reusable official MTB route-line feed with a stated open licence: APN and park pages publish text descriptions or map viewers without licensed cycling-route files; datos.gob.ar and provincial open-data portals hold no cycling or MTB route layer; Buenos Aires City ciclovías GeoJSON (CC BY 2.5 AR) covers urban bike lanes in the capital, not MTB trails in these provinces; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found",
  },
  au: {
    "name": "Transport for NSW open data, NSW National Parks and Wildlife Service (nationalparks.nsw.gov.au), Parks Australia (Booderee National Park), City of Sydney open data, Tasmania Parks and Wildlife Service, Lord Howe Island Board and OSM/HDX road datasets",
    "url": "https://www.nationalparks.nsw.gov.au/things-to-do/cycling-trails",
    "licence": "government-work-attribution",
    "licenceUrl": "https://www.nsw.gov.au/",
    "reason": "no reusable official MTB route-line feed with a stated open licence was found for these Australia regions: NSW National Parks and Wildlife Service publishes dedicated mountain-bike and cycle-trail pages (Kembla Mountain Bike Trails, Illawarra Escarpment MTB Network, Muurlay Baamgala cycle trails, Mount Banks Road, Thredbo Valley Track) as PDF maps or factsheets, or points to Trailforks, which is a private community platform; Transport for NSW Infrastructure Cycleway Data and Sydney Region Pop-up Cycleway are urban cycling infrastructure, not MTB trails, and the hub download needs a login; the City of Sydney Sydney Cycling Map (CC BY 4.0) and the Eurobodalla Shire bicycle lane KML (CC BY) are urban road and path cycleways, not mountain-bike trails; Jervis Bay Territory and Booderee National Park publish a PDF park map and allow bicycles only on fire trails and formed roads, with GPX only through Trailforks; Macquarie Island is an uninhabited Tasmanian nature reserve and research station with no public cycling trails or route files; Lord Howe Island publishes walking-track maps as PDF with no MTB route feed; community GPX on Trailforks, Komoot and Wikiloc is not official; HDX layers are OSM roads only; OSM map-only candidates for these regions stay map-only unless the overlap filter matches a parent record at the same name and point",
    "sourceType": "NSW NPWS mountain-bike and cycle-trail pages are PDF maps or factsheets or link Trailforks; Transport for NSW cycleway and pop-up cycleway data are urban cycling infrastructure and login-gated; City of Sydney and Eurobodalla cycleways (CC BY) are urban road and path routes, not MTB trails; Booderee publishes a PDF map and allows bikes only on fire trails and formed roads; Macquarie Island has no public cycling trails; Lord Howe Island publishes walking maps as PDF; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found"
  },
  at: {
    "name": "Land Tirol / TIRIS Radrouten Tirol (at-tirol parent coverage), GIP.at OGD Bikeroutes, Austria province geoportals and open data (data.gv.at) and OSM/HDX road datasets",
    "url": "https://www.data.gv.at/datasets/3fefc838-791d-4dde-975b-a4131a54e7c5",
    "licence": "CC-BY-4.0",
    "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
    "reason": "Tirol is already covered by the parent `austria` record: Land Tirol / TIRIS Radrouten Tirol (CC0) Mountainbikestrecken and Single Trails were harvested into the parent record (736 official trails) and are not republished for the at-tirol admin-1 region; GIP.at OGD Bikeroutes (CC BY 4.0) also holds Tirol Mountainbike Strecke and Singletrail routes, but importing them would republish routes already held in the parent record, so they are not imported for at-tirol; the other Austria regions in this batch are imported from GIP.at; OSM map-only candidates for at-tirol stay map-only unless the overlap filter matches a parent record at the same name and point; community GPX on Trailforks, Komoot and Wikiloc is not official; HDX layers are OSM roads only",
    "sourceType": "Tirol official MTB routes (Land Tirol / TIRIS Radrouten Tirol, CC0) are already held in the parent `austria` record and are not republished; GIP.at OGD Bikeroutes also covers Tirol but is not imported for at-tirol to avoid republishing parent routes; OSM map-only trails stay map-only unless a parent-record duplicate is found"
  },
  be: {
    "name": "Sport Vlaanderen route finder, Toerisme Vlaanderen WFS (recreatief fietsnetwerk), SPW Wallonie RAVeL and Véloroutes GeoPackage, data.gov.be, geo.be and OSM/HDX road datasets",
    "url": "https://geoportail.wallonie.be/catalogue/ff71a317-fc05-4d0d-b30b-58a1740eb314.html",
    "licence": "CC-BY-4.0",
    "licenceUrl": "https://creativecommons.org/licenses/by/4.0/",
    "reason": "Belgium was already checked for the parent country record `belgium` (source `be-sport-vlaanderen-wallonie-mtb`: Sport Vlaanderen offers MTB GPX per route on its route finder without a stated open licence or bulk dataset, and Wallonia's open RAVeL layer covers general cycle routes without VTT designation); these provinces were checked again for this batch: no official open-licensed MTB route-line feed was found; the Flemish Toeristisch recreatief fietsnetwerk WFS (CC0) is a recreational road and cycle-node network, not mountain-bike trails; the Wallonia RAVeL and Véloroutes GeoPackage (CC BY 4.0) covers road, greenway and long-distance cycle routes, not mountain-bike trails; data.gov.be and geo.be hold reference and road data with no MTB route-layer feed; community GPX on Trailforks, Komoot and Wikiloc is not official; HDX layers are OSM roads only; the parent `belgium` record holds its 3,295 map-only trails and 0 official trails; OSM map-only candidates for these provinces stay map-only unless the overlap filter matches a parent record at the same name and point",
    "sourceType": "The parent `belgium` record check `be-sport-vlaanderen-wallonie-mtb` and the batch check found no reusable official MTB route-line feed with a stated open licence: Sport Vlaanderen MTB GPX per route has no open licence or bulk dataset; the Flemish Toeristisch recreatief fietsnetwerk WFS (CC0) is a road and node network; the Wallonia RAVeL and Véloroutes GeoPackage (CC BY 4.0) is general cycle routes without VTT designation; data.gov.be and geo.be have no MTB route layer; community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found"
  },
  br: {
    "name": "ICMBio geospatial data (gov.br/icmbio), Ministério do Turismo Trilhas do Brasil, Paraná state Pedala Paraná, Rio Grande do Sul state tourism (Rota Romântica) and IEDE/RS, state open data portals and OSM/HDX road datasets",
    "url": "https://www.gov.br/icmbio/pt-br/dados_geoespaciais",
    "licence": "government-work-attribution",
    "licenceUrl": "https://www.gov.br/",
    "reason": "no reusable official MTB route-line feed with a stated open licence was found for these Brazil states: ICMBio geospatial data publishes conservation-unit boundaries, caves and embargoed areas with no recreational cycling or MTB trail layer; the Ministério do Turismo Trilhas do Brasil programme publishes trail information sheets as PDF with no GPX, KML or GeoJSON; Paraná's Pedala Paraná programme publishes official GPX for rural road ciclorrotas (for example Ciclorrota Cataratas 26.3 km, Circuito Ivaí Adventure 210 km) without any stated open reuse licence, and these are road-based cycling routes, not MTB trails; Rio Grande do Sul's Rota Romântica is a 355 km rural road cycling circuit whose GPX sits inside a navigation manual with no stated open licence; the IEDE/RS Trilha_picada_linha layer is 1:50,000 base-mapping trails from the 1970s, not a cycling or MTB network; open data portals for Pará, Acre, Amapá, Roraima and Mato Grosso do Sul hold no cycling route layer found; CicloMapa is an NGO platform built on OpenStreetMap and community GPX on Wikiloc, Komoot and Trailforks is not official; HDX layers are OSM roads only; OSM map-only candidates for these states stay map-only unless the overlap filter matches a parent record at the same name and point",
    "sourceType": "ICMBio geospatial data has no recreational cycling or MTB trail layer; Ministério do Turismo Trilhas do Brasil publishes PDF trail sheets only; Pedala Paraná and Rota Romântica publish official GPX for rural road cycling routes without a stated open licence and not as MTB trails; IEDE/RS has only 1970s base-mapping trails; other state portals hold no cycling route layer found; CicloMapa is OSM-based and community GPX sites are not official; HDX layers are OSM roads; OSM map-only trails stay map-only unless a parent-record duplicate is found"
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}

CHECKS["at-niederosterreich"] = {
  sourceId: "at-niederosterreich" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-oberosterreich"] = {
  sourceId: "at-oberosterreich" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-burgenland"] = {
  sourceId: "at-burgenland" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-vorarlberg"] = {
  sourceId: "at-vorarlberg" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-salzburg"] = {
  sourceId: "at-salzburg" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-karnten"] = {
  sourceId: "at-karnten" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-steiermark"] = {
  sourceId: "at-steiermark" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
CHECKS["at-wien"] = {
  sourceId: "at-wien" + "-official-check",
  name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
  url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
  licence: "CC-BY-4.0",
  licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
  reason:
    "official MTB route-line feed found: GIP.at OGD package C (C_gip_reference_ogd.zip, CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes Mountainbike Strecke and Singletrail route lines; the MTB routes assigned to this region were imported as official trails and the OpenStreetMap map-only fill is withheld; province-specific feeds were also checked (Vorarlberg VoGIS mountainbike_strecken WFS CC BY 4.0, Burgenland MTB-Strecken GPX page and Kärnten Radweg OGD), and GIP.at is the current nationwide open route-line feed used for the import; OSM map-only candidates for the region stay withheld",
  sourceType:
    "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) layer BIKE_ROUTE publishes official Mountainbike Strecke and Singletrail route lines; imported as official trails; the region has no OpenStreetMap map fill",
};
const READY = REGIONS.filter((id) => existsSync(`data/biking/records/${id}.json`));

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}

function overlapFilter() {
  const NEWSET = new Set(REGIONS);
  const recDir = "data/biking/records";
  const geoDir = "data/biking/geometry";
  const keyFor = (t, lines) => {
    const l = lines[t.id];
    if (!Array.isArray(l) || l.length < 2) return null;
    const s = l[0];
    return `${nameKey(t.name)}|${s[1].toFixed(3)}|${s[0].toFixed(3)}`;
  };
  const oldKeys = new Set();
  for (const f of readdirSync(recDir).filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (NEWSET.has(id)) continue;
    const r = JSON.parse(readFileSync(path.join(recDir, f), "utf8"));
    const g = JSON.parse(readFileSync(path.join(geoDir, f), "utf8"));
    for (const t of r.trails ?? []) {
      const k = keyFor(t, g.lines ?? {});
      if (k) oldKeys.add(k);
    }
  }
  const newKeys = new Set();
  let dropped = 0;
  const byRegion = {};
  for (const id of [...REGIONS].sort()) {
    if (!existsSync(path.join(recDir, `${id}.json`))) continue;
    const rf = path.join(recDir, `${id}.json`);
    const gf = path.join(geoDir, `${id}.json`);
    const rec = JSON.parse(readFileSync(rf, "utf8"));
    const geo = JSON.parse(readFileSync(gf, "utf8"));
    geo.lines ??= {};
    const keep = [];
    let d = 0;
    for (const t of rec.trails) {
      const k = keyFor(t, geo.lines);
      if (k && (oldKeys.has(k) || newKeys.has(k))) {
        rec.rejected.push({
          name: t.name,
          reason: "duplicate of an existing region record at the same point",
        });
        delete geo.lines[t.id];
        d += 1;
      } else {
        if (k) newKeys.add(k);
        keep.push(t);
      }
    }
    if (d) {
      rec.trails = keep;
      for (const a of rec.areas) {
        a.trails = rec.trails.filter((t) => t.parentAreaId === a.id).length;
      }
      rec.areas = rec.areas.filter(
        (a) => a.accessKind === "official" || rec.trails.some((t) => t.parentAreaId === a.id),
      );
      const note = `Overlap filter: ${d} published trails duplicate an existing region record at the same name and point; they stay in the audit list and are not published twice.`;
      if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
      writeJson(rf, rec);
      writeJson(gf, geo);
      byRegion[id] = d;
      dropped += d;
    }
  }
  console.log(`overlap filter dropped ${dropped}${dropped ? ` (${JSON.stringify(byRegion)})` : ""}`);
}

function slugifyName(s) {
  return String(s ?? "")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
function geoDistKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dLat = t(b[1] - a[1]);
  const dLon = t(b[0] - a[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function geoLineKm(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += geoDistKm(line[i - 1], line[i]);
  return total;
}
function simplifyRdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const a = pts[0];
  const b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const p = pts[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyRdp(pts.slice(0, idx + 1), eps);
    const right = simplifyRdp(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [a, b];
}

const GIP_SOURCE_ID = "at-gip-bikeroutes";
const GIP_REGIONS = {
  "at-niederosterreich": "Niederösterreich",
  "at-oberosterreich": "Oberösterreich",
  "at-burgenland": "Burgenland",
  "at-vorarlberg": "Vorarlberg",
  "at-salzburg": "Salzburg",
  "at-karnten": "Kärnten",
  "at-steiermark": "Steiermark",
  "at-wien": "Wien",
};

function importAustriaGipOfficial() {
  const dataFile = "/tmp/at133/gip-routes.json";
  if (!existsSync(dataFile)) throw new Error("missing " + dataFile);
  const data = JSON.parse(readFileSync(dataFile, "utf8"));
  const sourceName = "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)";
  const sourceUrl = "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip";
  const licenceUrl = "https://creativecommons.org/licenses/by/4.0/";
  const sourceLine = "Source: " + sourceName + " — " + sourceUrl + " (retrieved " + DATE + ").";
  const licenceLine = "Licence: CC-BY-4.0 — " + licenceUrl + ". Datenquelle: gip.gv.at (GIP.at OGD).";
  sources[GIP_SOURCE_ID] = {
    name: sourceName,
    url: sourceUrl,
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl,
    attribution: "Datenquelle: gip.gv.at (GIP.at OGD)",
    retrieved: DATE,
    reusable: true,
    note:
      "GIP.at OGD package C (C_gip_reference_ogd.zip), layer BIKE_ROUTE, filtered to reference_type_long Mountainbike Strecke / Singletrail and MTB bikeroute_type values (Mountainbikestrecke, Single Trail, Bikeparkstrecke, Downhill Trail, Freerideline, Shared Trail, Uphill (Flow) Trail, Flowtrail), grouped by route name and assigned to the federal state by the first point inside GADM Austria admin-1. Retrieved " +
      DATE +
      ".",
  };
  for (const [regionId, regionName] of Object.entries(GIP_REGIONS)) {
    const recFile = "data/biking/records/" + regionId + ".json";
    const geoFile = "data/biking/geometry/" + regionId + ".json";
    if (!existsSync(recFile)) throw new Error(regionId + ": record missing; run the crawl first");
    const rec = JSON.parse(readFileSync(recFile, "utf8"));
    const geo = JSON.parse(readFileSync(geoFile, "utf8"));
    geo.lines ??= {};
    const areaId = regionId + "-gip-bikeroutes";
    const areaName = "GIP.at official MTB routes — " + regionName;
    const statusBasis =
      "GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) lists these Mountainbike Strecke and Singletrail routes for " +
      regionName +
      ".";
    const accessNote =
      "Official GIP.at mountain-bike route from the GIP.at OGD Bikeroutes layer. Follow signs, land rules and closures.";
    const area = {
      id: areaId,
      slug: "gip-at-official-mtb-routes-" + slugifyName(regionName),
      name: areaName,
      kind: "riding-area",
      activities: ["mountain-biking"],
      accessKind: "official",
      status: "open",
      statusBasis,
      accessNote,
      trails: 0,
      source: {
        name: sourceName,
        url: sourceUrl,
        tier: 3,
        licence: "CC-BY-4.0",
        retrieved: DATE,
      },
      sourceLine,
      licenceLine,
    };
    const trails = [];
    const rejected = [];
    const usedSlugs = new Map();
    const groups = data[regionId] ?? [];
    for (const g of groups) {
      const parts = g.parts;
      parts.forEach((p, i) => {
        const partName = parts.length > 1 ? g.name + " — Abschnitt " + (i + 1) : g.name;
        if (p.state === "gesperrt" || p.state === "geplant" || p.state === "unbekannt") {
          rejected.push({
            name: partName,
            reason: "GIP.at route state " + p.state + " is not published",
          });
          return;
        }
        let line = simplifyRdp(p.pts, 0.00005);
        if (line.length < 2) line = p.pts;
        const km = geoLineKm(line);
        if (km < 0.35) {
          rejected.push({ name: partName, reason: "track under 0.35 km length cut" });
          return;
        }
        if (km > 60) {
          rejected.push({
            name: partName,
            reason: "route longer than the 60 km trail length cap is not published",
          });
          return;
        }
        const base = slugifyName(partName) || "route";
        let slug = base;
        let n = 1;
        while (usedSlugs.has(slug)) {
          n += 1;
          slug = base + "-" + n;
        }
        usedSlugs.set(slug, 1);
        const id = regionId + "-gip-" + slug;
        geo.lines[id] = line;
        trails.push({
          id,
          slug,
          name: partName,
          kind: "trail",
          activities: ["mountain-biking"],
          parentArea: areaName,
          parentAreaId: areaId,
          routes: [],
          trailType: "mountain-bike",
          lengthKm: Number(km.toFixed(2)),
          ascentM: null,
          descentM: null,
          surface: null,
          direction: null,
          accessKind: "official",
          status: "open",
          statusBasis,
          accessNote,
          summary: partName + ", " + km.toFixed(1) + " km official GIP.at mountain-bike route in " + regionName + ".",
          accessSourceId: GIP_SOURCE_ID,
          sourceId: GIP_SOURCE_ID,
          sourceLine,
          licenceLine,
        });
      });
    }
    const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
    for (const t of mapOnly) {
      rec.rejected.push({
        name: t.name,
        reason: "OpenStreetMap map-only trail withheld because the region has an official source",
      });
      delete geo.lines[t.id];
    }
    rec.rejected = rec.rejected.concat(rejected);
    rec.trails = trails;
    area.trails = trails.length;
    rec.areas = [area];
    rec.generated = DATE;
    const note =
      "Official harvest: " +
      trails.length +
      " routes from " +
      sourceName +
      " (" +
      trails.length +
      " added, 0 mapped trails upgraded official, " +
      rejected.length +
      " route parts rejected by the 0.35 km cut or a closed, planned or unknown route state); " +
      mapOnly.length +
      " OpenStreetMap map-only trails withheld so the region has no map fill.";
    if (!rec.method.includes(note)) rec.method = rec.method + " " + note;
    geo.generated = DATE;
    geo.note =
      "One line per trail id. Coordinates are [lon, lat] at 5 decimals. Official GIP.at Bikeroutes (Mountainbike Strecke and Singletrail) come from GIP.at OGD package C (open.gip.gv.at), grouped by route name and simplified to a 5-decimal line.";
    writeJson(recFile, rec);
    writeJson(geoFile, geo);
    console.log(
      regionId +
        ": official import done — " +
        trails.length +
        " official trails, map-only withheld " +
        mapOnly.length +
        ", withheld total " +
        rec.rejected.length,
    );
  }
}

const OFFICIAL_LEDGER = {};
for (const [regionId, regionName] of Object.entries(GIP_REGIONS)) {
  OFFICIAL_LEDGER[regionId] = {
    sourceId: GIP_SOURCE_ID,
    sourceType:
      "official GIP.at OGD Bikeroutes (CC BY 4.0, Datenquelle: gip.gv.at) Mountainbike Strecke and Singletrail route lines for " +
      regionName +
      "; no OpenStreetMap map fill",
    scope: (n) =>
      "Official GIP.at OGD Bikeroutes cover " +
      regionName +
      " with " +
      n +
      " published official MTB route(s); all OpenStreetMap map-only fill was withheld because the region has an official source.",
  };
}

function main() {
  for (const regionId of READY) {
    if (!regionMeta.has(regionId)) throw new Error(`queue has no region ${regionId}`);
    if (!existsSync(`data/biking/records/${regionId}.json`)) {
      throw new Error(`record not ready for ${regionId}; run the crawl first`);
    }
    if (!ledger.done.some((e) => e.id === regionId)) {
      const meta = regionMeta.get(regionId);
      ledger.failed = ledger.failed.filter((e) => e.id !== regionId);
      ledger.done.push({
        id: regionId,
        region: meta.region,
        country: meta.country,
        batch: DATE,
        finished: DATE,
      });
    }
  }

  for (const id of READY) {
    const c = CHECKS[id];
    sources[c.sourceId] = {
      name: c.name,
      url: c.url,
      tier: 3,
      licence: c.licence,
      licenceUrl: c.licenceUrl,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  importAustriaGipOfficial();
  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const off = OFFICIAL_LEDGER[regionId];
    const check = off
      ? { sourceType: off.sourceType, scope: off.scope(officialCount) }
      : {
          sourceType: c.sourceType,
          scope:
            rec.trails.length === 0
              ? `${c.reason}. No map-data trails were found.`
              : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
        };
    const accessKind = off ? "official" : "map-only";
    const accessSource = off ? off.sourceId : null;
    access.regions[regionId] = {
      access: accessKind,
      source: accessSource,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = accessKind;
    entry.accessScope = check.scope;
    entry.source = accessSource;
    entry.sourceType = check.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = check.scope;
    console.log(
      `${regionId}: trails ${rec.trails.length}, official ${officialCount}, mapOnly ${mapOnly}, withheld ${rec.rejected.length}, areas ${rec.areas.length}`,
    );
  }

  const doneIds = new Set(ledger.done.map((e) => e.id));
  ledger.queued = ledger.queued.filter((e) => !doneIds.has(e.id));
  ledger.failed = ledger.failed.filter((e) => !doneIds.has(e.id));
  ledger.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const sum = (key) => ledger.done.reduce((t, e) => t + (e[key] ?? 0), 0);
  ledger.counts = {
    regions: queue.regions.length,
    done: ledger.done.length,
    failed: ledger.failed.length,
    queued: ledger.queued.length,
    trails: sum("trails"),
    official: sum("official"),
    mapOnly: sum("mapOnly"),
    withheld: sum("withheld"),
    areas: sum("areas"),
    empty: ledger.done.filter((e) => (e.trails ?? 0) === 0).length,
  };
  ledger.updated = DATE;
  writeJson("data/biking/sources.json", sources);
  writeJson("data/biking/crawl/access.json", access);
  writeJson("data/biking/crawl/ledger.json", ledger);
  console.log("LEDGER COUNTS", JSON.stringify(ledger.counts));
}
main();
