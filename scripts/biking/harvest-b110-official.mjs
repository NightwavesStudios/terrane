#!/usr/bin/env node
/**
 * Official-first checks for the hundred-and-tenth queue batch: the last 2 Nigeria regions, all 10 Aland regions and the first 18 Ukraine regions, in queue order.
 *
 * Thailand: the earlier official check found no official MTB route-line feed:
 * Department of National Parks (dnp.go.th) park pages list attractions without
 * trail lines; the open bike-lane dataset covers Bangkok street lanes only;
 * Tourism Authority of Thailand pages (tourismthailand.org) returned 403 and
 * TAT News (tatnews.org) publishes travel articles in text; the Ministry of
 * Tourism and Sports (mots.go.th) publishes policy and news pages with no
 * route geometry or GPX; the national open data portal data.go.th returned
 * 403; OSM/HDX road layers hold general roads only.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-21";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ng-kano",
  "ng-federal-capital-territory",
  "ax-lumparland",
  "ax-eckero",
  "ax-vardo",
  "ax-kumlinge",
  "ax-jomala",
  "ax-mariehamn",
  "ax-kokar",
  "ax-foglo",
  "ax-sottunga",
  "ax-lemland",
  "ax-brando",
  "ua-chernihiv",
  "ua-volyn",
  "ua-rivne",
  "ua-zhytomyr",
  "ua-kiev",
  "ua-transcarpathia",
  "ua-chernivtsi",
  "ua-ivano-frankivs-k",
  "ua-odessa",
  "ua-vinnytsya",
  "ua-l-viv",
  "ua-sumy",
  "ua-kharkiv",
  "ua-luhans-k",
  "ua-donets-k",
  "ua-kherson",
  "ua-zaporizhzhya",
];

const CHECKS_BY_PREFIX = {
  ug: {
    name: "Uganda Wildlife Authority (ugandawildlife.org), National Forestry Authority GIS pages, Uganda Tourism Board (visituganda.com) and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_uga_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_uga_roads",
    reason:
      "no reusable MTB route-line feed: the earlier official check found no accessible named route-line feed — the National Forestry Authority offers only a forest-reserve shapefile, and the national geoportal holds park boundaries without trails; the Uganda Wildlife Authority (ugandawildlife.org), NFA (nfa.go.ug) and Uganda Tourism Board (visituganda.com) loaded with no GPX, KML, GeoJSON, mountain-bike or cycling links on their pages; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "The National Forestry Authority publishes only a forest-reserve shapefile and the national geoportal holds park boundaries without trails; the Uganda Wildlife Authority (ugandawildlife.org), NFA (nfa.go.ug) and Uganda Tourism Board (visituganda.com) publish visitor and conservation pages with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Komoot are not official",
  },
  cd: {
    name: "Ministère du Tourisme (tourisme.gouv.cd), Office National du Tourisme (officetourisme.cd) and ICCN (iccn.cd)",
    url: "https://tourisme.gouv.cd/accueil",
    licence: "government-work-attribution",
    licenceUrl: "https://tourisme.gouv.cd/accueil",
    reason:
      "no reusable official MTB route-line feed was found: the Ministry of Tourism (tourisme.gouv.cd) and the Office National du Tourisme (officetourisme.cd) publish park and destination pages in text, and ICCN (iccn.cd), which manages the national parks, publishes protected-area pages with no GPX, KML or GeoJSON route lines; OSM/HDX road layers hold general roads only; community and private sites such as Komoot, Wikiloc and tour-operator pages are not official",
    sourceType:
      "The Ministry of Tourism (tourisme.gouv.cd), the Office National du Tourisme (officetourisme.cd) and ICCN (iccn.cd) publish destination and protected-area pages in text with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; community and private sites such as Komoot, Wikiloc and tour-operator pages are not official",
  },
  dk: {
    name: "GeoDanmark / SDFI — GeoFA Facilitet_linje (Mountainbikerute) and Naturstyrelsen Friluftsguiden",
    url: "https://geofa.geodanmark.dk/ows/fkg/fkg",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason:
      "Denmark already has an official MTB route-line feed — GeoFA Facilitet_linje rute_ty_k=4 (Mountainbikerute), harvested into the parent Denmark country record (216 official trails among 1,546 trails); those official and map-only trails are already published in the parent record and are not republished for these five admin-1 regions; Naturstyrelsen Friluftsguiden also lists cycling and official state MTB tracks with per-track GPX downloads, but the nationwide MTB register is GeoFA and it is held in the parent record; OSM/HDX road layers hold general roads only; private and community trail sites are not official",
    sourceType:
      "The GeoFA Facilitet_linje Mountainbikerute register (CC-BY-4.0) was already harvested into the parent Denmark country record; the five admin-1 regions are part of that country record and its official and map-only trails are not republished; Naturstyrelsen Friluftsguiden publishes per-track GPX downloads for official state MTB tracks; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites are not official",
  },
  mg: {
    name: "Office National du Tourisme de Madagascar (madagascar-tourisme.com), Madagascar National Parks (parcs-madagascar.com) and OSM/HDX road datasets",
    url: "https://madagascar-tourisme.com/fr/vos-envies/trekking-rando",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_mdg_roads",
    reason:
      "no reusable MTB route-line feed from an official source: the national tourism office (madagascar-tourisme.com) publishes trekking and activity pages in text with no route geometry or GPX downloads; Madagascar National Parks (parcs-madagascar.com), an association under the Ministry of the Environment, publishes park visitor pages with activities and facilities but no route files; OSM/HDX road layers hold general roads only; the GPX circuits on vtt.mg, UtagawaVTT, Bikemap and the Mbike tour operator are private or community sites and are not official",
    sourceType:
      "The Office National du Tourisme de Madagascar (madagascar-tourisme.com) publishes trekking and activity pages in text with no route geometry or GPX downloads; Madagascar National Parks (parcs-madagascar.com) publishes park visitor pages listing activities and facilities with no route files; OSM/HDX road layers hold general roads with no trail or cycling route layer; the GPX circuits on vtt.mg, UtagawaVTT, Bikemap and the Mbike tour operator are private or community sites and are not official",
  },
  ph: {
    name: "Department of Tourism (tourism.gov.ph), DENR, NAMRIA Geoportal Philippines and OpenRoads Geostore",
    url: "https://geoportal.gov.ph/",
    licence: "government-work-attribution",
    licenceUrl: "https://geoportal.gov.ph/",
    reason:
      "no reusable official MTB route-line feed was found: Geoportal Philippines (NAMRIA) carries base maps, land cover and roads, with unrestricted layers downloaded by email request, and holds no cycling or mountain-bike route lines; OpenRoads Geostore (openroads.gov.ph) stores road-project KML only; the Department of Tourism and DENR publish destination pages in text with no GPX, KML or GeoJSON route files; community GPX on waypoints.ph and club event GPX on audax.ph are not official; OSM/HDX road layers hold general roads only",
    sourceType:
      "Geoportal Philippines (NAMRIA) holds base maps, land cover and roads with no cycling or mountain-bike route lines; OpenRoads Geostore (openroads.gov.ph) holds road-project KML only; the Department of Tourism and DENR publish destination pages in text with no route files; community GPX on waypoints.ph and club event GPX on audax.ph are not official; OSM/HDX road layers hold general roads with no trail or cycling route layer",
  },
  sm: {
    name: "Visit San Marino (visitsanmarino.com) official tourism itineraries and the Cadastre and Cartography Office",
    url: "https://www.visitsanmarino.com/pub1/VisitSM/luogo/ITINERARI-NATURALISTICI/Il-cammino-del-Titano.html",
    licence: "government-work-attribution",
    licenceUrl: "https://www.visitsanmarino.com/",
    reason:
      "no reusable official MTB route-line feed was found: Visit San Marino, the official tourism site, publishes walking and naturalistic itinerary pages in text with no GPX, KML or GeoJSON downloads; the GPX for the Cammino di San Marino stages is hosted on a third-party site (thelovelyplaces.com), and the 14 numbered MTB routes with GPX on sanmarinocycling.com come from San Marino Cycling Experience, a private cycling association and tour operator, not from a government body; the Cadastre and Cartography Office publishes boundaries and cadastral mapping only; Trailforks is private; OSM/HDX road layers hold general roads only",
    sourceType:
      "Visit San Marino (official tourism site) publishes itinerary pages in text with no route files; GPX for one walking route is hosted on a third-party site; the MTB routes with GPX on sanmarinocycling.com come from a private cycling association and operator, not a government body; the Cadastre and Cartography Office publishes boundaries and cadastral mapping only; Trailforks is private; OSM/HDX road layers hold general roads with no trail or cycling route layer",
  },
  tz: {
    name: "TANAPA (tanzaniaparks.go.tz), Tanzania Tourist Board (tanzaniatourism.go.tz) and Ngorongoro Conservation Area Authority",
    url: "https://tanzaniaparks.go.tz/pages/tourism-products",
    licence: "government-work-attribution",
    licenceUrl: "https://tanzaniaparks.go.tz/",
    reason:
      "no reusable official MTB route-line feed was found: TANAPA publishes a cycling guidelines PDF and text descriptions of the Kilimanjaro Shira Plateau and Kilema cycling routes, and its tourist guide maps are PDF park and access maps, with no GPX, KML or GeoJSON route lines; the Tanzania Tourist Board and Ngorongoro Conservation Area Authority publish destination and park pages in text; OSM/HDX road layers hold general roads only; private and community sites such as Trailforks are not official",
    sourceType:
      "TANAPA publishes a cycling guidelines PDF and text route descriptions, and its tourist guide maps are PDF park maps with no route-line files; the Tanzania Tourist Board and Ngorongoro Conservation Area Authority publish destination and park pages in text; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community sites such as Trailforks are not official",
  },
  ng: {
    name: "Nigerian Tourism Development Authority (ntda.gov.ng), Office of the Surveyor-General of the Federation (osgof.gov.ng) and the Federal Ministry of Tourism",
    url: "https://ntda.gov.ng/about.us.php",
    licence: "government-work-attribution",
    licenceUrl: "https://ntda.gov.ng/",
    reason:
      "no reusable official MTB route-line feed was found: the Nigerian Tourism Development Authority (ntda.gov.ng) and the Federal Ministry of Tourism publish regulatory, destination and news pages in text with no route files; the Office of the Surveyor-General of the Federation (osgof.gov.ng) provides maps and coordinates on request and publishes no trail or cycling layer; the Ride Abuja GPX on rideabuja.com comes from 76 Cycling Club, a private club event, not from a government body; Bikemap, Trailforks and other community GPX sites are not official; HDX and AmeriGEOSS road layers are OpenStreetMap or main-road data only",
    sourceType:
      "NTDA and the Federal Ministry of Tourism publish text and destination pages with no route files; the Office of the Surveyor-General of the Federation provides maps on request and publishes no trail or cycling layer; the Ride Abuja GPX comes from a private cycling club event (76 Cycling Club); Bikemap and Trailforks are community or private; HDX and AmeriGEOSS layers hold OSM or main roads with no trail or cycling route layer",
  },
  ax: {
    name: "Government of Aland open geodata (kartor.ax), Visit Aland and the Aland cycling strategy",
    url: "https://www.kartor.ax/pages/laddaner",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/deed.sv",
    reason:
      "no reusable official MTB route-line feed was found: the Government of Aland open geodata on kartor.ax is licensed CC BY 4.0 and includes the Cykelleder feature service (cykelleder_gdb: layer cykelleder_nyare with 90 road-link polylines and a layer named test with 11 named routes such as Mariehamn - Joamala kyrka - Onningby and Hammarland - Skarpnato) and the Vandringsstigar hiking-trail feature services, but the Cykelleder lines are segments of public roads used by signposted on-road bicycle touring routes (the Aland cycling strategy states the 300 km of cykelleder follow low-traffic roads and are not separated from car traffic), not off-road mountain-bike trails, and the Vandringsstigar layers are walking trails where cycling is not designated; Visit Aland publishes maps as PDF/issuu and a hiking/nature trail web map; Trailforks and Bikemap are private or community; OSM/HDX roads hold general roads only; mapped MTB trails stay map-only",
    sourceType:
      "kartor.ax open geodata (CC BY 4.0) has the Cykelleder feature service of public-road links for signposted on-road cycle touring routes and Vandringsstigar hiking trails, neither an MTB trail layer; Visit Aland publishes PDF/issuu maps and a hiking web map; the Aland cycling strategy is a PDF plan; Trailforks and Bikemap are private or community; OSM/HDX road layers hold general roads only",
  },
  ua: {
    name: "State Agency for Tourism Development of Ukraine (map.tourism.gov.ua), data.gov.ua, Zakarpattia tourism register and national parks",
    url: "https://map.tourism.gov.ua/routes",
    licence: "government-work-attribution",
    licenceUrl: "https://tourism.gov.ua/",
    reason:
      "no reusable official MTB route-line feed was found: the national tourism routes portal map.tourism.gov.ua publishes route pages in text with no GPX, KML or GeoJSON downloads; the data.gov.ua open portal and the Kyiv city open data portal publish the Kyiv bicycle network as GeoJSON with a free-use licence, but it is a city street layer of bike lanes, shared lanes and paths, not mountain-bike trails; the Zakarpattia regional tourism register is a PDF and page list without route geometry; the Kremenetski Hory national park cycling routes are text pages; the from-park-to-park project GPX files sit in a Google Drive folder for a community grant project and karpaty.rocks is a private GPS archive (OSM-derived); OSM/HDX roads hold general roads only",
    sourceType:
      "map.tourism.gov.ua publishes route pages in text with no route files; data.gov.ua and data.kyivcity.gov.ua hold a Kyiv city bicycle-lane GeoJSON (street lanes, shared lanes and paths) with free-use terms, not MTB trails; the Zakarpattia tourism register is a PDF list; national park cycling pages are text; the from-park-to-park GPX is a community grant project on Google Drive and karpaty.rocks is a private OSM-derived archive; OSM/HDX road layers hold general roads only",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}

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

function main() {
  for (const regionId of REGIONS) {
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

  for (const c of Object.values(CHECKS)) {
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

  overlapFilter();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const check = {
      sourceType: c.sourceType,
      scope:
        rec.trails.length === 0
          ? `${c.reason}. No map-data trails were found.`
          : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`,
    };
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: check.sourceType,
      scope: check.scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = check.scope;
    entry.source = null;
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
