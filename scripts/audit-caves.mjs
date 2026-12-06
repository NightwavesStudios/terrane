/**
 * Audit the existing cave entrance catalogue without deleting source records.
 *
 * Two independent questions are answered for every grouped cave record:
 *
 * 1. Identity: is this a specific, stably identified cave, not a generic name,
 *    a duplicate, a non-cave or an unresolved group? (`cave-audit-rules.mjs`)
 * 2. Access: does any source say the cave is open to the public? (`cave-access-rules.mjs`)
 *
 * A record is public only when both answers are yes. The access evidence is the
 * Wikidata `show cave` class (Q2232001) or explicit visitor text; opening hours,
 * a website or a nearby entrance are not proof. Suppressed records remain in the
 * shards with both codes and their review reason.
 *
 * The script also adds a show cave that Wikidata knows and the OSM extract does
 * not contain (no entrance within 2 km), keyed by a name-and-position hash and
 * carrying its Wikidata item. Show caves 100 m–2 km from an entrance are listed
 * as unresolved rather than merged on a guess.
 *
 * It does not query the live OSM API, check every external link, or claim that
 * a cave is safe. Usage: node scripts/audit-caves.mjs
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AUDIT_CLASSES,
  AUDIT_VERSION,
  applyGuidedCavingClass,
  auditClassForCode,
  classifyCaveGroup,
  isGenericCaveName,
  normalizeAuditName,
  summarizeCaveAudit,
} from "./cave-audit-rules.mjs";
import {
  ACCESS_VERSION,
  applyCaveAccess,
  isNonCaveFeatureName,
  isPublishedAccessCode,
} from "./cave-access-rules.mjs";
import { renderCaveMeta } from "./cave-meta.mjs";

const OUT_DIR = "data/caves";
const META_FILE = "src/data/cavesMeta.ts";
const REPORT_FILE = "data/cave-audit-report.json";
const ACCESS_FILE = "data/cave-access.json";
const BUCKET_COUNT = 32;

const FIELD = {
  name: 0,
  key: 1,
  country: 2,
  lat: 3,
  lon: 4,
  elevationM: 5,
  description: 6,
  altNames: 7,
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
  auditCode: 22,
  accessCode: 23,
  accessReason: 24,
  accessQid: 25,
};

function recordOf(row) {
  return {
    name: row[FIELD.name],
    key: row[FIELD.key],
    country: row[FIELD.country],
    lat: row[FIELD.lat],
    lon: row[FIELD.lon],
    elevationM: row[FIELD.elevationM],
    description: row[FIELD.description],
    altNames: row[FIELD.altNames] ?? [],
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
    systemBuckets: row[FIELD.systemBuckets],
    systemName: row[FIELD.systemName],
    auditCode: row[FIELD.auditCode],
    accessCode: row[FIELD.accessCode],
    accessReason: row[FIELD.accessReason] ?? null,
    accessQid: row[FIELD.accessQid] ?? null,
  };
}

function rowOf(cave) {
  return [
    cave.name,
    cave.key,
    cave.country,
    cave.lat,
    cave.lon,
    cave.elevationM,
    cave.description,
    cave.altNames ?? [],
    cave.website,
    cave.wikipedia,
    cave.wikidata,
    cave.osmType,
    cave.osmId,
    cave.operator,
    cave.openingHours,
    cave.phone,
    cave.address,
    cave.wheelchair,
    cave.capacity,
    cave.systemKey,
    cave.systemBuckets,
    cave.systemName,
    cave.auditCode,
    cave.accessCode,
    cave.accessReason ?? null,
    cave.accessQid ?? null,
  ];
}

function bucketOf(key) {
  if (/^[nwr]\d+$/.test(key)) return Number(key.slice(1)) % BUCKET_COUNT;
  return Number.parseInt(key.slice(1, 9), 16) % BUCKET_COUNT;
}

function directData(cave) {
  return Boolean(
    cave.website ||
      cave.operator ||
      cave.openingHours ||
      cave.phone ||
      cave.address ||
      cave.wheelchair ||
      cave.capacity !== null,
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
    access: system.accessKey,
    spreadKm: Number((system.spreadKm ?? 0).toFixed(2)),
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

  const caves = [];
  for (const file of files) {
    const bucket = JSON.parse(await readFile(path.join(OUT_DIR, file), "utf8"));
    if (!Array.isArray(bucket)) throw new Error(`${file}: not an array`);
    for (const row of bucket) {
      if (!Array.isArray(row) || row.length < 23) {
        throw new Error(`${file}: malformed cave row`);
      }
      caves.push(recordOf(row));
    }
  }

  const snapshot = JSON.parse(await readFile(ACCESS_FILE, "utf8"));
  if (!Array.isArray(snapshot.records)) {
    throw new Error(`${ACCESS_FILE}: no show-cave records`);
  }

  /* A previous pass may have added a Wikidata item that is a park, reserve,
     cemetery or memorial rather than a cave. Those records were generated here,
     not published by the OSM source, so remove them before re-auditing. */
  const showCaveNames = new Map(
    snapshot.records.map((record) => [record.qid, record.name]),
  );
  let dropped = 0;
  for (let index = caves.length - 1; index >= 0; index -= 1) {
    const cave = caves[index];
    if (
      !cave.osmId &&
      cave.wikidata &&
      isNonCaveFeatureName(showCaveNames.get(cave.wikidata) ?? cave.systemName)
    ) {
      caves.splice(index, 1);
      dropped += 1;
    }
  }
  if (dropped) console.log(`Dropped ${dropped} generated non-cave records.`);

  const systemsByKey = new Map();
  for (const cave of caves) {
    if (!cave.systemKey) throw new Error(`${cave.key}: missing system key`);
    const system = systemsByKey.get(cave.systemKey);
    if (system) {
      system.count += 1;
    } else {
      systemsByKey.set(cave.systemKey, {
        key: cave.systemKey,
        name: cave.systemName || cave.name || "Unnamed cave",
        country: cave.country,
        count: 1,
        lat: cave.lat,
        lon: cave.lon,
      });
    }
  }

  const access = applyCaveAccess({
    caves,
    systems: [...systemsByKey.values()],
    snapshot,
    bucketOf,
    allowAdditions: true,
  });
  for (const addition of access.additions) {
    systemsByKey.set(addition.system.key, addition.system);
  }
  for (const system of systemsByKey.values()) {
    if (system.accessCode === undefined) {
      throw new Error(`${system.key}: access was not classified`);
    }
  }

  const bySystem = new Map();
  for (const cave of caves) {
    if (!bySystem.has(cave.systemKey)) bySystem.set(cave.systemKey, []);
    bySystem.get(cave.systemKey).push(cave);
  }

  const coordinateIndex = new Map();
  for (const cave of caves) {
    const coordinate = `${cave.lat.toFixed(5)}|${cave.lon.toFixed(5)}`;
    const group = coordinateIndex.get(coordinate);
    if (group) group.add(cave.systemKey);
    else coordinateIndex.set(coordinate, new Set([cave.systemKey]));
  }

  const identityIndex = new Map();
  for (const [systemKey, group] of bySystem) {
    const first = group[0];
    const identity = `${normalizeAuditName(first.systemName)}|${first.lat.toFixed(6)}|${first.lon.toFixed(6)}`;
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
    const system = systemsByKey.get(systemKey);
    const coordinate = `${first.lat.toFixed(5)}|${first.lon.toFixed(5)}`;
    const coLocated = (coordinateIndex.get(coordinate)?.size ?? 0) > 1;
    const identity = `${normalizeAuditName(first.systemName)}|${first.lat.toFixed(6)}|${first.lon.toFixed(6)}`;
    const duplicate = (identityIndex.get(identity)?.size ?? 0) > 1;
    const result = applyGuidedCavingClass(
      classifyCaveGroup(group, {
        coLocated,
        duplicate,
        showCaveQid: system.showCaveQid,
      }),
      group,
    );
    const audit = auditClassForCode(result.code);
    system.auditCode = result.code;
    system.auditKey = audit.key;
    system.auditLabel = audit.label;
    system.reason = result.reason;
    system.spreadKm = result.spreadKm;
    system.flags = result.flags;
    systems.push(system);

    for (const cave of group) {
      cave.auditCode = result.code;
      cave.auditKey = audit.key;
    }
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

  /* Records that exist only because Wikidata names a show cave the OSM
     extract does not contain. The count is derived from the row fields, so it
     stays the same when the audit is re-run over its own output. */
  const wikidataOnly = systems.filter((system) => {
    const records = bySystem.get(system.key) ?? [];
    return (
      system.accessKey === "open" &&
      records.length > 0 &&
      records.every(
        (cave) =>
          !cave.osmId &&
          cave.wikidata &&
          cave.wikidata === cave.accessQid,
      )
    );
  });
  const showCaveLinked = access.matches.size - wikidataOnly.length;

  const summary = summarizeCaveAudit(caves, systems);
  const countries = new Set(caves.map((cave) => cave.country));
  const named = caves.filter((cave) => cave.name).length;
  const withOsmId = caves.filter(
    (cave) => cave.osmId !== null && cave.osmType !== null,
  ).length;
  const withLinks = caves.filter(
    (cave) =>
      cave.osmId !== null ||
      cave.website ||
      cave.wikipedia ||
      cave.wikidata,
  ).length;
  const direct = caves.filter(directData).length;
  const multiEntrance = systems.filter((system) => system.count > 1).length;

  const buckets = Array.from({ length: BUCKET_COUNT }, () => []);
  for (const cave of caves) {
    const bucket = bucketOf(cave.key);
    if (!Number.isInteger(bucket) || bucket < 0) {
      throw new Error(`${cave.key}: cannot derive a bucket`);
    }
    buckets[bucket].push(rowOf(cave));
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
      count: caves.length,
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
      publishedClasses: summary.publishedClasses,
      access: summary.access,
      accessVersion: ACCESS_VERSION,
      showCaveItems: snapshot.counts?.records ?? snapshot.records.length,
      showCaveLinked,
      showCaveAdded: wikidataOnly.length,
      showCaveUnresolved: access.stats.unresolved,
      showCaveExcludedNonCave: access.stats.excludedNonCave,
      showCaveRenamed: access.stats.renamedSystems,
      accessCheckedAt: snapshot.generatedAt ?? generatedAt,
      auditVersion: AUDIT_VERSION,
      bucketCount: BUCKET_COUNT,
    }),
    "utf8",
  );

  const accessExamples = {
    open: systems
      .filter((system) => system.accessKey === "open")
      .slice(0, 12)
      .map(example),
    closed: systems
      .filter((system) => system.accessKey === "closed")
      .slice(0, 12)
      .map(example),
  };

  const report = {
    generatedAt,
    auditVersion: AUDIT_VERSION,
    accessVersion: ACCESS_VERSION,
    source: "OpenStreetMap via Cave World Map",
    sourceUrl: "https://caveworldmap.com",
    license: "ODbL 1.0",
    accessSource: {
      source: "Wikidata",
      sourceUrl: "https://www.wikidata.org/",
      license: "CC0 1.0",
      item: "Q2232001",
      description:
        "Cave managed by an organization and made accessible to the general public, usually for an entrance fee.",
      checkedAt: snapshot.generatedAt ?? null,
      records: snapshot.records.length,
    },
    raw: {
      entrances: caves.length,
      systems: systems.length,
      countries: countries.size,
      named,
      withOsmId,
      withLinks,
      withDirectData: direct,
      multiEntrance,
    },
    classes: summary.classes,
    access: {
      classes: summary.access,
      publishedClasses: summary.publishedClasses,
      showCaves: {
        records: snapshot.records.length,
        linked: showCaveLinked,
        added: wikidataOnly.length,
        unresolved: access.stats.unresolved,
        excludedNonCave: access.stats.excludedNonCave,
        renamed: access.stats.renamedSystems,
      },
      evidence: access.matches.size
        ? [...access.matches.values()].reduce(
            (counts, match) => {
              counts[match.evidence] = (counts[match.evidence] ?? 0) + 1;
              return counts;
            },
            {},
          )
        : {},
      examples: accessExamples,
      unresolved: access.unresolved
        .slice()
        .sort((left, right) => left.nearestKm - right.nearestKm)
        .slice(0, 40)
        .map((entry) => ({
          qid: entry.qid,
          name: entry.name,
          country: entry.country,
          nearestM: Math.round(entry.nearestKm * 1000),
          nearestSystem: entry.nearestName,
        })),
      additions: wikidataOnly.slice(0, 80).map((system) => ({
        key: system.key,
        name: system.name,
        country: system.country,
        qid: (bySystem.get(system.key) ?? [])[0]?.wikidata ?? null,
      })),
    },
    published: {
      systems: summary.publishedSystems,
      entrances: summary.publishedEntrances,
      countries: summary.publishedCountries,
    },
    suppressed: {
      systems: systems.length - summary.publishedSystems,
      entrances: caves.length - summary.publishedEntrances,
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
      "The OSM extract has no access, protection or closure fields, and opening_hours, wheelchair and website tags are not treated as access evidence.",
      "Public access is derived from Wikidata's show-cave class and explicit source text; it is not a current opening-hours check, a booking or a field visit.",
      "A show cave is matched by Wikidata item, by a name or alias within 2 km, or by an entrance within 100 m. Show caves 100 m–2 km from an entrance are listed as unresolved rather than merged on a guess.",
      "Suppressed records remain in the shards, so the raw catalogue still includes wild caves; only access-open, identity-admitted records load publicly.",
      "The classification is automated evidence triage, not a human field verification or a safety claim.",
    ],
  };
  await writeFile(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  const count = (key) =>
    `${summary.classes[key].systems.toLocaleString("en-US")} systems / ${summary.classes[key].entrances.toLocaleString("en-US")} entrances`;
  console.log(`Audited ${caves.length.toLocaleString("en-US")} entrances in ${systems.length.toLocaleString("en-US")} cave records.`);
  for (const entry of AUDIT_CLASSES) {
    console.log(`  ${entry.key}: ${count(entry.key)}`);
  }
  console.log(
    `Access: ${summary.access.open.systems.toLocaleString("en-US")} open, ${summary.access.unknown.systems.toLocaleString("en-US")} unknown, ${summary.access.closed.systems.toLocaleString("en-US")} closed.`,
  );
  console.log(
    `Show caves: ${showCaveLinked} linked, ${wikidataOnly.length} added from Wikidata, ${access.stats.unresolved} unresolved, ${access.stats.excludedNonCave} non-cave items excluded.`,
  );
  console.log(
    `Published ${summary.publishedSystems.toLocaleString("en-US")} systems and ${summary.publishedEntrances.toLocaleString("en-US")} entrances across ${summary.publishedCountries} countries.`,
  );
  console.log(`Wrote ${REPORT_FILE} and ${META_FILE}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
