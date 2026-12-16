#!/usr/bin/env node
/**
 * One-off harvest of official trail feeds for the 15 good-source regions in
 * reports/biking-official-sources.md. Network only; writes worksheets,
 * geometry, curation, sources, access and ledger entries.
 */
import { readFileSync, writeFileSync } from "node:fs";

const DATE = "2026-12-16";
const queue = JSON.parse(readFileSync("data/biking/crawl/queue.json", "utf8"));
const sources = JSON.parse(readFileSync("data/biking/sources.json", "utf8"));
const access = JSON.parse(readFileSync("data/biking/crawl/access.json", "utf8"));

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
function nameKey(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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
function lenKm(line) {
  let s = 0;
  for (let i = 1; i < line.length; i += 1) s += distKm(line[i - 1], line[i]);
  return s;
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
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let maxD = 0;
  let idx = 0;
  const [a, b] = [pts[0], pts[pts.length - 1]];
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
    const l = rdp(pts.slice(0, idx + 1), eps);
    const r = rdp(pts.slice(idx), eps);
    return l.slice(0, -1).concat(r);
  }
  return [a, b];
}
function stitch(segments) {
  const segs = segments
    .map(cleanPath)
    .filter((l) => l.length >= 2 && lenKm(l) >= 0.003);
  if (!segs.length) return [];
  const comps = segs.map((s) => ({ pts: s.slice() }));
  let best = [];
  while (comps.length) {
    comps.sort((a, b) => lenKm(b.pts) - lenKm(a.pts));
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
      if (bi >= 0 && bd <= 60) {
        const raw = comps.splice(bi, 1)[0].pts;
        const s = flip ? raw.slice().reverse() : raw;
        if (end === "tail") cur.pts = cur.pts.concat(s.slice(1));
        else cur.pts = s.slice(0, -1).concat(cur.pts);
        merged = true;
      }
    }
    if (lenKm(cur.pts) > lenKm(best)) best = cur.pts;
  }
  if (best.length < 2) return [];
  let out = rdp(best, 0.00007);
  if (out.length < 2) out = best;
  return cleanPath(out);
}
async function getJson(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i += 1) {
    try {
      const r = await fetch(url, {
        headers: { "user-agent": "Terrane-biking-harvester/1.0" },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return JSON.parse(await r.text());
    } catch (e) {
      err = e;
      await new Promise((resolve) => setTimeout(resolve, 800 * (i + 1)));
    }
  }
  throw err;
}
async function arcgisAll(base, where, extra = "") {
  const feats = [];
  let offset = 0;
  const page = 2000;
  for (let p = 0; p < 12; p += 1) {
    const url =
      `${base}/query?where=${encodeURIComponent(where)}` +
      `&outFields=*&returnGeometry=true&outSR=4326&f=json` +
      `&resultOffset=${offset}&resultRecordCount=${page}${extra}`;
    const j = await getJson(url);
    if (j.error) throw new Error(JSON.stringify(j.error));
    const fs = j.features || [];
    feats.push(...fs);
    if (!j.exceededTransferLimit && fs.length < page) break;
    offset += fs.length;
    if (!fs.length) break;
  }
  return feats;
}
function pathsFromGeometry(g) {
  if (!g) return [];
  if (Array.isArray(g.paths)) return g.paths;
  if (Array.isArray(g.rings)) return g.rings;
  return [];
}

const sourceDefs = {
  "mi-dnr-biking-trails": {
    name: "Michigan DNR — DNR Biking Trails",
    url: "https://gis-midnr.opendata.arcgis.com/datasets/midnr::michigan-dnr-designated-biking-trails-new/about",
    tier: 3,
    licence: "public-record-us-state-government",
    licenceUrl: "https://www.michigan.gov/som/services/opendata",
    attribution: "Michigan Department of Natural Resources",
    retrieved: DATE,
    reusable: true,
    note: "Official Michigan DNR designated biking trails feature layer; filtered to mountain-biking uses (Biking contains Mountain Biking). Geometry and names from the DNR layer, retrieved 2026-12-16.",
  },
  "oh-odnr-parks-trails": {
    name: "Ohio DNR — Trails and Trailheads (Parks and Watercraft / DNAP)",
    url: "https://gis-odnr.opendata.arcgis.com/documents/daf1199e12294b84b128e8e711df81f9",
    tier: 3,
    licence: "public-record-us-state-government",
    licenceUrl: "https://ohiodnr.gov/odnr-disclaimer",
    attribution: "Ohio Department of Natural Resources",
    retrieved: DATE,
    reusable: true,
    note: "Official ODNR Parks/DNAP trails feature service; filtered to PRIMARY_TYPE = MntnBike. Geometry and trail attributes retrieved 2026-12-16.",
  },
  "mn-dnr-minnesota-trails": {
    name: "Minnesota DNR — Minnesota Trails: Division of Parks and Trails",
    url: "https://gis.data.mn.gov/datasets/c90e8f624b714e3498a4c21b4e52df32_0/about",
    tier: 3,
    licence: "public-record-us-state-government",
    licenceUrl: "https://www.dnr.state.mn.us/about/contact.html",
    attribution: "Minnesota Department of Natural Resources",
    retrieved: DATE,
    reusable: true,
    note: "Official Minnesota DNR State Park Trails Roads feature service; filtered to use_mntbik = 1, grouped by trail name. Segment-level geometry joined into one line per trail; retrieved 2026-12-16.",
  },
  "or-metro-rlis-trails": {
    name: "Oregon Metro RLIS — Trails",
    url: "https://rlisdiscovery.oregonmetro.gov/datasets/trails-1",
    tier: 3,
    licence: "RLIS Open Database End User License Agreement",
    licenceUrl: "https://rlisdiscovery.oregonmetro.gov/pages/open-database-license",
    attribution: "Oregon Metro Regional Land Information System (RLIS)",
    retrieved: DATE,
    reusable: true,
    note: "Official Oregon Metro RLIS Trails feature service; filtered to MTNBIKE = Yes and grouped by trail name. Coverage is Portland-metro regional trails, not all of Oregon; retrieved 2026-12-16.",
  },
  "au-vic-deeca-recweb-tracks": {
    name: "DEECA Victoria — Recreation Tracks (Vicmap / RecWeb)",
    url: "https://discover.data.vic.gov.au/dataset/recreation-tracks",
    tier: 3,
    licence: "CC-BY-4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0/",
    attribution:
      "State of Victoria, Department of Energy, Environment and Climate Action (DEECA)",
    retrieved: DATE,
    reusable: true,
    note: "Official DataVic Recreation Tracks WFS layer open-data-platform:recweb_tracks; filtered to m_activity = Y (mountain-bike activity). Retrieved 2026-12-16.",
  },
  "sc-fls-recreation-routes": {
    name: "Forestry Commission / Forestry and Land Scotland — National Forest Estate Recreation Routes",
    url: "https://www.data.gov.uk/dataset/190a3f73-8b2e-416d-9434-35e127ffbfa8/national-forest-estate-recreation-routes-gb",
    tier: 3,
    licence: "OGL-3.0",
    licenceUrl:
      "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
    attribution: "© Forestry and Land Scotland / Forest Research, Crown copyright",
    retrieved: DATE,
    reusable: true,
    note: "Official Recreation Routes feature service (FLS); filtered to published Mountain Bike and Downhill routes and grouped by route name. Retrieved 2026-12-16.",
  },
  "usfs-edw-trails-arizona": {
    name: "USDA Forest Service — National Forest System Trails (EDW TrailNFS Publish) cross-referenced with Coconino NF Biking",
    url: "https://data.fs.usda.gov/geodata/edw/datasets.php?xmlKeyword=trails",
    tier: 3,
    licence: "public-domain-us-government",
    licenceUrl: "https://www.usa.gov/government-copyright",
    attribution: "USDA Forest Service",
    retrieved: DATE,
    reusable: true,
    note: "Official USFS EDW Trans_Trail_NFS_Publish feature service; clipped to Coconino National Forest administrative unit 0304 with bicycle use enabled and grouped by trail name/number. Retrieved 2026-12-16.",
  },
};

const emptySources = {
  "rs-parks-bike-routes": [
    "Serbia national parks and state ski resorts — bike route pages",
    "https://www.serbia.travel/en/tara-national-park",
    "official web pages; one GPX file; no bulk dataset",
  ],
  "sg-nparks-mtb-trails": [
    "National Parks Board Singapore — mountain-biking trail pages and PDF maps",
    "https://www.nparks.gov.sg/visit/parks/bukit-timah-nature-reserve/activities/mountain-biking",
    "official web pages and PDF maps; no route-line feed",
  ],
  "ae-dubai-municipality-mtb": [
    "Dubai Municipality / Visit Hatta — Hatta and Mushrif mountain-bike trails",
    "https://www.dm.gov.ae/hattas-longest-mountain-trails-completed-to-boost-uaes-local-tourism",
    "official web pages and PDF route table; no route-line feed",
  ],
  "au-nsw-mtb-networks": [
    "Forestry Corporation of NSW / NPWS / ACT Stromlo Forest Park — mountain-bike networks",
    "https://www.forestrycorporation.com.au/visit/mountain-biking-in-nsw-state-forests",
    "official web pages and PDF maps; no bulk route-line feed",
  ],
  "es-cat-btt-centres": [
    "Agència Catalana de Turisme / Parcs Naturals — BTT centres and park routes",
    "https://www.act.gencat.cat/wp-content/uploads/2014/10/01_Cataleg-BTT-CAT_AR-V3_14.pdf",
    "official PDF catalogue and park GPX/KML pages; no single route-line feed",
  ],
  "de-sachsen-mtb-tours": [
    "Tourismus Marketing Gesellschaft Sachsen — mountain-bike tours",
    "https://www.sachsen-tourismus.de/euer-erlebnis/natururlaub/mountainbiken",
    "official web pages with per-tour GPX/PDF; no single route-line feed",
  ],
  "us-wi-dnr-biking": [
    "Wisconsin DNR — biking recreation pages and State Trail Segments",
    "https://dnr.wisconsin.gov/topic/parks/recreation/biking",
    "official web pages/PDF maps and feature layer; layer query unavailable and mostly rail-trail segments",
  ],
  "us-ma-dcr-mtb": [
    "Massachusetts DCR / MassGIS — DCR Roads and Trails and mountain-bike locations",
    "https://www.mass.gov/mountain-biking-trails-in-massachusetts/locations",
    "official web pages/PDF maps and ArcGIS layer; layer has no mountain-bike-use attribute",
  ],
};
for (const [id, d] of Object.entries(emptySources)) {
  if (id === "de-sachsen-mtb-tours") continue;
  sources[id] = {
    name: d[0],
    url: d[1],
    tier: 3,
    licence: "government-work-attribution",
    licenceUrl: d[1],
    attribution: d[0].split("—")[0].trim(),
    retrieved: DATE,
    reusable: true,
    note: `${d[2]}. Surveyed 2026-12-16; not harvested into trail records because no accessible route-line feed with MTB trail lines was found.`,
  };
}

const plans = [
  {
    id: "us-michigan",
    sourceId: "mi-dnr-biking-trails",
    mode: "arcgis",
    layer:
      "https://gisagodnr.state.mi.us/arcgis/rest/services/DNR/DNRTrailsOPENDATA/FeatureServer/3",
    where: "Biking LIKE '%Mountain%'",
    area: "Michigan DNR designated biking trails",
    sourceType:
      "machine-readable ArcGIS REST feature service (DNR Biking Trails); line segments grouped by trail name",
    namePicker: (p) => p.TrailNamePrimary || p.BikingName,
    statusPicker: (p) =>
      /closed/i.test(p.OpenClosedStatusNonmotor || "") ? "closed" : "open",
    surfacePicker: (p) => p.SurfaceType || null,
    typePicker: () => "trail",
    statusBasis: (p) =>
      `Michigan DNR DNR Biking Trails layer marks this trail Biking = "${p.Biking}" and OpenClosedStatusNonmotor = "${p.OpenClosedStatusNonmotor || ""}".`,
    accessNote:
      "Michigan DNR designated biking trail. Ride on designated trails only and follow posted rules and closures.",
    generic: false,
  },
  {
    id: "us-ohio",
    sourceId: "oh-odnr-parks-trails",
    mode: "arcgis",
    layer:
      "https://gis.ohiodnr.gov/arcgis/rest/services/DSP_Services/Parks_DNAP_Trails/MapServer/3",
    where: "PRIMARY_TYPE='MntnBike'",
    area: "ODNR parks and forests mountain-bike trails",
    sourceType:
      "machine-readable ArcGIS REST feature service (ODNR Parks Trails and Trailheads); segments grouped by trail name and managed area",
    namePicker: (p) => p.PRIMARY_NAME,
    areaPicker: (p) => p.MANAGED_AREA_NAME || null,
    statusPicker: (p) => (/closed/i.test(p.STATUS || "") ? "closed" : "open"),
    surfacePicker: (p) => p.SURFACE || null,
    typePicker: () => "trail",
    statusBasis: (p) =>
      `ODNR Parks_DNAP_Trails marks this trail PRIMARY_TYPE = MntnBike, STATUS = "${p.STATUS || ""}", MANAGED_AREA_NAME = "${p.MANAGED_AREA_NAME || ""}".`,
    accessNote:
      "Ohio DNR managed mountain-bike trail. Follow park rules, closures and trail difficulty notices.",
    generic: true,
  },
  {
    id: "us-minnesota",
    sourceId: "mn-dnr-minnesota-trails",
    mode: "arcgis",
    layer:
      "https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/trans_state_park_trails_roads/FeatureServer/0",
    where: "use_mntbik=1",
    area: "Minnesota DNR mountain-bike trails",
    sourceType:
      "machine-readable ArcGIS REST feature service (Minnesota Trails: Division of Parks and Trails); segments grouped by trail name",
    namePicker: (p) => String(p.trail_name || "").trim(),
    statusPicker: () => "open",
    surfacePicker: (p) => {
      const s = String(p.surfacetyp || "").trim();
      return s && s !== " " ? s : null;
    },
    typePicker: () => "trail",
    statusBasis: (p) =>
      `Minnesota DNR State Park Trails Roads layer marks use_mntbik = 1 for this named trail (program ${p.prgm_prj || ""}).`,
    accessNote:
      "Minnesota DNR trail open to mountain bikes. Follow state forest/park rules and posted closures.",
    generic: true,
  },
  {
    id: "us-oregon",
    sourceId: "or-metro-rlis-trails",
    mode: "arcgis",
    layer:
      "https://services2.arcgis.com/McQ0OlIABe29rJJy/arcgis/rest/services/Trails/FeatureServer/0",
    where: "MTNBIKE='Yes'",
    area: "Oregon Metro RLIS trails (Portland metro)",
    sourceType:
      "machine-readable ArcGIS REST feature service (Oregon Metro RLIS Trails); segments grouped by trail name; covers Portland metro only",
    namePicker: (p) => String(p.TRAILNAME || "").trim(),
    statusPicker: (p) => (/closed/i.test(p.STATUS || "") ? "closed" : "open"),
    surfacePicker: (p) => p.TRLSURFACE || null,
    typePicker: () => "trail",
    statusBasis: (p) =>
      `Oregon Metro RLIS Trails layer marks MTNBIKE = "Yes" for this named trail; STATUS = "${p.STATUS || ""}" and agency = "${p.AGENCYNAME || ""}".`,
    accessNote:
      "Oregon Metro RLIS trail open to mountain bikes. Coverage is the Portland-metro RLIS area; follow the managing agency rules and closures.",
    generic: false,
  },
  {
    id: "victoria",
    sourceId: "au-vic-deeca-recweb-tracks",
    mode: "wfs",
    url: "https://opendata.maps.vic.gov.au/geoserver/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=open-data-platform:recweb_tracks&outputFormat=application/json&CQL_FILTER=m_activity%3D%27Y%27",
    area: "DEECA Victoria recreation tracks",
    sourceType:
      "machine-readable WFS/GeoJSON (DataVic Recreation Tracks, recweb_tracks); filtered m_activity=Y",
    namePicker: (p) => String(p.name || "").trim(),
    areaPicker: (p) => p.maintained_by || null,
    statusPicker: (p) =>
      /closed/i.test(p.clos_stat || "") ? "closed" : "open",
    surfacePicker: () => null,
    typePicker: (p) =>
      p.asset_cls ? String(p.asset_cls).toLowerCase() : "trail",
    difficultyPicker: (p) => p.m_difficult || null,
    commentPicker: (p) => p.m_comment || "",
    statusBasis: (p) =>
      `DataVic Recreation Tracks WFS marks m_activity = "Y" (mountain biking) for this named track (maintained by ${p.maintained_by || "unknown office"}).`,
    accessNote:
      "Victorian State Forest recreation track open to mountain bikes. Follow DEECA track rules and any seasonal closures.",
    generic: false,
  },
  {
    id: "scotland",
    sourceId: "sc-fls-recreation-routes",
    mode: "arcgis",
    layer:
      "https://services6.arcgis.com/JF5BD4Y14a3LnPcJ/arcgis/rest/services/Recreation_Routes/FeatureServer/0",
    where:
      "for_publication='Yes' AND route_type IN ('Mountain Bike','Downhill')",
    area: "Forestry and Land Scotland recreation routes",
    sourceType:
      "machine-readable ArcGIS REST feature service (FLS National Forest Estate Recreation Routes); filtered Mountain Bike and Downhill route types",
    namePicker: (p) => p.asset_name,
    areaPicker: (p) => (p.cots_district_id ? String(p.cots_district_id) : null),
    statusPicker: (p) => (/closed/i.test(p.status || "") ? "closed" : "open"),
    surfacePicker: () => null,
    typePicker: (p) =>
      String(p.route_type || "mountain-bike")
        .toLowerCase()
        .replace(/\s+/g, "-"),
    difficultyPicker: (p) => p.route_grade || null,
    statusBasis: (p) =>
      `Forestry and Land Scotland Recreation Routes layer marks route_type = "${p.route_type}", status = "${p.status || ""}", for_publication = "${p.for_publication}".`,
    accessNote:
      "Forestry and Land Scotland promoted route. Follow trail grades, signage and forest closure notices.",
    generic: false,
  },
  {
    id: "us-arizona",
    sourceId: "usfs-edw-trails-arizona",
    mode: "arcgis",
    layer:
      "https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/0",
    where: "admin_org LIKE '0304%' AND trail_name IS NOT NULL",
    extra: "",
    accessSourceId: "usfs-coconino-biking",
    area: "Coconino National Forest trails (USFS)",
    sourceType:
      "machine-readable ArcGIS REST feature service (USFS EDW TrailNFS Publish) cross-referenced to the official Coconino NF Biking page list; admin unit 0304, grouped by trail name/number",
    namePicker: (p) => p.trail_name,
    numberPicker: (p) => p.trail_no,
    statusPicker: () => "open",
    surfacePicker: (p) =>
      p.trail_surface ? String(p.trail_surface).toLowerCase() : null,
    typePicker: () => "trail",
    statusBasis: (p) =>
      `The official Coconino National Forest Biking page lists this trail among its biking opportunities, and the USDA Forest Service EDW TrailNFS Publish layer supplies its Coconino NF line (admin_org ${p.admin_org}, trail no. ${p.trail_no || ""}).`,
    accessNote:
      "Coconino National Forest trail listed on the forest's official Biking page. Follow Forest Service travel rules, Red Rock Pass rules where posted and seasonal closures.",
    generic: false,
  },
  {
    id: "sachsen",
    sourceId: "de-sachsen-mtb-tours",
    mode: "sachsen",
    url: "https://www.sachsen-tourismus.de/euer-erlebnis/natururlaub/mountainbiken",
    area: "Tourismus Marketing Gesellschaft Sachsen mountain-bike tours",
    sourceType:
      "official tour pages with per-tour GPX downloads (TMGS Sachsen tour database)",
    namePicker: (p) => p.name,
    statusPicker: () => "open",
    surfacePicker: () => null,
    typePicker: () => "mountain-bike",
    statusBasis: (p) =>
      `Official Tourismus Marketing Gesellschaft Sachsen tour page "${p.name}" provides a downloadable GPX track for this mountain-bike route.`,
    accessNote:
      "Official Saxony MTB tour from the TMGS tour database. Follow local trail rules, signage and seasonal closures.",
    generic: false,
  },
];

const genericNames = new Set([
  "trail",
  "the trail",
  "path",
  "the path",
  "park trail",
  "trail 1",
  "bike trail",
  "mountain bike trail",
  "hiking trail",
  "multi use trail",
  "multi-use trail",
  "access trail",
  "connector",
  "spur",
  "loop",
  "skills area trails",
  "unknown",
  "n a",
  "none",
]);

function writeRegion(plan, groups, rejected, areaObj, sourceObj, meta) {
  const { id: regionId, sourceId, sourceType } = plan;
  const accessSourceId = plan.accessSourceId || sourceId;
  const accessObj = sources[accessSourceId] || sourceObj;
  const trails = [];
  const lines = {};
  const seenSlugs = new Set();
  const usedNames = new Set();
  const entries = [...groups.entries()];
  const baseCounts = new Map();
  for (const [, g] of entries) {
    baseCounts.set(nameKey(g.name), (baseCounts.get(nameKey(g.name)) || 0) + 1);
  }
  for (const [, g] of entries) {
    let name = String(g.name || "")
      .trim()
      .replace(/\s+/g, " ");
    if (!name || nameKey(name).length < 2) {
      rejected.push({ name: name || "(unnamed)", reason: "no usable official trail name" });
      continue;
    }
    if (plan.generic && genericNames.has(nameKey(name))) {
      rejected.push({ name, reason: "generic source name, not a distinct trail name" });
      continue;
    }
    if (
      nameKey(name) === nameKey(meta.region) ||
      nameKey(name) === nameKey(areaObj.name) ||
      nameKey(name) === nameKey(meta.country)
    ) {
      rejected.push({ name, reason: "name duplicates region or area" });
      continue;
    }
    if ((baseCounts.get(nameKey(name)) || 0) > 1) {
      const qual = g.qualifier || g.areaName || g.number;
      if (qual) name = `${name} (${qual})`;
    }
    if (usedNames.has(nameKey(name))) {
      rejected.push({ name, reason: "duplicate trail name in region after qualification" });
      continue;
    }
    usedNames.add(nameKey(name));
    const line = stitch(g.segments);
    if (!line || line.length < 2) {
      rejected.push({ name, reason: "official geometry could not be joined into a route line" });
      continue;
    }
    const km = lenKm(line);
    if (km < 0.35) {
      rejected.push({
        name,
        lengthKm: +km.toFixed(2),
        reason: "official line is shorter than 0.35 km minimum",
      });
      continue;
    }
    if (km > 60) {
      rejected.push({
        name,
        lengthKm: +km.toFixed(2),
        reason: "official line is longer than 60 km maximum for one trail record",
      });
      continue;
    }
    let slug = slugify(name);
    let k = 1;
    const base = slug;
    while (seenSlugs.has(slug)) slug = `${base}-${++k}`;
    seenSlugs.add(slug);
    const id = `${regionId}-${slug}`;
    const p = g.props || {};
    const surface = plan.surfacePicker ? plan.surfacePicker(p) : null;
    const trailType = plan.typePicker ? plan.typePicker(p) : "trail";
    const diff = plan.difficultyPicker ? plan.difficultyPicker(p) : null;
    const status = plan.statusPicker ? plan.statusPicker(p) : "open";
    const basis = plan.statusBasis
      ? plan.statusBasis(p)
      : "Official source states this named trail.";
    const comment = (
      plan.commentPicker ? String(plan.commentPicker(p)) : ""
    )
      .replace(/\s+/g, " ")
      .trim();
    const summary = (
      `${name}, ${km.toFixed(1)} km official ${meta.region} trail` +
      `${surface ? `, ${surface} surface` : ""}.`
    ).slice(0, 180);
    const trail = {
      id,
      slug,
      name,
      kind: "trail",
      activities: ["mountain-biking"],
      parentArea: areaObj.name,
      parentAreaId: areaObj.id,
      routes: [],
      trailType,
      lengthKm: Number(km.toFixed(2)),
      ascentM: null,
      descentM: null,
      surface: surface || null,
      direction: null,
      accessKind: "official",
      status,
      statusBasis: basis,
      accessNote: plan.accessNote,
      summary: comment ? `${summary} ${comment}`.slice(0, 240) : summary,
      accessSourceId,
      sourceLine: plan.accessSourceId
        ? `Geometry: ${sourceObj.name} — ${sourceObj.url}; access list: ${accessObj.name} — ${accessObj.url} (retrieved ${DATE}).`
        : `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.` + (plan.accessSourceId ? ` Access page licence: ${accessObj.licence} — ${accessObj.licenceUrl}.` : ""),
    };
    if (diff) trail.difficulty = { system: "official", value: String(diff) };
    trails.push(trail);
    lines[id] = line;
  }
  const sheet = {
    regionId,
    region: meta.region,
    country: meta.country,
    generated: DATE,
    bbox: meta.bbox,
    method: `Official harvest: ${sourceType}. One record per named trail; source geometry joined into one route line and simplified to 5 decimal degrees.`,
    source: {
      id: sourceId,
      name: sourceObj.name,
      url: sourceObj.url,
      licence: sourceObj.licence,
      tier: sourceObj.tier,
      retrieved: DATE,
    },
    areas: [areaObj],
    trails,
    rejected,
  };
  writeFileSync(
    `data/biking/records/${regionId}.json`,
    `${JSON.stringify(sheet, null, 1)}\n`,
  );
  writeFileSync(
    `data/biking/geometry/${regionId}.json`,
    `${JSON.stringify(
      {
        regionId,
        generated: DATE,
        precision: 5,
        note: `One line per trail id. Coordinates are [lon, lat] at 5 decimals from the official ${sourceObj.name} geometry.`,
        lines,
      },
      null,
      1,
    )}\n`,
  );
  writeFileSync(
    `data/biking/curation/${regionId}.json`,
    `${JSON.stringify(
      {
        regionId,
        note: `Official-source harvest: ${sourceType}. All published trails carry official access and source/licence lines.`,
        method: sheet.method,
      },
      null,
      1,
    )}\n`,
  );
  console.log(
    regionId,
    "published",
    trails.length,
    "rejected",
    rejected.length,
    "lines",
    Object.keys(lines).length,
  );
  return { trails: trails.length, withheld: rejected.length, areas: 1, official: trails.length, mapOnly: 0 };
}

async function cocTitles() {
  const titles = [];
  for (let i = 0; i < 12; i += 1) {
    const r = await fetch(
      `https://www.fs.usda.gov/r03/coconino/recreation/opportunities/biking?page=%2C${i}`,
      { headers: { "user-agent": "Terrane-biking-harvester/1.0" } },
    );
    const html = await r.text();
    const rows = [
      ...html.matchAll(/<h3 class="text-primary margin-0">([^<]+)<\/h3>/g),
    ].map((m) =>
      m[1]
        .replace(/&amp;/g, "&")
        .replace(/&#0?39;/g, "'")
        .trim(),
    );
    for (const title of rows) if (!titles.includes(title)) titles.push(title);
    if (!rows.length) break;
  }
  return titles;
}
function matchKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\bTRAIL\b/g, "")
    .replace(/\bTRAILS\b/g, "")
    .replace(/\bNO\.?\s*\d+[A-Z]?\b/g, "")
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}
async function main() {
  const results = {};
  for (const [sid, d] of Object.entries(sourceDefs)) sources[sid] = d;
  for (const plan of plans) {
    const meta = queue.regions.find((r) => r.id === plan.id);
    if (!meta) throw new Error(`missing region ${plan.id}`);
    const sourceObj = sources[plan.sourceId];
    if (plan.id === "sachsen") {
      sourceObj.note =
        "official tour pages with per-tour GPX/PDF downloads; harvested from the TMGS mountain-biking page";
    }
    let features = [];
    if (plan.mode === "arcgis") {
      let raw = await arcgisAll(plan.layer, plan.where, plan.extra || "");
      if (plan.id === "us-arizona") {
        const titles = await cocTitles();
        const wanted = new Map();
        for (const title of titles) {
          const m = title.match(/^(.*?)\s+Trail\s+No\.?\s*([A-Z0-9]+)/i);
          const base = m ? m[1] : title;
          const num = m ? m[2].toUpperCase() : "";
          const k = matchKey(base);
          if (num) wanted.set(`${k}|${num}`, title);
          wanted.set(k, title);
          if (k.endsWith("S")) wanted.set(k.slice(0, -1), title);
        }
        raw = raw.filter((f) => {
          const p = f.attributes || {};
          const k = matchKey(p.trail_name);
          const num = String(p.trail_no || "").toUpperCase();
          return wanted.has(`${k}|${num}`) || wanted.has(k) || (k.endsWith("S") && wanted.has(k.slice(0, -1)));
        });
        console.log("us-arizona matched to Coconino biking titles:", raw.length);
      }
      features = raw.map((f) => ({
        props: f.attributes || {},
        segments: pathsFromGeometry(f.geometry),
      }));
    } else if (plan.mode === "sachsen") {
      const indexHtml = await (
        await fetch(plan.url, { headers: { "user-agent": "Mozilla/5.0" } })
      ).text();
      const urls = [
        ...new Set(
          [...indexHtml.matchAll(/href="(https:\/\/www\.sachsen-tourismus\.de\/tour\/[^"]+)"/g)].map(
            (m) => m[1],
          ),
        ),
      ];
      const decode = (s) =>
        s
          .replace(/&amp;/g, "&")
          .replace(/&#0?39;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/&gt;/g, ">")
          .replace(/&lt;/g, "<");
      for (const url of urls) {
        const h = await (
          await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } })
        ).text();
        const name = decode((h.match(/<title>([^<]+)/) || [])[1] || "")
          .split(" | ")[0]
          .trim();
        const g = (h.match(/href="(https:\/\/www\.sachsen-tourismus\.de\/\?ndsajax=destination-data-proxy&amp;template=gpx[^"]+)"/) || [])[1]?.replace(/&amp;/g, "&");
        if (!name || !g) continue;
        const xml = await (
          await fetch(g, { headers: { "user-agent": "Mozilla/5.0" } })
        ).text();
        const pts = [...xml.matchAll(/<trkpt[^>]*lat="([^"]+)"[^>]*lon="([^"]+)"/g)].map(
          (m) => [+m[2], +m[1]],
        );
        if (pts.length >= 2) {
          features.push({ props: { name, url }, segments: [pts] });
        }
      }
    } else if (plan.mode === "wfs") {
      const j = await getJson(plan.url);
      features = (j.features || []).map((f) => {
        const segs = [];
        const g = f.geometry;
        if (g?.type === "LineString") segs.push(g.coordinates);
        else if (g?.type === "MultiLineString") segs.push(...g.coordinates);
        return { props: f.properties || {}, segments: segs };
      });
    }
    console.log(plan.id, "raw features", features.length);
    const groups = new Map();
    for (const f of features) {
      const rawName = plan.namePicker(f.props);
      if (rawName == null) continue;
      const name = String(rawName).trim().replace(/\s+/g, " ");
      if (!name) continue;
      const areaName = plan.areaPicker ? plan.areaPicker(f.props) : null;
      const number = plan.numberPicker ? plan.numberPicker(f.props) : null;
      const qual = areaName || number || null;
      const key = `${nameKey(name)}|${qual || ""}`;
      if (!groups.has(key)) {
        groups.set(key, {
          name,
          qualifier: qual,
          areaName,
          number,
          segments: [],
          props: f.props,
        });
      }
      const g = groups.get(key);
      g.segments.push(...f.segments);
      if (!g.props || Object.keys(g.props).length === 0) g.props = f.props;
    }
    const areaId = `${plan.id}-official-trails`;
    const areaObj = {
      id: areaId,
      slug: slugify(plan.area),
      name: plan.area,
      kind: "riding-area",
      activities: ["mountain-biking"],
      accessKind: "official",
      status: "open",
      statusBasis: `Official source: ${sourceObj.name}.`,
      accessNote: plan.accessNote,
      trails: 0,
      source: {
        name: sourceObj.name,
        url: sourceObj.url,
        tier: sourceObj.tier,
        licence: sourceObj.licence,
        retrieved: DATE,
      },
      sourceLine: `Source: ${sourceObj.name} — ${sourceObj.url} (retrieved ${DATE}).`,
      licenceLine: `Licence: ${sourceObj.licence} — ${sourceObj.licenceUrl}. ${sourceObj.attribution}.`,
    };
    const rejected = [];
    const res = writeRegion(plan, groups, rejected, areaObj, sourceObj, meta);
    const rec = JSON.parse(
      readFileSync(`data/biking/records/${plan.id}.json`, "utf8"),
    );
    rec.areas[0].trails = res.trails;
    writeFileSync(
      `data/biking/records/${plan.id}.json`,
      `${JSON.stringify(rec, null, 1)}\n`,
    );
    results[plan.id] = { ...res, sourceType: plan.sourceType, sourceId: plan.sourceId };
  }

  const emptyPlans = [
    ["serbia", "rs-parks-bike-routes"],
    ["singapore-sg", "sg-nparks-mtb-trails"],
    ["united-arab-emirates-ae", "ae-dubai-municipality-mtb"],
    ["new-south-wales", "au-nsw-mtb-networks"],
    ["cataluna", "es-cat-btt-centres"],
    ["us-wisconsin", "us-wi-dnr-biking"],
    ["us-massachusetts", "us-ma-dcr-mtb"],
  ];
  const allGood = [...plans.map((p) => p.id), ...emptyPlans.map((x) => x[0])];
  for (const [regionId, sourceId] of emptyPlans) {
    const meta = queue.regions.find((r) => r.id === regionId);
    const s = sources[sourceId];
    const sheet = {
      regionId,
      region: meta.region,
      country: meta.country,
      generated: DATE,
      bbox: meta.bbox,
      method: `Official harvest survey: ${s.note}`,
      source: {
        id: sourceId,
        name: s.name,
        url: s.url,
        licence: s.licence,
        tier: s.tier,
        retrieved: DATE,
      },
      areas: [],
      trails: [],
      rejected: [],
    };
    writeFileSync(
      `data/biking/records/${regionId}.json`,
      `${JSON.stringify(sheet, null, 1)}\n`,
    );
    writeFileSync(
      `data/biking/geometry/${regionId}.json`,
      `${JSON.stringify(
        {
          regionId,
          generated: DATE,
          precision: 5,
          note: "No official route-line geometry harvested for this region in this batch.",
          lines: {},
        },
        null,
        1,
      )}\n`,
    );
    writeFileSync(
      `data/biking/curation/${regionId}.json`,
      `${JSON.stringify(
        {
          regionId,
          note: `Official-source harvest survey: ${s.note}`,
          method: sheet.method,
        },
        null,
        1,
      )}\n`,
    );
    results[regionId] = {
      trails: 0,
      withheld: 0,
      areas: 0,
      official: 0,
      mapOnly: 0,
      sourceId,
      sourceType:
        "official trail pages/PDF maps/dataset listed but no accessible route-line feed with named MTB trail lines harvested",
    };
    console.log(regionId, "published 0 (no accessible route-line feed)");
  }

  writeFileSync("data/biking/sources.json", `${JSON.stringify(sources, null, 1)}\n`);
  const done = JSON.parse(readFileSync("data/biking/crawl/ledger.json", "utf8"));
  for (const id of allGood) {
    const meta = queue.regions.find((r) => r.id === id);
    const res = results[id];
    const sourceId = res.sourceId;
    const src = sources[sourceId];
    const scope =
      res.trails > 0
        ? `${src.note} Harvested ${res.trails} official trails with name and route line.`
        : `${src.note} No named MTB trail with an accessible official route line was harvested in this pass; no map-data shapes were added because an official source exists.`;
    access.regions[id] = {
      access: "official",
      source: sourceId,
      sourceType: res.sourceType,
      scope,
    };
    const entry = {
      id,
      region: meta.region,
      country: meta.country,
      extract: meta.extract,
      bbox: meta.bbox,
      batch: DATE,
      finished: DATE,
      access: "official",
      accessScope: scope,
      source: sourceId,
      sourceType: res.sourceType,
      trails: res.trails,
      official: res.official,
      mapOnly: res.mapOnly,
      withheld: res.withheld,
      areas: res.areas,
      note: scope,
    };
    const idx = done.done.findIndex((e) => e.id === id);
    if (idx >= 0) done.done[idx] = entry;
    else done.done.push(entry);
  }
  done.queued = done.queued.filter((e) => !allGood.includes(e.id));
  done.done.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  done.counts = {
    regions: 578,
    done: done.done.length,
    failed: done.failed.length,
    queued: done.queued.length,
    trails: done.done.reduce((s, e) => s + (e.trails || 0), 0),
    official: done.done.reduce((s, e) => s + (e.official || 0), 0),
    mapOnly: done.done.reduce((s, e) => s + (e.mapOnly || 0), 0),
    withheld: done.done.reduce((s, e) => s + (e.withheld || 0), 0),
    areas: done.done.reduce((s, e) => s + (e.areas || 0), 0),
    empty: done.done.filter((e) => (e.trails || 0) === 0).length,
  };
  writeFileSync(
    "data/biking/crawl/ledger.json",
    `${JSON.stringify(done, null, 1)}\n`,
  );
  writeFileSync(
    "data/biking/crawl/access.json",
    `${JSON.stringify(access, null, 1)}\n`,
  );
  console.log("RESULTS", JSON.stringify(results, null, 1));
}

await main();
