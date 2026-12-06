/**
 * Verify the committed trail geometry before it can ship.
 *
 * This is deliberately offline: it checks structure, provenance and bounding
 * boxes, never live OSM. A separate `sync:trails` run is the only network step.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const FILE = path.join(ROOT, "public/data/activity/trails.json");
const MIN_TRAILS = Number(process.env.TRAIL_MIN_COUNT ?? 100);
const DIFFICULTIES = new Set([
  "easy",
  "intermediate",
  "advanced",
  "expert",
  "unknown",
]);
const GROUPS = new Set(["mountains-trails", "cycling-riding", "snow-ice"]);
const errors = [];

function fail(message) {
  errors.push(message);
}

function inside(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

function checkBbox(label, bbox) {
  if (
    !Array.isArray(bbox) ||
    bbox.length !== 4 ||
    !bbox.every((value) => Number.isFinite(value))
  ) {
    fail(`${label}: bbox must be four finite numbers`);
    return false;
  }
  const [west, south, east, north] = bbox;
  if (west > east || south > north) {
    fail(`${label}: bbox is not ordered west,south,east,north`);
    return false;
  }
  return true;
}

function checkLines(label, lines, bbox) {
  if (!Array.isArray(lines) || lines.length === 0) {
    fail(`${label}: no lines`);
    return 0;
  }
  let points = 0;
  for (const line of lines) {
    if (!Array.isArray(line) || line.length < 2) {
      fail(`${label}: a line has fewer than two points`);
      continue;
    }
    for (const point of line) {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !inside(point[0], -180, 180) ||
        !inside(point[1], -90, 90)
      ) {
        fail(`${label}: invalid coordinate ${JSON.stringify(point)}`);
        continue;
      }
      if (
        bbox &&
        (point[0] < bbox[0] - 1e-6 ||
          point[0] > bbox[2] + 1e-6 ||
          point[1] < bbox[1] - 1e-6 ||
          point[1] > bbox[3] + 1e-6)
      ) {
        fail(`${label}: point ${point.join(",")} outside bbox`);
      }
      points += 1;
    }
  }
  return points;
}

const raw = JSON.parse(await readFile(FILE, "utf8"));
const meta = JSON.parse(
  await readFile(path.join(ROOT, "data/activity-trails-meta.json"), "utf8"),
);
const trails = Array.isArray(raw.trails) ? raw.trails : [];
const routes = Array.isArray(raw.routes) ? raw.routes : [];

if (raw.version !== 1) fail("version must be 1");
if (!raw.checkedAt) fail("checkedAt is missing");
if (raw.attribution?.license !== "ODbL 1.0") {
  fail("attribution.license must be ODbL 1.0");
}
if (trails.length < MIN_TRAILS) {
  fail(`only ${trails.length} trails; expected at least ${MIN_TRAILS}`);
}

const slugs = new Set();
let points = 0;
const targetCounts = {};

for (const trail of trails) {
  const label = trail.slug ?? "(missing slug)";
  if (!trail.slug || typeof trail.slug !== "string") fail(`${label}: missing slug`);
  if (slugs.has(trail.slug)) fail(`${label}: duplicate slug`);
  slugs.add(trail.slug);
  if (!trail.name?.trim()) fail(`${label}: missing name`);
  if (!Array.isArray(trail.activities) || !trail.activities.length) {
    fail(`${label}: no activities`);
  }
  if (!["way", "relation"].includes(trail.osmType)) {
    fail(`${label}: osmType must be way or relation`);
  }
  if (!Number.isInteger(trail.osmId) || trail.osmId <= 0) {
    fail(`${label}: invalid osmId`);
  }
  if (trail.sourceUrl !== `https://www.openstreetmap.org/${trail.osmType}/${trail.osmId}`) {
    fail(`${label}: sourceUrl does not match the OSM element`);
  }
  if (!(trail.distanceKm > 0)) fail(`${label}: distance must be positive`);
  if (!DIFFICULTIES.has(trail.difficulty)) {
    fail(`${label}: unknown difficulty ${trail.difficulty}`);
  }
  if (!GROUPS.has(trail.group)) fail(`${label}: unknown group ${trail.group}`);
  const bboxOk = checkBbox(label, trail.bbox);
  points += checkLines(label, trail.lines, bboxOk ? trail.bbox : null);
  targetCounts[trail.group] = (targetCounts[trail.group] ?? 0) + 1;
}

for (const route of routes) {
  const label = route.slug ?? "(missing route slug)";
  if (!route.slug || route.kind !== "route") fail(`${label}: invalid route`);
  if (slugs.has(route.slug)) fail(`${label}: route slug duplicates a trail slug`);
  slugs.add(route.slug);
  if (!Array.isArray(route.states) || route.states.length < 2) {
    fail(`${label}: a long-distance route needs at least two states`);
  }
  if (!(route.distanceKm > 0)) fail(`${label}: route distance must be positive`);
  const bboxOk = checkBbox(label, route.bbox);
  points += checkLines(label, route.lines, bboxOk ? route.bbox : null);
}

const appalachian = routes.find((route) => route.slug === "appalachian-trail");
if (!appalachian) {
  fail("appalachian-trail route is missing");
} else {
  if (appalachian.states.length < 10) {
    fail(`appalachian-trail has ${appalachian.states.length} states; expected 10+`);
  }
  const [west, south, east, north] = appalachian.bbox ?? [];
  if (!(east - west > 10 && north - south > 10)) {
    fail("appalachian-trail bbox does not span the multi-state route");
  }
  if (!(appalachian.distanceKm > 3000)) {
    fail("appalachian-trail distance is implausibly short");
  }
}

if (raw.coverage?.published !== trails.length) {
  fail("coverage.published does not match the trail count");
}
if (raw.coverage?.routes !== routes.length) {
  fail("coverage.routes does not match the route count");
}
if (meta.trails !== trails.length) {
  fail(`activity-trails-meta.json has ${meta.trails} trails, snapshot has ${trails.length}`);
}
if (meta.routes !== routes.length) {
  fail("activity-trails-meta.json route count does not match the snapshot");
}
if (meta.checkedAt !== raw.checkedAt) {
  fail("activity-trails-meta.json checkedAt does not match the snapshot");
}
if (meta.route?.states !== appalachian?.states.length) {
  fail("activity-trails-meta.json Appalachian state count is stale");
}

if (errors.length) {
  console.error(`Trail verification failed (${errors.length}):`);
  for (const error of errors.slice(0, 40)) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `Trail geometry OK: ${trails.length} trails, ${routes.length} route(s), ${points.toLocaleString(
    "en-US",
  )} points, groups ${JSON.stringify(targetCounts)}.`,
);
console.log(
  `Appalachian Trail: ${appalachian.states.length} states, ${Math.round(
    appalachian.distanceKm,
  ).toLocaleString("en-US")} km, ${appalachian.lines.length} line(s).`,
);
