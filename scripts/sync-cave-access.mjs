/**
 * Snapshot the cave items Wikidata classifies as show caves.
 *
 * `show cave` (Q2232001) is a cave "managed by an organization and made
 * accessible to the general public, usually for an entrance fee". It is the
 * one source field in this project that states public access, so it is stored
 * separately from the OSM entrance catalogue rather than guessed from
 * opening_hours (which is often `24/7` on a wild cave) or a website.
 *
 * The audit matches these items to OSM entrances by Wikidata id, by a label or
 * alias within 2 km, or by an entrance within 100 m. A show cave with no OSM
 * entrance within 2 km is added as its own record, keyed by a name-and-position
 * hash and carrying its Wikidata item.
 *
 * Usage:
 *   node scripts/sync-cave-access.mjs
 *
 * Output: data/cave-access.json (committed, deterministic, CC0 1.0).
 */
import { writeFile } from "node:fs/promises";
import process from "node:process";

const OUTPUT = "data/cave-access.json";
const SHOW_CAVE_QID = "Q2232001";
const SPARQL = "https://query.wikidata.org/sparql";
const USER_AGENT =
  "TerraneCaveAccess/1.0 (cave access audit; https://github.com/NightwavesStudios/terrane)";
const MIN_EXPECTED = 400;

const LANGUAGE_FALLBACK =
  "en,de,fr,es,it,pt,ru,bg,sl,hr,sk,cs,pl,tr,el,ka,uk,ro,hu,nl,sv,no,da,fi,is,ja,zh,vi,th,id,ms,fa,ar,he,ko,ca,eu,gl,cy,ga,lt,lv,et,sq,mk,sr,bs,be,hy,az,kk,uz,hi,bn,ta,te,ml,kn,mr,ne,si,my,km,lo,mn,sw,af";

const QUERY = `SELECT ?item ?itemLabel ?coord ?countryLabel ?article ?label ?alias WHERE {
  ?item wdt:P31 wd:${SHOW_CAVE_QID} .
  OPTIONAL { ?item wdt:P625 ?coord . }
  OPTIONAL { ?item wdt:P17 ?country . }
  OPTIONAL {
    ?article schema:about ?item ;
      schema:isPartOf <https://en.wikipedia.org/> .
  }
  OPTIONAL { ?item rdfs:label ?label . }
  OPTIONAL { ?item skos:altLabel ?alias . }
  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "${LANGUAGE_FALLBACK}".
  }
}`;

function parsePoint(value) {
  const match = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(value ?? "");
  if (!match) return null;
  const lon = Number(match[1]);
  const lat = Number(match[2]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  return { lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5 };
}

function qidOf(value) {
  return String(value ?? "").split("/").pop() ?? "";
}

async function fetchRows() {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(SPARQL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/sparql-results+json",
          "User-Agent": USER_AGENT,
        },
        body: new URLSearchParams({ query: QUERY }).toString(),
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        throw new Error(`SPARQL returned HTTP ${response.status}`);
      }
      const payload = await response.json();
      const rows = payload.results?.bindings;
      if (!Array.isArray(rows)) throw new Error("SPARQL response has no bindings");
      return rows;
    } catch (error) {
      lastError = error;
      const wait = attempt * 3_000;
      console.warn(
        `Wikidata access query failed (attempt ${attempt}/4): ${error.message}. Retrying in ${wait / 1000}s.`,
      );
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw lastError;
}

async function main() {
  const rows = await fetchRows();
  console.log(`SPARQL rows: ${rows.length}.`);

  const items = new Map();
  for (const row of rows) {
    const qid = qidOf(row.item?.value);
    if (!/^Q\d+$/.test(qid)) continue;
    let item = items.get(qid);
    if (!item) {
      item = {
        qid,
        name: "",
        country: "",
        lat: null,
        lon: null,
        article: null,
        names: new Set(),
      };
      items.set(qid, item);
    }
    if (!item.name && row.itemLabel?.value) item.name = row.itemLabel.value.trim();
    if (!item.country && row.countryLabel?.value) {
      item.country = row.countryLabel.value.trim();
    }
    if (item.lat === null && row.coord?.value) {
      const point = parsePoint(row.coord.value);
      if (point) {
        item.lat = point.lat;
        item.lon = point.lon;
      }
    }
    if (!item.article && row.article?.value) {
      item.article = decodeURIComponent(
        row.article.value.split("/wiki/")[1] ?? "",
      ).replace(/_/g, " ");
    }
    for (const value of [row.label?.value, row.alias?.value]) {
      const text = value?.trim();
      if (text && text.length <= 160) item.names.add(text);
    }
  }

  const records = [...items.values()]
    .map((item) => {
      const names = [...item.names]
        .filter((name) => name.toLowerCase() !== item.name.toLowerCase())
        .sort((left, right) => left.localeCompare(right))
        .slice(0, 16);
      return {
        qid: item.qid,
        name: item.name || names[0] || "",
        country: item.country,
        lat: item.lat,
        lon: item.lon,
        article: item.article,
        names,
      };
    })
    .filter((record) => record.name && record.lat !== null && record.country)
    .sort((left, right) => left.qid.localeCompare(right.qid));

  if (records.length < MIN_EXPECTED) {
    throw new Error(
      `Only ${records.length} show caves were returned; refusing to replace the access snapshot (minimum ${MIN_EXPECTED}).`,
    );
  }

  const withCoordinate = records.filter((record) => record.lat !== null).length;
  const generatedAt = new Date().toISOString().slice(0, 10);
  await writeFile(
    OUTPUT,
    `${JSON.stringify(
      {
        generatedAt,
        source: "Wikidata",
        sourceUrl: "https://www.wikidata.org/",
        license: "CC0 1.0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
        query: {
          item: SHOW_CAVE_QID,
          statement: "P31 (instance of) = show cave",
          description:
            "Cave managed by an organization and made accessible to the general public, usually for an entrance fee.",
          endpoint: SPARQL,
        },
        counts: {
          items: items.size,
          records: records.length,
          withCoordinate,
        },
        records,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    `Wrote ${OUTPUT}: ${records.length} show caves (${withCoordinate} with a coordinate) from ${items.size} items.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
