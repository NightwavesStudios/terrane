#!/usr/bin/env node
/**
 * Official-first checks and harvest for batch 278: the next 30 regions of the
 * admin-2 world queue (Wood Buffalo-Cold Lake through Kaikoura District). All boxes were checked against
 * the Geofabrik country polygons.
 *
 * The crawl is map-only unless a source is found. Official-first check: Canada, New Zealand.
 * The parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails and any official routes from the same
 * extracts, so the overlap filter withholds duplicates at the same name and first point.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2027-01-01";
const QUEUE_FILE = "data/biking/crawl/queue-admin2-world.json";
const queue = JSON.parse(readFileSync(QUEUE_FILE, "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "ca-division-wood-buffalo-cold-lake",
  "ca-division-vancouver-island-and-coast",
  "ca-division-lower-mainland-southwest-l",
  "ca-division-thompson-okanagan",
  "ca-division-kootenay",
  "ca-division-cariboo",
  "ca-division-north-coast-cote-nord",
  "ca-division-nechako",
  "ca-division-northeast-nord-est-2",
  "nz-territorial-authority-far-north-district",
  "nz-territorial-authority-whangarei-district",
  "nz-territorial-authority-kaipara-district",
  "nz-territorial-authority-thames-coromandel-district",
  "nz-territorial-authority-hauraki-district",
  "nz-territorial-authority-waikato-district",
  "nz-territorial-authority-matamata-piako-district",
  "nz-territorial-authority-hamilton-city",
  "nz-territorial-authority-waipa-district",
  "nz-territorial-authority-otorohanga-district",
  "nz-territorial-authority-south-waikato-district",
  "nz-territorial-authority-waitomo-district",
  "nz-territorial-authority-taupo-district",
  "nz-territorial-authority-western-bay-of-plenty-district",
  "nz-territorial-authority-tauranga-city",
  "nz-territorial-authority-rotorua-district",
  "nz-territorial-authority-whakatane-district",
  "nz-territorial-authority-masterton-district",
  "nz-territorial-authority-carterton-district",
  "nz-territorial-authority-south-wairarapa-district",
  "nz-territorial-authority-kaikoura-district",
];

const COUNTRY_CHECKS = {
  Austria: {
    name: "GIP.at OGD — Bikeroutes (Mountainbike Strecken und Singletrails)",
    url: "https://open.gip.gv.at/ogd/C_gip_reference_ogd.zip",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Switzerland: {
    name: "Bundesamt fuer Strassen ASTRA / SchweizMobil Mountainbikeland (opendata.swiss BY, official stages already held by the parent switzerland record), swisstopo, cantonal geoportals and tourism portals, plus OSM/HDX road datasets",
    url: "https://data.geo.admin.ch/ch.astra.mountainbikeland/mountainbikeland/mountainbikeland_2056.gpkg",
    licence: "opendata.swiss-BY",
    licenceUrl: "https://opendata.swiss/en/terms-of-use/#terms_by",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Belgium: {
    name: "Belgium open data (data.gov.be) and regional geoportals, plus OpenStreetMap",
    url: "https://data.gov.be/",
    licence: "government-work-attribution",
    licenceUrl: "https://data.gov.be/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Slovakia: {
    name: "Slovakia open data (data.gov.sk, GKÚ ZBGIS, ŠOP SR) plus OpenStreetMap",
    url: "https://data.gov.sk/",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Hungary: {
    name: "Hungary open data (kozadat.hu, Lechner Knowledge Center, state forestry and tourism portals) plus OpenStreetMap",
    url: "https://kozadat.hu/",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Ireland: {
    name: "Sport Ireland Get Ireland Active National Trails Register (GetIrelandActive_TrailRoutes), Coillte Recreation Information, data.gov.ie, local authority open data portals and OpenStreetMap",
    url: "https://data.gov.ie/dataset/getirelandactive_trailroutes",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  "United Kingdom": {
    name: "Forestry England Recreation Routes (data.gov.uk), Forestry and Land Scotland National Forest Estate Recreation Routes (data.gov.uk), Natural Resources Wales per-forest pages, British Cycling and local authority open data pages",
    url: "https://www.data.gov.uk/dataset/forestry-england-recreation-routes",
    licence: "OGL-UK-3.0",
    licenceUrl: "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Canada: {
    name: "Open Government Canada and provincial open data trail layers (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails), Statistics Canada boundaries, plus OpenStreetMap",
    url: "https://open.canada.ca/data/en/dataset/ef70dc3b-1069-4037-9bce-61f47e628a1d",
    licence: "Open Government Licence - Canada",
    licenceUrl: "https://open.canada.ca/en/open-government-licence-canada",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  "New Zealand": {
    name: "Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset (CC BY), Department of Conservation (DOC) Tracks Open Data (MTB-graded tracks), Stats NZ territorial authority boundaries, plus OpenStreetMap",
    url: "https://data-walkingaccess.opendata.arcgis.com/",
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
  Argentina: {
    name: "Administracion de Parques Nacionales, Argentine provincial open data portals (datos.gob.ar, IDECOR), plus OpenStreetMap",
    url: "https://datos.gob.ar/",
    licence: "government-work-attribution",
    licenceUrl: "https://datos.gob.ar/",
    reason: "official Canadian trail-line datasets (Ontario Trail Network, Alberta Designated and Provincial Trails, Manitoba Parks Trails, NCC Recreational Paths and Trails, Parks Canada Trails) are already held in the parent admin1/country records where present and are not republished at district level; no single national mountain-bike-only bulk feed was found; New Zealand official trail data (Herenga a Nuku Mountain Biking tracks layer and National Tracks Dataset, DOC Tracks MTB-graded tracks) is already held in the parent new-zealand record and is not republished at district level; private trail sites with GPX are not official; the parent records (Alberta (1086 trails, map-only); British Columbia (3129 trails, map-only); Northland Region (? trails, map-only); Waikato Region (? trails, map-only); Bay of Plenty Region (? trails, map-only); Wellington Region (? trails, map-only); Canterbury Region (? trails, map-only)) already hold the mapped trails from the same OSM extracts and are not republished; OSM map-only candidates stay map-only unless the overlap filter matches an existing record (including the parent admin1 records) at the same name and point, so heavy overlap with the parent records is withheld as duplicates; no duplicate slugs; the extract guard and all filters are unchanged",
    sourceType: "the parent admin1 records already hold the mapped trails and any official routes and are not republished at district level; OSM map-only trails stay map-only unless an existing-record duplicate is found",
  },
};
const CHECKS = {};
for (const id of REGIONS) {
  if (!regionMeta.has(id)) throw new Error(`queue has no region ${id}`);
  const country = regionMeta.get(id).country;
  const base = COUNTRY_CHECKS[country];
  if (!base) throw new Error(`no official check defined for country ${country}`);
  CHECKS[id] = { ...base, sourceId: `${id}-official-check` };
}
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

async function main() {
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

  overlapFilter();

  for (const regionId of READY) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    const c = CHECKS[regionId];
    const scope =
      rec.trails.length === 0
        ? `${c.reason}. No map-data trails were found.`
        : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`;
    access.regions[regionId] = {
      access: "map-only",
      source: null,
      sourceType: c.sourceType,
      scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = "map-only";
    entry.accessScope = scope;
    entry.source = null;
    entry.sourceType = c.sourceType;
    entry.trails = rec.trails.length;
    entry.official = officialCount;
    entry.mapOnly = mapOnly;
    entry.withheld = rec.rejected.length;
    entry.areas = rec.areas.length;
    entry.note = scope;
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
    regions: ledger.done.length + ledger.failed.length + ledger.queued.length,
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
await main();
