#!/usr/bin/env node
/**
 * Official-first checks for the thirty-sixth queue batch: Grand Kru (the last
 * Liberia county), all 18 Hong Kong districts, and 6 Cambodia provinces.
 *
 * Liberia Grand Kru: no reusable MTB route-line feed, same official checks as
 * the 14 Liberia counties in batch 35 (LNTA prose only; LISGIS open licence but
 * boundaries and statistics only; Liberia Forest Atlas forest/protected areas;
 * LrOneMap private and OSM-derived; infrastructure portal private).
 *
 * Hong Kong: the Agriculture, Fisheries and Conservation Department (AFCD)
 * publishes "Mountain Bike Trails and Practice Ground in Country Parks" on the
 * Common Spatial Data Infrastructure (CSDI) Portal as downloadable GeoJSON
 * lines. The CSDI Terms and Conditions of Use allow free commercial and
 * non-commercial download, distribution and reproduction with attribution.
 * The dataset has 16 designated named trails (15 trails and the Mui Wo
 * practice ground, TRAIL_ID_unique mb_1..mb_13, mb_15, mb_17, mb_18) across 24
 * feature rows. Lines are assigned to districts by the district with the
 * largest share of official line length (OSM admin_level=6 district
 * boundaries), and multi-part geometry is stitched at 60 m into the longest
 * continuous official line so it fits the one-line-per-trail catalogue schema.
 * Because an official source covers Hong Kong, map-only OSM candidates are
 * withheld in every Hong Kong district and never fill the other 11 districts.
 *
 * Cambodia: no reusable MTB route-line feed. The Ministry of Tourism tourism
 * map and provincial destination pages are point listings or viewers without
 * route export or a reuse licence; the DataEF open-data portal (data.mef.gov.kh)
 * has administrative boundaries and tourism statistics only; Open Development
 * Cambodia road lines are OSM-derived and its protected-area layers are
 * polygons; the Mekong Discovery Trail is a defunct project with PDF/JPG sheets
 * only; provincial plans mention planned MTB circuits without geometry.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const DATE = "2026-12-18";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));
const ledger = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
const regionMeta = new Map(queue.regions.map((r) => [r.id, r]));

const HK_DISTRICTS = [
  "hk-north",
  "hk-islands",
  "hk-southern",
  "hk-central-and-western",
  "hk-wan-chai",
  "hk-eastern",
  "hk-tsuen-wan",
  "hk-tai-po",
  "hk-sha-tin",
  "hk-sai-kung",
  "hk-kwun-tong",
  "hk-kowloon-city",
  "hk-yau-tsim-mong",
  "hk-sham-shui-po",
  "hk-kwai-tsing",
  "hk-tuen-mun",
  "hk-yuen-long",
  "hk-wong-tai-sin",
];
const KH_REGIONS = [
  "kh-rotanokiri",
  "kh-mondol-kiri",
  "kh-kracheh",
  "kh-kampong-cham",
  "kh-svay-rieng",
  "kh-prey-veng",
];
const MAP_REGIONS = ["lr-grand-kru", ...KH_REGIONS];
const REGIONS = ["lr-grand-kru", ...HK_DISTRICTS, ...KH_REGIONS];

const HK_SOURCE_ID = "hk-afcd-mtb-trails";
const HK_DATASET_URL =
  "https://portal.csdi.gov.hk/csdi-webpage/dataset/afcd_rcd_1635142692775_46557";
const HK_GEOJSON_URL =
  "https://portal.csdi.gov.hk/csdi-webpage/file-api?dataset_id=afcd_rcd_1635142692775_46557&format=geojson&layer_name=MountainBikeTrails_MountainBikeTrails_Ext_GDB";
const HK_TNC_URL = "https://portal.csdi.gov.hk/csdi-webpage/doc/TNC";
const HK_AFCD_PAGE =
  "https://www.afcd.gov.hk/english/country/cou_vis/cou_vis_mou/cou_vis_mou_mou/cou_vis_mou_mou.html";
const HK_SOURCE_NAME =
  "Agriculture, Fisheries and Conservation Department (AFCD) — Mountain Bike Trails and Practice Ground in Country Parks (CSDI Portal)";
const HK_ATTRIBUTION =
  "Agriculture, Fisheries and Conservation Department (AFCD), Government of the Hong Kong Special Administrative Region; Common Spatial Data Infrastructure (CSDI) Portal";
const HK_SOURCE_TYPE =
  "machine-readable GeoJSON line dataset from AFCD on the CSDI Portal: Mountain Bike Trails and Practice Ground in Country Parks";

const LR_CHECK = {
  name: "Liberia National Tourism Authority / LISGIS / Liberia Forest Atlas / LrOneMap / Liberia Infrastructure Data Portal / Liberia Land Authority / EPA",
  url: "https://lisgis.gov.lr/open-data-license",
  sourceType:
    "the Liberia National Tourism Authority and Unforgettable Liberia describe destinations and a Gola Forest loop in prose with Google Maps links and no route files or licence; LISGIS publishes a CC BY 4.0 open licence and county, district and clan boundaries plus facility points, but its transport domain has only statistical indicators and no road or trail layer; the Liberia Forest Atlas is CC BY 4.0 with forest concessions, protected areas and tree cover, not trails; LrOneMap is a private access-code platform whose roads are OSM-derived; the Liberia Infrastructure Data Portal is a private company with facility points and Ramsar polygons; no public Liberia Land Authority or EPA route download or national open-data portal exists; Sapo and East Nimba assessments describe no developed trail circuits",
  reason:
    "no reusable MTB route-line feed: LNTA has prose only, LISGIS has an open licence but boundaries and statistics only, the Forest Atlas has forest and protected-area layers, LrOneMap is private and OSM-derived, the infrastructure portal is private, and no national open-data portal exists",
};
const KH_CHECK = {
  name: "Ministry of Tourism Cambodia / DataEF (data.mef.gov.kh) / Open Development Cambodia / Ministry of Environment",
  url: "https://tourism.gov.kh/tourism-map",
  sourceType:
    "the Ministry of Tourism tourism map is an interactive viewer with no route export or reuse licence and provincial destination pages list points only; the DataEF open-data portal (data.mef.gov.kh) publishes administrative boundaries and tourism statistics without cycling or trail layers and does not state an express open licence; Open Development Cambodia road lines are an OpenStreetMap-derived general road extract and its protected-area and tourism layers are polygons or points; no public Ministry of Environment route layer; the Mekong Discovery Trail is a defunct UNWTO/Ministry project with PDF/JPG sheets only; provincial spatial plans mention planned mountain-bike circuits without geometry",
  reason:
    "no reusable MTB route-line feed: tourism pages are point listings or viewers without exports, DataEF has boundaries and statistics only, Open Development Cambodia roads are OSM-derived and other layers are polygons or points, the Mekong Discovery Trail is defunct with PDF/JPG sheets, and provincial plans have no route geometry",
};
const CHECKS = {};
CHECKS["lr-grand-kru"] = { ...LR_CHECK, sourceId: "lr-grand-kru-official-check" };
for (const id of KH_REGIONS) CHECKS[id] = { ...KH_CHECK, sourceId: `${id}-official-check` };

/* Official AFCD trail rows grouped by TRAIL_ID_unique. The district is the
   admin_level=6 district with the largest share of the official line length;
   grade and closure remarks come from AFCD's Mountain Bike Trails page. */
const HK_TRAILS = {
  mb_9: { name: "Tai Tong Mountain Bike Trail", district: "hk-tuen-mun", park: "Tai Lam Country Park", grade: null },
  mb_7: { name: "Tsing Lung Tau Mountain Bike Trail", district: "hk-tsuen-wan", park: "Tai Lam Country Park", grade: null },
  mb_11: { name: "Pui O to Kau Ling Chung Mountain Bike Trail", district: "hk-islands", park: "Lantau South Country Park", grade: "White Grade" },
  mb_8: { name: "Tai Lam Chung Reservoir Mountain Bike Trail", district: "hk-tuen-mun", park: "Tai Lam Country Park", grade: "Green to Blue Grade" },
  mb_6: { name: "Tin Fu Tsai Mountain Bike Trail", district: "hk-tuen-mun", park: "Tai Lam Country Park", grade: null },
  mb_1: { name: "Hoi Ha to Wan Tsai Mountain Bike Trail", district: "hk-tai-po", park: "Sai Kung West Country Park and Sai Kung West Country Park (Wan Tsai Extension)", grade: "Green Grade" },
  mb_5: { name: "Siu Lam Mountain Bike Trail", district: "hk-tuen-mun", park: "Tai Lam Country Park", grade: null },
  mb_4: { name: "Tsing Fai Tong Mountain Bike Trail", district: "hk-tsuen-wan", park: "Tai Lam Country Park", grade: null },
  mb_3: { name: "Twisk Mountain Bike Trail", district: "hk-yuen-long", park: "Tai Lam Country Park", grade: null },
  mb_10: { name: "Dragon's Back Mountain Bike Trail", district: "hk-southern", park: "Shek O Country Park", grade: "Blue Grade", remark: "Not open on Sundays and public holidays." },
  mb_17: { name: "Tin Fu Tsai North Mountain Bike Trail", district: "hk-yuen-long", park: "Tai Lam Country Park", grade: "Black Diamond Grade" },
  mb_2: { name: "Ho Pui Mountain Bike Trail", district: "hk-yuen-long", park: "Tai Lam Country Park", grade: "Black Diamond Grade" },
  mb_15: { name: "High Junk Peak Mountain Bike Trail", district: "hk-sai-kung", park: "Clear Water Bay Country Park", grade: "Blue Grade", remark: "Not open on Sundays and public holidays." },
  mb_18: { name: "Mui Wo Mountain Bike Practice Ground", district: "hk-islands", park: "Lantau South Country Park", grade: null },
  mb_13: { name: "Mui Wo to Pui O Mountain Bike Trail", district: "hk-islands", park: "Lantau South Country Park", grade: null },
  mb_12: { name: "Chi Ma Wan Mountain Bike Trail", district: "hk-islands", park: "Lantau South Country Park", grade: "Blue to Black Diamond Grade" },
};

function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
function slugify(s) {
  return (
    String(s)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "trail"
  );
}
function writeJson(file, obj) {
  writeFileSync(file, `${JSON.stringify(obj, null, 1)}\n`);
}
function sourceRef(entry) {
  return {
    name: entry.name,
    url: entry.url,
    tier: entry.tier,
    licence: entry.licence,
    retrieved: entry.retrieved ?? DATE,
  };
}
function distKm(a, b) {
  const R = 6371.0088;
  const t = (x) => (x * Math.PI) / 180;
  const dl = t(b[1] - a[1]);
  const dn = t(b[0] - a[0]);
  const h =
    Math.sin(dl / 2) ** 2 +
    Math.cos(t(a[1])) * Math.cos(t(b[1])) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function lineKm(line) {
  let total = 0;
  for (let i = 1; i < line.length; i += 1) total += distKm(line[i - 1], line[i]);
  return total;
}
function distM(a, b) {
  return distKm(a, b) * 1000;
}
function cleanPath(path) {
  const out = [];
  for (const pt of path) {
    if (!Array.isArray(pt) || pt.length < 2) continue;
    const lon = Number(pt[0]);
    const lat = Number(pt[1]);
    if (
      !Number.isFinite(lon) ||
      !Number.isFinite(lat) ||
      Math.abs(lon) > 180 ||
      Math.abs(lat) > 90 ||
      (lon === 0 && lat === 0)
    )
      continue;
    const p = [Number(lon.toFixed(5)), Number(lat.toFixed(5))];
    const last = out[out.length - 1];
    if (
      !last ||
      Math.abs(last[0] - p[0]) > 0.000005 ||
      Math.abs(last[1] - p[1]) > 0.000005
    )
      out.push(p);
  }
  return out;
}
/* Join official line parts that meet or lie within 60 m, without adding any
   connector geometry, and keep the longest joined official line. This matches
   the stitch used for the Kartverket official harvest. */
function stitchOfficial(parts, maxGapM = 60) {
  const segs = parts
    .map(cleanPath)
    .filter((line) => line.length >= 2 && lineKm(line) >= 0.003);
  if (!segs.length) return [];
  const comps = segs.map((line) => ({ pts: line.slice() }));
  let best = [];
  while (comps.length) {
    comps.sort((a, b) => lineKm(b.pts) - lineKm(a.pts));
    const cur = { pts: comps.shift().pts };
    let merged = true;
    while (merged) {
      merged = false;
      let bi = -1;
      let bd = Infinity;
      let flip = false;
      let end = "tail";
      for (let i = 0; i < comps.length; i += 1) {
        const s = comps[i].pts;
        for (const [pt, rev] of [
          [s[0], false],
          [s[s.length - 1], true],
        ]) {
          const d = distM(cur.pts[cur.pts.length - 1], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "tail";
          }
        }
        for (const [pt, rev] of [
          [s[s.length - 1], false],
          [s[0], true],
        ]) {
          const d = distM(cur.pts[0], pt);
          if (d < bd) {
            bd = d;
            bi = i;
            flip = rev;
            end = "head";
          }
        }
      }
      if (bi >= 0 && bd <= maxGapM) {
        const raw = comps.splice(bi, 1)[0].pts;
        const s = flip ? raw.slice().reverse() : raw;
        if (end === "tail") cur.pts = cur.pts.concat(s.slice(1));
        else cur.pts = s.slice(0, -1).concat(cur.pts);
        merged = true;
      }
    }
    if (lineKm(cur.pts) > lineKm(best)) best = cur.pts;
  }
  return best;
}

function fetchJson(url) {
  const text = execFileSync(
    "curl",
    ["-sS", "-L", "-m", "120", "-A", "terrane-biking-data/1.0", url],
    { maxBuffer: 100 * 1024 * 1024 },
  ).toString("utf8");
  return JSON.parse(text);
}

function overlapFilter(regions) {
  const NEWSET = new Set(regions);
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
  for (const id of [...regions].sort()) {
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

function applyHongKongOfficial() {
  const officialGeo = fetchJson(HK_GEOJSON_URL);
  if (!officialGeo || officialGeo.type !== "FeatureCollection") {
    throw new Error("HK AFCD dataset did not return a GeoJSON FeatureCollection");
  }
  const groups = new Map();
  for (const feature of officialGeo.features ?? []) {
    const p = feature.properties ?? {};
    const trailId = p.TRAIL_ID_unique;
    if (!trailId || !HK_TRAILS[trailId]) {
      throw new Error(`unexpected AFCD trail id ${trailId}`);
    }
    const parts =
      feature.geometry?.type === "LineString"
        ? [feature.geometry.coordinates]
        : feature.geometry?.coordinates ?? [];
    if (!groups.has(trailId)) groups.set(trailId, []);
    groups.get(trailId).push(...parts);
  }
  if (groups.size !== Object.keys(HK_TRAILS).length) {
    throw new Error(`expected ${Object.keys(HK_TRAILS).length} official HK trails, got ${groups.size}`);
  }

  const source = {
    name: HK_SOURCE_NAME,
    url: HK_DATASET_URL,
    tier: 3,
    licence: "csdi-portal-terms",
    licenceUrl: HK_TNC_URL,
    attribution: HK_ATTRIBUTION,
    retrieved: DATE,
    reusable: true,
    note: `Official Hong Kong AFCD dataset on the CSDI Portal (${HK_GEOJSON_URL}). CSDI Portal Terms and Conditions of Use allow free commercial and non-commercial download, distribution, reproduction and printing with clear identification of the Government and the CSDI Portal as source. Fetched ${DATE}: 24 feature rows covering 16 designated mountain-bike trails (15 trails and the Mui Wo practice ground).`,
  };
  sources[HK_SOURCE_ID] = source;
  const ref = { id: HK_SOURCE_ID, ...sourceRef(source) };

  const hkSet = new Set(HK_DISTRICTS);
  const oldKeys = new Set();
  for (const f of readdirSync("data/biking/records").filter((x) => x.endsWith(".json"))) {
    const id = f.replace(/\.json$/, "");
    if (hkSet.has(id)) continue;
    const oldRec = JSON.parse(readFileSync(path.join("data/biking/records", f), "utf8"));
    const oldGeo = JSON.parse(readFileSync(path.join("data/biking/geometry", f), "utf8"));
    for (const t of oldRec.trails ?? []) {
      const l = oldGeo.lines?.[t.id];
      if (Array.isArray(l) && l.length >= 2) {
        oldKeys.add(`${nameKey(t.name)}|${l[0][1].toFixed(3)}|${l[0][0].toFixed(3)}`);
      }
    }
  }

  const districtRows = new Map();
  for (const id of HK_DISTRICTS) {
    const meta = regionMeta.get(id);
    const rf = `data/biking/records/${id}.json`;
    const gf = `data/biking/geometry/${id}.json`;
    const crawledRec = JSON.parse(readFileSync(rf, "utf8"));
    const crawledGeo = JSON.parse(readFileSync(gf, "utf8"));
    const withheld = [];
    for (const t of crawledRec.trails ?? []) {
      withheld.push({
        name: t.name,
        lengthKm: t.lengthKm ?? null,
        reason:
          "map-only candidate withheld: Hong Kong has an official AFCD mountain-bike route-line dataset, so no map fill is published",
      });
    }
    for (const row of crawledRec.rejected ?? []) withheld.push(row);
    districtRows.set(id, {
      meta,
      crawledRec,
      crawledGeo,
      withheld,
      mapCandidates: (crawledRec.trails ?? []).length + (crawledRec.rejected ?? []).length,
      officialDuplicates: 0,
      trails: [],
      lines: {},
    });
  }

  for (const [trailId, info] of Object.entries(HK_TRAILS)) {
    const line = stitchOfficial(groups.get(trailId));
    const km = lineKm(line);
    if (line.length < 2 || km < 0.35 || km > 60) {
      throw new Error(`HK official trail ${trailId} line failed bounds (${km.toFixed(2)} km)`);
    }
    const row = districtRows.get(info.district);
    if (!row) throw new Error(`unknown HK district ${info.district}`);
    const officialKey = line.length >= 2
      ? `${nameKey(info.name)}|${line[0][1].toFixed(3)}|${line[0][0].toFixed(3)}`
      : null;
    if (officialKey && oldKeys.has(officialKey)) {
      row.withheld.push({
        name: info.name,
        lengthKm: Number(km.toFixed(2)),
        reason: "duplicate of an existing region record at the same name and point",
      });
      row.officialDuplicates += 1;
      continue;
    }
    const slug = slugify(info.name);
    const trailIdFull = `${info.district}-${slug}`;
    const parentArea = `Mountain bike trails in ${row.meta.region}`;
    const parentAreaId = `${info.district}-afcd-mtb-trails`;
    const remark = info.remark ? ` ${info.remark}` : "";
    const gradeText = info.grade ? ` AFCD rates it ${info.grade}.` : "";
    const isPractice = trailId === "mb_18";
    const trail = {
      id: trailIdFull,
      slug,
      name: info.name,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea,
      parentAreaId,
      routes: [],
      trailType: "mountain-bike",
      difficulty: null,
      lengthKm: Number(km.toFixed(2)),
      ascentM: null,
      descentM: null,
      surface: null,
      direction: null,
      accessKind: "official",
      status: "open",
      statusBasis: `Hong Kong AFCD's Mountain Bike Trails page lists this ${isPractice ? "mountain bike practice ground" : "designated mountain bike trail"} in ${info.park}, and the AFCD dataset on the CSDI Portal publishes its official line (row id ${trailId}).${gradeText}${remark}`,
      accessNote: `Official Hong Kong AFCD ${isPractice ? "mountain bike practice ground" : "designated mountain bike trail"} in ${info.park}.${remark} Follow AFCD notices and country park rules.`,
      summary: `${info.park}, ${row.meta.region}, Hong Kong. Official AFCD ${isPractice ? "mountain bike practice ground" : "mountain bike trail"}${info.grade ? `, ${info.grade}` : ""}, ${km.toFixed(1)} km.`,
      accessSourceId: HK_SOURCE_ID,
      sourceId: HK_SOURCE_ID,
      sourceLine: `Source: ${source.name} — ${HK_DATASET_URL} (retrieved ${DATE}).`,
      licenceLine: `Licence: ${source.licence} — ${HK_TNC_URL}. ${HK_ATTRIBUTION}.`,
    };
    row.trails.push(trail);
    row.lines[trailIdFull] = line;
  }

  for (const [districtId, row] of districtRows) {
    const { meta, crawledGeo, withheld } = row;
    const area = row.trails.length
      ? {
          id: `${districtId}-afcd-mtb-trails`,
          slug: slugify(`afcd mountain bike trails ${meta.region}`),
          name: `Mountain bike trails in ${meta.region}`,
          kind: "riding-area",
          activities: ["mountain-biking"],
          accessKind: "official",
          status: "open",
          statusBasis: `Hong Kong AFCD publishes these designated mountain bike trails in ${meta.region} in its Mountain Bike Trails and Practice Ground in Country Parks dataset on the CSDI Portal.`,
          accessNote:
            "Official Hong Kong AFCD designated mountain bike trails. Follow AFCD notices, country park rules and any Sunday or public holiday closure.",
          trails: row.trails.length,
          source: ref,
          sourceLine: `Source: ${source.name} — ${HK_DATASET_URL} (retrieved ${DATE}).`,
          licenceLine: `Licence: ${source.licence} — ${HK_TNC_URL}. ${HK_ATTRIBUTION}.`,
        }
      : null;
    const rec = {
      regionId: districtId,
      region: meta.region,
      country: meta.country,
      generated: DATE,
      bbox: meta.bbox,
      method: `Official harvest: ${HK_SOURCE_TYPE}. One record per official trail id; 24 official line rows grouped into 16 named trails. Lines assigned to the district with the largest share of official line length; multi-part geometry stitched at 60 m into the longest continuous official line without connectors. Map-only OpenStreetMap candidates (${row.mapCandidates}) are withheld because an official source covers Hong Kong; no map fill is published.${row.officialDuplicates ? ` Official duplicates of an existing parent or other region record at the same name and point (${row.officialDuplicates}) are withheld.` : ""}`,
      source: ref,
      areas: area ? [area] : [],
      trails: row.trails.sort((a, b) => a.name.localeCompare(b.name)),
      rejected: withheld,
    };
    const geo = {
      regionId: districtId,
      generated: DATE,
      precision: 5,
      note: `One line per trail id. Coordinates are [lon, lat] at 5 decimals from the AFCD Mountain Bike Trails and Practice Ground in Country Parks GeoJSON on the CSDI Portal (${HK_DATASET_URL}); multi-part official geometry is stitched at 60 m into the longest continuous line.`,
      lines: row.lines,
    };
    writeJson(`data/biking/records/${districtId}.json`, rec);
    writeJson(`data/biking/geometry/${districtId}.json`, geo);
    writeJson(`data/biking/curation/${districtId}.json`, {
      regionId: districtId,
      note: `Official-source harvest: ${HK_SOURCE_TYPE}. All published trails carry official access and source/licence lines; map-only candidates withheld.`,
      method: rec.method,
    });
  }
  console.log(
    `Hong Kong official trails: ${[...districtRows.values()].reduce((n, r) => n + r.trails.length, 0)} in ${[...districtRows.values()].filter((r) => r.trails.length).length} districts; map candidates withheld ${[...districtRows.values()].reduce((n, r) => n + r.withheld.length, 0)}`,
  );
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
      licence: "government-work-attribution",
      licenceUrl: c.url,
      attribution: c.name,
      retrieved: DATE,
      reusable: true,
      note: `Official-first check ${DATE}: ${c.reason}`,
    };
  }

  overlapFilter(MAP_REGIONS);
  applyHongKongOfficial();

  for (const regionId of REGIONS) {
    const rec = JSON.parse(readFileSync(`data/biking/records/${regionId}.json`, "utf8"));
    const officialCount = rec.trails.filter((t) => t.accessKind === "official").length;
    const mapOnly = rec.trails.length - officialCount;
    const entry = ledger.done.find((e) => e.id === regionId);
    if (!entry) throw new Error(`ledger has no done entry for ${regionId}`);
    let regionAccess;
    let regionSource;
    let sourceType;
    let scope;
    if (regionId.startsWith("hk-")) {
      regionAccess = "official";
      regionSource = HK_SOURCE_ID;
      sourceType = HK_SOURCE_TYPE;
      scope =
        rec.trails.length > 0
          ? `AFCD dataset on the CSDI Portal supplies ${rec.trails.length} official named mountain-bike trail lines in this district; lines assigned by largest share of official line length; map-only candidates withheld (${rec.rejected.length}) and never published.`
          : `AFCD dataset on the CSDI Portal has no designated mountain-bike trail line in this district; map-only candidates withheld (${rec.rejected.length}) and never published.`;
    } else {
      const c = CHECKS[regionId];
      regionAccess = "map-only";
      regionSource = null;
      sourceType = c.sourceType;
      scope =
        rec.trails.length === 0
          ? `${c.reason}. No map-data trails were found.`
          : `${c.reason}. Map fallback: ${rec.trails.length} mapped trails stay map-only.`;
    }
    access.regions[regionId] = {
      access: regionAccess,
      source: regionSource,
      sourceType,
      scope,
    };
    entry.batch = DATE;
    entry.finished = DATE;
    entry.access = regionAccess;
    entry.accessScope = scope;
    entry.source = regionSource;
    entry.sourceType = sourceType;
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
