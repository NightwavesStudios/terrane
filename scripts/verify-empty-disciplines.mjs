/**
 * Record the evidence behind the two empty activity disciplines and the
 * guided-caving classification.
 *
 * Splitboarding and winter mountaineering have no OSM tag elements to
 * reclassify. Guided caving is a cave-destination class: four published cave
 * systems whose source text names an established guided visit are classified
 * as guided_caving and counted once in that primary caving discipline.
 *
 * Usage:
 *   node scripts/verify-empty-disciplines.mjs
 *
 * The Taginfo counts are live; the repository checks read the published data
 * on disk. Nothing here writes or publishes a record.
 */
import { readFile, readdir } from "node:fs/promises";

const TAGINFO = "https://taginfo.openstreetmap.org/api/4/tag/stats";
const TAGS = [
  ["sport", "splitboarding"],
  ["sport", "winter_mountaineering"],
  ["route", "winter_hiking"],
  ["route", "winterwalks"],
  ["sport", "caving"],
];

async function tagCount(key, value) {
  const url = `${TAGINFO}?key=${encodeURIComponent(key)}&value=${encodeURIComponent(value)}`;
  const response = await fetch(url, {
    headers: {
      "user-agent": "Terrane/0.1 empty-discipline verification",
      accept: "application/json",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`Taginfo ${key}=${value} returned HTTP ${response.status}`);
  }
  const payload = await response.json();
  const all = payload.data?.find((row) => row.type === "all");
  if (!all) {
    throw new Error(`Taginfo ${key}=${value} returned no all count`);
  }
  return all.count;
}

async function caveSystems() {
  const files = (await readdir("data/caves")).filter((file) =>
    /^\d+\.json$/.test(file),
  );
  const systems = new Map();
  for (const file of files) {
    const rows = JSON.parse(await readFile(`data/caves/${file}`, "utf8"));
    for (const row of rows) {
      // Published rows only: access flag 0 and audit class 0 (destination),
      // 1 (other public-access cave) or 6 (guided caving).
      if (row[23] !== 0 || ![0, 1, 6].includes(row[22])) continue;
      const id = row[19];
      if (!systems.has(id)) {
        systems.set(id, {
          name: row[0],
          auditClass:
            row[22] === 0
              ? "show-cave"
              : row[22] === 6
                ? "guided-caving"
                : "public-access-cave",
          guided: row[22] === 6,
        });
      }
      if (/\bguided\b/i.test(row[6] ?? "")) {
        systems.get(id).guided = true;
      }
    }
  }
  const guided = [...systems.values()].filter((system) => system.guided);
  return {
    publishedSystems: systems.size,
    guidedCavingSystems: guided.length,
    guidedSystems: guided.map((system) => ({
      name: system.name,
      auditClass: system.auditClass,
    })),
  };
}

async function activityCaving() {
  const [curated, generated, meta] = await Promise.all([
    readFile("data/activity-places.json", "utf8").then(JSON.parse),
    readFile("data/activity-osm-places.json", "utf8").then(JSON.parse),
    readFile("data/activity-meta.json", "utf8").then(JSON.parse),
  ]);
  const places = [...(curated.places ?? []), ...(generated.places ?? [])];
  return {
    publishedActivityPlaces: meta.count,
    checkedSourceRecords: places.length,
    placesWithCavingActivity: places.filter((place) =>
      (place.activities ?? []).some(
        (activity) => activity === "caving" || activity === "guided-caving",
      ),
    ).length,
  };
}

const tags = {};
for (const [key, value] of TAGS) {
  tags[`${key}=${value}`] = await tagCount(key, value);
}

const evidence = {
  checkedAt: new Date().toISOString().slice(0, 10),
  source: TAGINFO,
  tags,
  caveCatalogue: await caveSystems(),
  activityCatalogue: await activityCaving(),
  guidedCaving: {
    decision:
      "The four published systems whose source text names a guided visit are classified as guided_caving, each in exactly one primary caving discipline.",
  },
  zeros: {
    splitboarding: zeroClaim("sport=splitboarding"),
    "winter-mountaineering": zeroClaim("sport=winter_mountaineering"),
  },
};

function zeroClaim(tag) {
  const count = tags[tag] ?? 0;
  return count === 0
    ? "no source element; not reclassified"
    : `${count} source element(s); the empty-discipline claim needs review`;
}

console.log(JSON.stringify(evidence, null, 2));

const staleZeros = Object.entries(evidence.zeros).filter(([, value]) =>
  value.includes("needs review"),
);
if (staleZeros.length) {
  console.error(
    `Empty-discipline evidence is stale: ${staleZeros
      .map(([name, value]) => `${name} (${value})`)
      .join(", ")}.`,
  );
  process.exitCode = 1;
}
