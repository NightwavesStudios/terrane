#!/usr/bin/env node
/**
 * Official-first checks for the seventy-first queue batch: 30 Latvia
 * municipalities. The Latvia check is unchanged from batch 69 for 29 of
 * them. For Smiltenes the check found the official CC0 GPX route dataset
 * Smiltenes velotakas on data.gov.lv, published by AS Latvijas valsts meži:
 * three named Smiltene cycling trails (Dzeltenā, Zilā and Sarkanā taka).
 * That dataset is imported as official trails, and the OpenStreetMap
 * map-only fill for Smiltenes is withheld so the region has no map fill.
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-20";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const REGIONS = [
  "lv-rojas",
  "lv-talsi",
  "lv-mersraga",
  "lv-engures",
  "lv-jurmala",
  "lv-riga",
  "lv-carnikavas",
  "lv-saulkrastu",
  "lv-limbazi",
  "lv-smiltenes",
  "lv-balvu",
  "lv-strencu",
  "lv-beverinas",
  "lv-burtnieku",
  "lv-kocenu",
  "lv-rezeknes",
  "lv-vecpiebalgas",
  "lv-raunas",
  "lv-priekulu",
  "lv-pargaujas",
  "lv-krimuldas",
  "lv-gulbene",
  "lv-rugaju",
  "lv-jaunpiebalgas",
  "lv-aglonas",
  "lv-riebinu",
  "lv-vilanu",
  "lv-babites",
  "lv-garkalnes",
  "lv-kekavas",
];

const CHECKS_BY_PREFIX = {
  lv: {
    name: "Latvia Nature Conservation Agency, LVM and Latvia.travel route pages, data.gov.lv open data and OSM/HDX road datasets",
    url: "https://data.humdata.org/dataset/hotosm_lva_roads",
    licence: "open-database-licence",
    licenceUrl: "https://data.humdata.org/dataset/hotosm_lva_roads",
    reason:
      "no reusable MTB route-line feed: the Nature Conservation Agency, LVM and Latvia.travel list cycle and nature routes without route-line files for these municipalities; data.gov.lv holds CC0 open data for LVM nature trails (walking trails) and Smiltene municipal cycle routes outside these municipalities with no MTB route-line feed for these regions; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
    sourceType:
      "Latvia's Nature Conservation Agency, the state forest company LVM and Latvia.travel list cycle and nature routes without route-line files for these municipalities; data.gov.lv publishes CC0 open data for LVM nature trails (walking trails) and Smiltene municipal cycle routes that lie outside these municipalities, with no MTB route-line feed for these regions; OSM/HDX road layers hold general roads with no trail or cycling route layer; private and community trail sites such as Trailforks, Wikiloc and Bikemap are not official",
  },
};

const CHECKS = {};
for (const id of REGIONS) {
  const c = CHECKS_BY_PREFIX[id.slice(0, 2)];
  if (!c) throw new Error(`no country check for ${id}`);
  CHECKS[id] = { ...c, sourceId: `${id}-official-check` };
}

CHECKS["lv-smiltenes"] = {
  name: "Latvia AS Latvijas valsts meži Smiltenes velotakas GPX dataset on data.gov.lv and OSM/HDX road datasets",
  url: "https://data.gov.lv/dati/eng/dataset/smiltenes-velotakas",
  licence: "CC0-1.0",
  licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  reason:
    "official GPX route feed found: AS Latvijas valsts meži publishes the Smiltenes velotakas GPX files for three Smiltene cycling trails on data.gov.lv under CC0 1.0; OSM/HDX road layers hold general roads only; private and community trail sites with GPX are not official",
  sourceType:
    "official AS Latvijas valsts meži GPX route dataset Smiltenes velotakas on data.gov.lv (CC0 1.0) with three named Smiltene cycling routes; no OpenStreetMap map fill",
  sourceId: "lv-smiltenes-official-check",
};
const OFFICIAL_SOURCE_ID = "lv-smiltenes-velotakas";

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


function parseGpxTrack(file) {
  const text = readFileSync(file, "utf8");
  const nameMatch = text.match(/<name>([^<]+)<\/name>/);
  const name = nameMatch ? nameMatch[1].trim() : "";
  const points = [];
  for (const m of text.matchAll(/<trkpt[^>]*lat="([-\d.]+)"[^>]*lon="([-\d.]+)"/g)) {
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    const p = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
    const last = points[points.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) points.push(p);
  }
  return { name, points };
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
function slugifyAscii(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
function importSmilteneOfficial() {
  const regionId = "lv-smiltenes";
  const meta = regionMeta.get(regionId);
  const recFile = `data/biking/records/${regionId}.json`;
  const geoFile = `data/biking/geometry/${regionId}.json`;
  if (!existsSync(recFile)) throw new Error(`${regionId}: worksheet missing; run the crawl first`);
  const rec = JSON.parse(readFileSync(recFile, "utf8"));
  const geo = JSON.parse(readFileSync(geoFile, "utf8"));
  geo.lines ??= {};
  const sourceName = "AS Latvijas valsts meži — Smiltenes velotakas (data.gov.lv)";
  const sourceUrl = "https://data.gov.lv/dati/eng/dataset/smiltenes-velotakas";
  const licenceUrl = "https://creativecommons.org/publicdomain/zero/1.0/";
  const sourceLine = `Source: ${sourceName} — ${sourceUrl} (retrieved ${DATE}).`;
  const licenceLine = `Licence: CC0-1.0 — ${licenceUrl}. AS Latvijas valsts meži.`;
  sources[OFFICIAL_SOURCE_ID] = {
    name: sourceName,
    url: sourceUrl,
    tier: 3,
    licence: "CC0-1.0",
    licenceUrl,
    attribution: "AS Latvijas valsts meži",
    retrieved: DATE,
    reusable: true,
    note: `Latvian open data portal dataset smiltenes-velotakas (holder AS Latvijas valsts meži), CC0 1.0: three GPX route files for the Smiltene cycling trails, Dzeltenā taka, Zilā taka and Sarkanā taka. Retrieved ${DATE}.`,
  };
  const statusBasis =
    "AS Latvijas valsts meži publishes the Smiltenes velotakas GPX files on the Latvian open data portal data.gov.lv under CC0 1.0: route files for the Dzeltenā taka, Zilā taka and Sarkanā taka cycling trails near Smiltene.";
  const accessNote =
    "Official Smiltene cycling trail from the LVM Smiltenes velotakas GPX file on data.gov.lv (CC0 1.0). Follow signs and land rules.";
  const areaId = `${regionId}-velotakas`;
  const areaName = "Smiltenes official Smiltenes velotakas routes";
  const area = {
    id: areaId,
    slug: "smiltenes-official-smiltenes-velotakas-routes",
    name: areaName,
    kind: "riding-area",
    activities: ["mountain-biking"],
    accessKind: "official",
    status: "open",
    statusBasis,
    accessNote:
      "Official Smiltene cycling trails from the LVM Smiltenes velotakas GPX files on data.gov.lv (CC0 1.0). Follow signs and land rules.",
    trails: 0,
    source: { name: sourceName, url: sourceUrl, tier: 3, licence: "CC0-1.0", retrieved: DATE },
    sourceLine,
    licenceLine,
  };
  const feeds = [
    ["/tmp/smiltene/smiltene_velo_dzeltena-yellow.gpx", "lv-smiltenes-dzeltena-taka"],
    ["/tmp/smiltene/smiltene_velo_zila-blue.gpx", "lv-smiltenes-zila-taka"],
    ["/tmp/smiltene/smiltene_velo_sarkana-red.gpx", "lv-smiltenes-sarkana-taka"],
  ];
  const officialTrails = [];
  for (const [file, id] of feeds) {
    if (!existsSync(file)) throw new Error(`Smiltene GPX missing: ${file}`);
    const { name, points } = parseGpxTrack(file);
    if (!name) throw new Error(`Smiltene GPX has no track name: ${file}`);
    let line = simplifyRdp(points, 0.00005);
    if (line.length < 2) line = points;
    const km = geoLineKm(line);
    if (km < 0.35 || km > 60) throw new Error(`Smiltene GPX ${name} length out of range: ${km}`);
    geo.lines[id] = line;
    officialTrails.push({
      id,
      slug: slugifyAscii(name),
      name,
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
      summary: `${name}, ${km.toFixed(1)} km official Smiltenes mountain-bike route.`,
      accessSourceId: OFFICIAL_SOURCE_ID,
      sourceId: OFFICIAL_SOURCE_ID,
      sourceLine,
      licenceLine,
    });
    console.log(`${regionId}: official route ${name} from ${file} — ${km.toFixed(2)} km, ${line.length} points`);
  }
  const mapOnly = rec.trails.filter((t) => t.accessKind !== "official");
  for (const t of mapOnly) {
    rec.rejected.push({
      name: t.name,
      reason: "OpenStreetMap map-only trail withheld because the region has an official source",
    });
    delete geo.lines[t.id];
  }
  rec.trails = officialTrails;
  area.trails = officialTrails.length;
  rec.areas = [area];
  rec.generated = DATE;
  const note = `Official harvest: ${officialTrails.length} routes from ${sourceName} (${officialTrails.length} added, 0 mapped trails upgraded official, 0 rejected); ${mapOnly.length} OpenStreetMap map-only trails withheld so the region has no map fill.`;
  if (!rec.method.includes(note)) rec.method = `${rec.method} ${note}`;
  geo.generated = DATE;
  geo.note =
    "One line per trail id. Coordinates are [lon, lat] at 5 decimals. Official Smiltene routes come from the AS Latvijas valsts meži Smiltenes velotakas GPX files on data.gov.lv (CC0 1.0), simplified to a 5-decimal line.";
  writeJson(recFile, rec);
  writeJson(geoFile, geo);
  console.log(`${regionId}: official import done — ${officialTrails.length} official trails, map-only withheld ${mapOnly.length}, withheld total ${rec.rejected.length}`);
}
const OFFICIAL_LEDGER = {
  "lv-smiltenes": {
    sourceId: OFFICIAL_SOURCE_ID,
    sourceType:
      "official AS Latvijas valsts meži GPX route dataset Smiltenes velotakas on data.gov.lv (CC0 1.0); no OpenStreetMap map fill",
    scope: (n) =>
      `Official Smiltenes velotakas GPX dataset on data.gov.lv covers this municipality with ${n} published Smiltene cycling route(s); all OpenStreetMap map-only fill was withheld because the region has an official source.`,
  },
};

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

  importSmilteneOfficial();
  overlapFilter();

  for (const regionId of REGIONS) {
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
