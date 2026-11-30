/**
 * Audit the existing cave entrance catalogue without deleting source records.
 *
 * The script classifies every grouped cave record deterministically, writes the
 * audit code into each entrance row (field 22), regenerates the metadata and
 * writes a report with counts, examples, grouping problems and limitations.
 *
 * It does not publish a new cave, query the live OSM API, check every external
 * link, or claim that a cave is accessible or safe. Suppressed records remain
 * in the shards for later review.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AUDIT_CLASSES,
  AUDIT_VERSION,
  auditClassForCode,
  classifyCaveGroup,
  isGenericCaveName,
  normalizeAuditName,
  summarizeCaveAudit,
} from "./cave-audit-rules.mjs";
import { renderCaveMeta } from "./cave-meta.mjs";

const OUT_DIR = "data/caves";
const META_FILE = "src/data/cavesMeta.ts";
const REPORT_FILE = "data/cave-audit-report.json";
const BUCKET_COUNT = 32;

const FIELD = {
  name: 0,
  key: 1,
  country: 2,
  lat: 3,
  lon: 4,
  description: 6,
  website: 8,
  wikipedia: 9,
  wikidata: 10,
  osmType: 11,
  osmId: 12,
  operator: 13,
  openingHours: 14,
  phone: 15,
  address: 16,
  wheelchair: 17,
  capacity: 18,
  systemKey: 19,
  systemBuckets: 20,
  systemName: 21,
};

function recordOf(row) {
  return {
    name: row[FIELD.name],
    key: row[FIELD.key],
    country: row[FIELD.country],
    lat: row[FIELD.lat],
    lon: row[FIELD.lon],
    description: row[FIELD.description],
    website: row[FIELD.website],
    wikipedia: row[FIELD.wikipedia],
    wikidata: row[FIELD.wikidata],
    osmType: row[FIELD.osmType],
    osmId: row[FIELD.osmId],
    operator: row[FIELD.operator],
    openingHours: row[FIELD.openingHours],
    phone: row[FIELD.phone],
    address: row[FIELD.address],
    wheelchair: row[FIELD.wheelchair],
    capacity: row[FIELD.capacity],
    systemKey: row[FIELD.systemKey],
    systemName: row[FIELD.systemName],
  };
}

function bucketOf(key) {
  if (/^[nwr]\d+$/.test(key)) return Number(key.slice(1)) % BUCKET_COUNT;
  return Number.parseInt(key.slice(1, 9), 16) % BUCKET_COUNT;
}

function directData(row) {
  return Boolean(
    row[FIELD.website] ||
      row[FIELD.operator] ||
      row[FIELD.openingHours] ||
      row[FIELD.phone] ||
      row[FIELD.address] ||
      row[FIELD.wheelchair] ||
      row[FIELD.capacity] !== null,
  );
}

function example(system) {
  return {
    systemKey: system.key,
    name: system.name,
    country: system.country,
    entrances: system.count,
    reason: system.reason,
    classification: system.auditKey,
    spreadKm: Number(system.spreadKm.toFixed(2)),
  };
}

function addProblem(problems, key, system, detail = {}) {
  if (!problems[key]) {
    problems[key] = { systems: 0, entrances: 0, examples: [] };
  }
  problems[key].systems += 1;
  problems[key].entrances += system.count;
  if (problems[key].examples.length < 8) {
    problems[key].examples.push({ ...example(system), ...detail });
  }
}

async function main() {
  const files = (await readdir(OUT_DIR))
    .filter((file) => /^\d+\.json$/.test(file))
    .sort((left, right) => Number(left) - Number(right));
  if (files.length !== BUCKET_COUNT) {
    throw new Error(
      `${OUT_DIR} holds ${files.length} buckets; expected ${BUCKET_COUNT}.`,
    );
  }

  const rows = [];
  for (const file of files) {
    const bucket = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8"));
    if (!Array.isArray(bucket)) throw new Error(`${file}: not an array`);
    for (const row of bucket) {
      if (!Array.isArray(row) || row.length < 22) {
        throw new Error(`${file}: malformed cave row`);
      }
      rows.push(row);
    }
  }

  const bySystem = new Map();
  for (const row of rows) {
    const key = row[FIELD.systemKey];
    if (!key) throw new Error(`${row[FIELD.key]}: missing system key`);
    const group = bySystem.get(key);
    if (group) group.push(row);
    else bySystem.set(key, [row]);
  }

  const coordinateIndex = new Map();
  for (const row of rows) {
    const coordinate = `${row[FIELD.lat].toFixed(5)}|${row[FIELD.lon].toFixed(5)}`;
    const group = coordinateIndex.get(coordinate);
    if (group) group.add(row[FIELD.systemKey]);
    else coordinateIndex.set(coordinate, new Set([row[FIELD.systemKey]]));
  }

  const identityIndex = new Map();
  for (const [systemKey, group] of bySystem) {
    const first = group[0];
    const identity = `${normalizeAuditName(first[FIELD.systemName])}|${first[FIELD.lat].toFixed(6)}|${first[FIELD.lon].toFixed(6)}`;
    const existing = identityIndex.get(identity);
    if (existing) existing.add(systemKey);
    else identityIndex.set(identity, new Set([systemKey]));
  }

  const systems = [];
  const problems = {};
  const examples = Object.fromEntries(
    AUDIT_CLASSES.map((entry) => [entry.key, []]),
  );
  const nameOnlyLong = [];
  const sharedReferenceLong = [];

  for (const [systemKey, group] of bySystem) {
    const first = group[0];
    const coordinate = `${first[FIELD.lat].toFixed(5)}|${first[FIELD.lon].toFixed(5)}`;
    const coLocated = (coordinateIndex.get(coordinate)?.size ?? 0) > 1;
    const identity = `${normalizeAuditName(first[FIELD.systemName])}|${first[FIELD.lat].toFixed(6)}|${first[FIELD.lon].toFixed(6)}`;
    const duplicate = (identityIndex.get(identity)?.size ?? 0) > 1;
    const result = classifyCaveGroup(group.map(recordOf), {
      coLocated,
      duplicate,
    });
    const audit = auditClassForCode(result.code);
    const system = {
      key: systemKey,
      name: first[FIELD.systemName],
      country: first[FIELD.country],
      count: group.length,
      lat: first[FIELD.lat],
      lon: first[FIELD.lon],
      auditCode: result.code,
      auditKey: audit.key,
      auditLabel: audit.label,
      reason: result.reason,
      spreadKm: result.spreadKm,
      flags: result.flags,
    };
    systems.push(system);

    for (const row of group) row[22] = result.code;
    if (examples[audit.key].length < 5) examples[audit.key].push(example(system));

    if (
      result.reason === "No usable cave name." ||
      result.reason === "No usable cave name"
    ) {
      addProblem(problems, "unnamed", system);
    } else if (isGenericCaveName(system.name)) {
      addProblem(problems, "generic", system);
    } else if (/mine|quarry|tunnel|gallery|artificial|not a cave/i.test(result.reason)) {
      addProblem(problems, "nonCave", system);
    }
    if (audit.key === "needs_review") {
      if (result.reason.startsWith("No OSM")) {
        addProblem(problems, "noStableIdentity", system);
      } else if (result.reason.startsWith("Name-only")) {
        addProblem(problems, "uncertainGrouping", system);
      } else if (result.reason.startsWith("Grouped entrances span")) {
        addProblem(problems, "wideGrouping", system);
      } else if (result.reason.startsWith("Shares")) {
        addProblem(problems, "coLocated", system);
      }
    }
    if (audit.key === "sensitive") addProblem(problems, "sensitive", system);
    if (audit.key === "duplicate") addProblem(problems, "duplicate", system);

    if (result.flags.nameOnlyGroup && result.spreadKm > 2) {
      nameOnlyLong.push(example(system));
    }
    if (result.flags.sharedReference && result.spreadKm > 2) {
      sharedReferenceLong.push(example(system));
    }
  }

  nameOnlyLong.sort((left, right) => right.spreadKm - left.spreadKm);
  sharedReferenceLong.sort((left, right) => right.spreadKm - left.spreadKm);

  const summary = summarizeCaveAudit(
    rows.map((row) => ({
      systemKey: row[FIELD.systemKey],
      country: row[FIELD.country],
      auditCode: row[22],
    })),
    systems,
  );
  const countries = new Set(rows.map((row) => row[FIELD.country]));
  const named = rows.filter((row) => row[FIELD.name]).length;
  const withOsmId = rows.filter(
    (row) => row[FIELD.osmId] !== null && row[FIELD.osmType] !== null,
  ).length;
  const withLinks = rows.filter(
    (row) =>
      row[FIELD.osmId] !== null ||
      row[FIELD.website] ||
      row[FIELD.wikipedia] ||
      row[FIELD.wikidata],
  ).length;
  const direct = rows.filter(directData).length;
  const multiEntrance = systems.filter((system) => system.count > 1).length;

  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const row of rows) {
    const bucket = bucketOf(row[FIELD.key]);
    if (!Number.isInteger(bucket) || bucket < 0) {
      throw new Error(`${row[FIELD.key]}: cannot derive a bucket`);
    }
    buckets[bucket].push(row.slice(0, 23));
  }

  for (let index = 0; index < buckets.length; index += 1) {
    const body =
      "[\n" +
      buckets[index].map((row) => JSON.stringify(row)).join(",\n") +
      (buckets[index].length ? "\n" : "") +
      "]\n";
    await writeFile(path.join(OUT_DIR, `${index}.json`), body, "utf8");
  }

  const generatedAt = new Date().toISOString().slice(0, 10);
  await writeFile(
    META_FILE,
    renderCaveMeta({
      generatedAt,
      count: rows.length,
      named,
      countries: countries.size,
      withOsmId,
      withLinks,
      systems: systems.length,
      multiEntrance,
      withDirectData: direct,
      publishedEntrances: summary.publishedEntrances,
      publishedSystems: summary.publishedSystems,
      publishedCountries: summary.publishedCountries,
      classes: summary.classes,
      auditVersion: AUDIT_VERSION,
      bucketCount: BUCKET_COUNT,
    }),
    "utf8",
  );

  const report = {
    generatedAt,
    auditVersion: AUDIT_VERSION,
    source: "OpenStreetMap via Cave World Map",
    sourceUrl: "https://caveworldmap.com",
    license: "ODbL 1.0",
    raw: {
      entrances: rows.length,
      systems: systems.length,
      countries: countries.size,
      named,
      withOsmId,
      withLinks,
      withDirectData: direct,
      multiEntrance,
    },
    classes: summary.classes,
    published: {
      systems: summary.publishedSystems,
      entrances: summary.publishedEntrances,
      countries: summary.publishedCountries,
    },
    suppressed: {
      systems: systems.length - summary.publishedSystems,
      entrances: rows.length - summary.publishedEntrances,
    },
    examples,
    problems,
    grouping: {
      nameOnlyOver2km: nameOnlyLong.slice(0, 20),
      nameOnlyOver2kmCount: nameOnlyLong.length,
      sharedReferenceOver2km: sharedReferenceLong.slice(0, 20),
      sharedReferenceOver2kmCount: sharedReferenceLong.length,
    },
    limitations: [
      "OSM element existence was not re-queried against the live API; ids and facts are from the monthly Cave World Map extract.",
      "External links were checked for URL form by the sync, not fetched or verified for content or breakage.",
      "The extract has no access, protection or closure fields, so sensitivity is classified only from explicit source text.",
      "Multiple links on one record are not independent confirmations; the source is largely one OSM element per entrance.",
      "Cave World Map core records without an OSM id or external reference are suppressed as needing review.",
      "The classification is automated evidence triage, not a human field verification or a safety/access claim.",
    ],
  };
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const count = (key) =>
    `${summary.classes[key].systems.toLocaleString("en-US")} systems / ${summary.classes[key].entrances.toLocaleString("en-US")} entrances`;
  console.log(`Audited ${rows.length.toLocaleString("en-US")} entrances in ${systems.length.toLocaleString("en-US")} cave records.`);
  for (const entry of AUDIT_CLASSES) {
    console.log(`  ${entry.key}: ${count(entry.key)}`);
  }
  console.log(
    `Published ${summary.publishedSystems.toLocaleString("en-US")} systems and ${summary.publishedEntrances.toLocaleString("en-US")} entrances across ${summary.publishedCountries} countries.`,
  );
  console.log(`Wrote ${REPORT_FILE} and ${META_FILE}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
