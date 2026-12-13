#!/usr/bin/env node
/**
 * Caving data gate.
 *
 * The caving catalogue is small and every record is meant to be checkable by
 * hand. This gate makes that mechanical:
 *
 *   - a record must carry every field the caving specification lists;
 *   - only a VERIFIED record may publish, and a published record must have a
 *     resolved coordinate and at least one visitor experience;
 *   - every published field must name a source, and every source must carry an
 *     https URL and a retrieval date;
 *   - one cave is one record: no duplicate id, slug, name-and-country pair, and
 *     no second record of the same name at the same place;
 *   - the counts in `meta.json` must describe the records that exist.
 *
 * The rules live in `validateCaving`, free of the filesystem, so the test suite
 * checks the same function the build runs.
 *
 * Usage:
 *   npm run validate:caving
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

export const CATALOG_FILE = "data/caving/caves.json";
export const META_FILE = "data/caving/meta.json";

export const REQUIRED_FIELDS = [
  "name",
  "country",
  "region",
  "caveType",
  "activities",
  "description",
  "website",
  "operator",
  "accessStatus",
  "accessEvidence",
  "verification",
  "lastVerified",
  "locationDisclosure",
];

export const ACTIVITIES = ["show-cave", "guided-cave"];
export const VERIFICATIONS = ["VERIFIED", "NEEDS REVIEW", "QUARANTINED", "CLOSED"];
export const EXPERIENCE_ACCESS = ["guided", "self-guided"];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SOURCE_URL = /^https?:\/\/[^\s]+$/;

function nameKey(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function filled(value) {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined;
}

function coordOk(coordinates) {
  if (!coordinates || typeof coordinates !== "object") return false;
  const { lat, lon } = coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  return !(lat === 0 && lon === 0);
}

/**
 * Every rule, as a list of named checks. `detail` says what failed, with the
 * record id, so a failure names the record to fix.
 */
export function validateCaving(catalog, meta) {
  const checks = [];
  const check = (name, ok, detail = "") => checks.push({ name, ok: Boolean(ok), detail });

  const caves = Array.isArray(catalog?.caves) ? catalog.caves : [];
  const sources = catalog?.sources ?? {};

  check("the catalogue has records", caves.length > 0, `${caves.length} records`);
  check("the catalogue declares its generation date", ISO_DATE.test(catalog?.generated ?? ""), catalog?.generated ?? "missing");

  /* ── sources ───────────────────────────────────────────────────────────── */
  const badSource = Object.entries(sources).filter(
    ([, entry]) => !entry || !SOURCE_URL.test(entry.url ?? "") || !ISO_DATE.test(entry.retrieved ?? ""),
  );
  check(
    "every source has a URL and a retrieval date",
    badSource.length === 0,
    badSource.map(([id]) => id).join(", ") || `${Object.keys(sources).length} sources`,
  );
  check(
    "every source names its publisher",
    Object.values(sources).every((entry) => filled(entry?.publisher)),
    "publisher missing",
  );

  /* ── identity and required fields ──────────────────────────────────────── */
  const ids = new Set();
  const slugs = new Set();
  const duplicateIds = [];
  const duplicateSlugs = [];
  const missingFields = [];
  for (const cave of caves) {
    if (ids.has(cave.id)) duplicateIds.push(cave.id);
    if (slugs.has(cave.slug)) duplicateSlugs.push(cave.slug);
    ids.add(cave.id);
    slugs.add(cave.slug);
    if (!filled(cave.id) || !filled(cave.slug)) missingFields.push(`${cave.name ?? "?"}: id`);
    for (const field of REQUIRED_FIELDS) {
      if (!filled(cave[field])) missingFields.push(`${cave.id ?? "?"}: ${field}`);
    }
    if (cave.published && !coordOk(cave.coordinates)) {
      missingFields.push(`${cave.id}: coordinates`);
    }
  }
  check("record ids are unique", duplicateIds.length === 0, duplicateIds.join(", ") || `${ids.size} ids`);
  check("slugs are unique", duplicateSlugs.length === 0, duplicateSlugs.join(", ") || `${slugs.size} slugs`);
  check(
    "every record carries its required fields",
    missingFields.length === 0,
    missingFields.slice(0, 8).join(", ") || `${REQUIRED_FIELDS.length} fields`,
  );

  /* ── verification and publication ──────────────────────────────────────── */
  const unknownStatus = caves.filter((cave) => !VERIFICATIONS.includes(cave.verification));
  check(
    "every record names a known verification status",
    unknownStatus.length === 0,
    unknownStatus.map((cave) => cave.id).join(", ") || VERIFICATIONS.join(", "),
  );

  const wrongPublication = caves.filter(
    (cave) => (cave.verification === "VERIFIED") !== (cave.published === true),
  );
  check(
    "only a VERIFIED record is published",
    wrongPublication.length === 0,
    wrongPublication.map((cave) => `${cave.id} (${cave.verification})`).join(", ") || "ok",
  );

  const published = caves.filter((cave) => cave.published === true);
  check(
    "a published cave has a visitor experience",
    published.every((cave) => Array.isArray(cave.experiences) && cave.experiences.length > 0),
    published.filter((cave) => !cave.experiences?.length).map((cave) => cave.id).join(", ") || "ok",
  );
  check(
    "a published cave has an approved location",
    published.every((cave) => cave.locationDisclosure === "approved"),
    published.filter((cave) => cave.locationDisclosure !== "approved").map((cave) => cave.id).join(", ") || "ok",
  );

  /* ── field sources ────────────────────────────────────────────────────── */
  const missingFieldSource = [];
  const unknownFieldSource = [];
  const namedFields = new Set([...REQUIRED_FIELDS, "coordinates"]);
  for (const cave of caves) {
    const map = cave.fieldSources ?? {};
    for (const field of REQUIRED_FIELDS) {
      if (!filled(map[field])) missingFieldSource.push(`${cave.id}: ${field}`);
    }
    if (cave.coordinates && !filled(map.coordinates)) {
      missingFieldSource.push(`${cave.id}: coordinates`);
    }
    for (const [field, sourceId] of Object.entries(map)) {
      if (!namedFields.has(field)) unknownFieldSource.push(`${cave.id}: ${field}`);
      if (!sources[sourceId]) unknownFieldSource.push(`${cave.id}: ${field} -> ${sourceId}`);
    }
    for (const sourceId of cave.sources ?? []) {
      if (!sources[sourceId]) unknownFieldSource.push(`${cave.id} -> ${sourceId}`);
    }
  }
  check(
    "every published field names a source",
    missingFieldSource.length === 0,
    missingFieldSource.slice(0, 8).join(", ") || `${caves.length} records`,
  );
  check(
    "every field source is in the registry",
    unknownFieldSource.length === 0,
    unknownFieldSource.slice(0, 8).join(", ") || "ok",
  );

  /* ── activity classification ──────────────────────────────────────────── */
  const badActivities = caves.filter(
    (cave) =>
      !Array.isArray(cave.activities) ||
      cave.activities.length === 0 ||
      cave.activities.some((id) => !ACTIVITIES.includes(id)),
  );
  check(
    "every record names a known activity",
    badActivities.length === 0,
    badActivities.map((cave) => cave.id).join(", ") || ACTIVITIES.join(", "),
  );
  const duplicatedActivity = caves.filter(
    (cave) => Array.isArray(cave.activities) && new Set(cave.activities).size !== cave.activities.length,
  );
  check("no record repeats an activity", duplicatedActivity.length === 0, "ok");

  /* ── experiences ──────────────────────────────────────────────────────── */
  const experienceProblems = [];
  const seenExperience = new Set();
  for (const cave of caves) {
    for (const experience of cave.experiences ?? []) {
      const label = `${cave.id}: ${experience.name ?? "?"}`;
      if (seenExperience.has(experience.id)) experienceProblems.push(`${label}: duplicate id`);
      seenExperience.add(experience.id);
      if (!filled(experience.name)) experienceProblems.push(`${label}: name`);
      if (!filled(experience.operator)) experienceProblems.push(`${label}: operator`);
      if (!EXPERIENCE_ACCESS.includes(experience.access)) experienceProblems.push(`${label}: access`);
      if (!SOURCE_URL.test(experience.url ?? "")) experienceProblems.push(`${label}: url`);
      if (!sources[experience.source?.id]) experienceProblems.push(`${label}: source`);
      if (!ISO_DATE.test(experience.source?.retrieved ?? "")) {
        experienceProblems.push(`${label}: retrieval date`);
      }
      if (hasValue(experience, "durationMin")) {
        if (!Number.isFinite(experience.durationMin) || experience.durationMin <= 0) {
          experienceProblems.push(`${label}: duration`);
        }
      }
    }
  }
  function hasValue(experience, key) {
    return experience[key] !== undefined && experience[key] !== null;
  }
  check(
    "every visitor experience is complete",
    experienceProblems.length === 0,
    experienceProblems.slice(0, 8).join(", ") || "ok",
  );

  /* ── coordinates ──────────────────────────────────────────────────────── */
  const badCoordinates = caves.filter(
    (cave) => cave.coordinates && (!coordOk(cave.coordinates) || !sources[cave.coordinates.source?.id]),
  );
  check(
    "every coordinate is real and sourced",
    badCoordinates.length === 0,
    badCoordinates.map((cave) => cave.id).join(", ") || "ok",
  );

  /* ── one cave, one record ─────────────────────────────────────────────── */
  const pairs = new Map();
  const grid = new Map();
  const duplicates = [];
  const placed = [];
  for (const cave of caves) {
    const pair = `${nameKey(cave.name)}|${nameKey(cave.country)}`;
    if (pairs.has(pair)) duplicates.push(`${cave.name} (${cave.country})`);
    pairs.set(pair, cave.id);
    if (!cave.published || !coordOk(cave.coordinates)) continue;
    const cell = `${nameKey(cave.name)}|${nameKey(cave.country)}|${Math.round(cave.coordinates.lat * 200)}|${Math.round(cave.coordinates.lon * 200)}`;
    if (grid.has(cell)) duplicates.push(`${cave.name} twice at one place`);
    grid.set(cell, cave.id);
    placed.push(cave);
  }
  /* A cave entered twice under two names, one of them translated, keeps the
     same place point and at least one long word of the name. Two different
     caves in one park share the point but not a name word, so they pass. */
  const longWords = (cave) =>
    new Set(nameKey(cave.name).split(" ").filter((word) => word.length >= 5));
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      const a = placed[i];
      const b = placed[j];
      if (nameKey(a.country) !== nameKey(b.country)) continue;
      const metres =
        Math.hypot(a.coordinates.lat - b.coordinates.lat, a.coordinates.lon - b.coordinates.lon) *
        111320;
      if (metres > 150) continue;
      const shared = [...longWords(a)].filter((word) => longWords(b).has(word));
      if (shared.length > 0) {
        duplicates.push(`${a.name} and ${b.name} share a place and the word "${shared[0]}"`);
      }
    }
  }
  check(
    "no cave is recorded twice",
    duplicates.length === 0,
    duplicates.join(", ") || `${caves.length} caves`,
  );

  /* ── counts ───────────────────────────────────────────────────────────── */
  const counts = Object.fromEntries(VERIFICATIONS.map((status) => [status, 0]));
  for (const cave of caves) {
    if (cave.verification in counts) counts[cave.verification] += 1;
  }
  check(
    "the published count is the number of VERIFIED records",
    meta?.published === published.length,
    `${meta?.published}/${published.length}`,
  );
  check(
    "the verification counts match the records",
    VERIFICATIONS.every((status) => meta?.verification?.[status] === counts[status]),
    JSON.stringify(counts),
  );
  check(
    "the country totals sum to the published count",
    (meta?.countryCoverage ?? []).reduce((total, row) => total + row.published, 0) === published.length,
    `${(meta?.countryCoverage ?? []).reduce((total, row) => total + row.published, 0)}/${published.length}`,
  );
  const metaCountries = new Set((meta?.countryCoverage ?? []).map((row) => row.country));
  check(
    "every published country is in the coverage table",
    published.every((cave) => metaCountries.has(cave.country)),
    [...new Set(published.map((cave) => cave.country).filter((country) => !metaCountries.has(country)))].join(", ") || "ok",
  );

  return { checks, counts, published: published.length, records: caves.length };
}

function main() {
  const root = process.cwd();
  for (const file of [CATALOG_FILE, META_FILE]) {
    if (!existsSync(path.join(root, file))) {
      console.error(`validate:caving: ${file} is missing. Run \`npm run caving:build\`.`);
      process.exit(1);
    }
  }
  const catalog = JSON.parse(readFileSync(path.join(root, CATALOG_FILE), "utf8"));
  const meta = JSON.parse(readFileSync(path.join(root, META_FILE), "utf8"));
  const { checks, counts, published, records } = validateCaving(catalog, meta);

  for (const row of checks) {
    console.log(`${row.ok ? "ok  " : "FAIL"}  ${row.name} (${row.detail})`);
  }
  const failed = checks.filter((row) => !row.ok);
  if (failed.length) {
    console.error(`\nvalidate:caving: ${failed.length} failed`);
    process.exit(1);
  }
  console.log(
    `\nvalidate:caving: ${checks.length} checks passed. ` +
      `${published} published, ${counts["NEEDS REVIEW"]} needs review, ` +
      `${counts.QUARANTINED} quarantined, ${counts.CLOSED} closed, of ${records} records.`,
  );
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new globalThis.URL(import.meta.url).pathname);

if (isMain) main();
