/**
 * Record the evidence behind the three empty activity disciplines.
 *
 * Splitboarding and winter mountaineering have no OSM tag elements to
 * reclassify. Guided caving is an experience slot, not a cave-destination
 * class: cave descriptions can mention guided access, but those systems are
 * already counted once in the cave layer and are not separate tour records.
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
      // Published rows only: access flag 0 and audit class 0 (destination)
      // or 1 (other public-access cave).
      if (row[23] !== 0 || (row[22] !== 0 && row[22] !== 1)) continue;
      const id = row[19];
      if (!systems.has(id)) {
        systems.set(id, {
          name: row[0],
          auditClass: row[22] === 0 ? "show-cave" : "public-access-cave",
          guided: false,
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
    systemsMentioningGuidedAccess: guided.length,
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
  zeros: {
    splitboarding: "no source element; not reclassified",
    "winter-mountaineering": "no source element; not reclassified",
    "guided-caving":
      "no separate guided-tour record; cave access notes stay on the cave destination",
  },
};

console.log(JSON.stringify(evidence, null, 2));
