/**
 * Geometry helpers for the trail layer.
 *
 * A trail is stored as one or more lon/lat lines, simplified just enough to
 * draw and click without turning a 3,500 km route into a 40 MB download. The
 * original OSM distance is measured before simplification so the displayed
 * length is not shortened by the drawing tolerance.
 */

const EARTH_KM = 6371.0088;

export function haversineKm(a, b) {
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLon = (b[0] - a[0]) * toRad;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLengthKm(points) {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineKm(points[i - 1], points[i]);
  }
  return total;
}

export function bboxOfLines(lines) {
  if (!lines.length || !lines[0].length) return null;
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const line of lines) {
    for (const [lon, lat] of line) {
      if (lon < west) west = lon;
      if (lon > east) east = lon;
      if (lat < south) south = lat;
      if (lat > north) north = lat;
    }
  }
  if (!Number.isFinite(west)) return null;
  return [west, south, east, north];
}

export function roundPoint(point) {
  return [Number(point[0].toFixed(5)), Number(point[1].toFixed(5))];
}

function squaredSegmentDistance(point, start, end) {
  let x = start[0];
  let y = start[1];
  let dx = end[0] - x;
  let dy = end[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t =
      ((point[0] - x) * dx + (point[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = end[0];
      y = end[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = point[0] - x;
  dy = point[1] - y;
  return dx * dx + dy * dy;
}

function douglasPeucker(points, tolerance) {
  if (points.length <= 2) return points.slice();
  const toleranceSq = tolerance * tolerance;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];

  while (stack.length) {
    const [first, last] = stack.pop();
    let index = -1;
    let maxDistance = toleranceSq;
    for (let i = first + 1; i < last; i += 1) {
      const distance = squaredSegmentDistance(
        points[i],
        points[first],
        points[last],
      );
      if (distance > maxDistance) {
        index = i;
        maxDistance = distance;
      }
    }
    if (index !== -1) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }

  return points.filter((_, index) => keep[index] === 1);
}

/**
 * Keep a line drawable at country and regional zooms. A metre-scale tolerance
 * is tried first; if the trail is extremely detailed the tolerance is widened
 * until the point budget fits. The line is never reduced below its endpoints.
 */
export function simplifyLine(points, maxPoints = 140) {
  if (points.length <= 2) return points.map(roundPoint);
  let tolerance = 0.00002;
  let simplified = douglasPeucker(points, tolerance);
  for (let attempt = 0; attempt < 24 && simplified.length > maxPoints; attempt += 1) {
    tolerance *= 1.7;
    simplified = douglasPeucker(points, tolerance);
  }
  if (simplified.length > maxPoints) {
    const step = Math.ceil((simplified.length - 1) / (maxPoints - 1));
    const sampled = simplified.filter(
      (_, index) => index === 0 || index === simplified.length - 1 || index % step === 0,
    );
    sampled.length = Math.min(sampled.length, maxPoints);
    sampled[sampled.length - 1] = simplified[simplified.length - 1];
    simplified = sampled;
  }
  return simplified.map(roundPoint);
}

function pointKey(point) {
  return `${point[0].toFixed(7)},${point[1].toFixed(7)}`;
}

/**
 * Join OSM member ways into longer polylines. Relation members are usually
 * ordered, but a break in the relation still produces separate lines rather
 * than a false straight segment between distant endpoints.
 */
export function stitchLines(rawLines) {
  const lines = rawLines
    .filter((line) => Array.isArray(line) && line.length > 1)
    .map((line) => line.slice());
  if (lines.length <= 1) return lines;

  const remaining = lines.slice();
  const joined = [];
  while (remaining.length) {
    let current = remaining.shift();
    let changed = true;
    while (changed) {
      changed = false;
      const start = pointKey(current[0]);
      const end = pointKey(current[current.length - 1]);
      for (let i = 0; i < remaining.length; i += 1) {
        const candidate = remaining[i];
        const candidateStart = pointKey(candidate[0]);
        const candidateEnd = pointKey(candidate[candidate.length - 1]);
        if (candidateStart === end) {
          current = current.concat(candidate.slice(1));
        } else if (candidateEnd === end) {
          current = current.concat(candidate.slice().reverse().slice(1));
        } else if (candidateEnd === start) {
          current = candidate.slice(0, -1).concat(current);
        } else if (candidateStart === start) {
          current = candidate.slice().reverse().slice(0, -1).concat(current);
        } else {
          continue;
        }
        remaining.splice(i, 1);
        changed = true;
        break;
      }
    }
    joined.push(current);
  }
  return joined;
}

/** One difficulty vocabulary across hiking, riding and skiing. */
export function trailDifficulty(tags = {}, activity = "") {
  const piste = String(tags["piste:difficulty"] ?? "").toLowerCase();
  if (piste) {
    if (["novice", "easy", "beginner"].includes(piste)) return "easy";
    if (["intermediate", "advanced_intermediate"].includes(piste)) {
      return "intermediate";
    }
    if (["advanced", "difficult", "expert", "black", "freeride"].includes(piste)) {
      return "expert";
    }
    return "unknown";
  }

  const mtb = Number(tags["mtb:scale"]);
  if (Number.isFinite(mtb) && String(tags["mtb:scale"] ?? "").length) {
    if (mtb <= 1) return "easy";
    if (mtb <= 3) return "intermediate";
    if (mtb === 4) return "advanced";
    return "expert";
  }

  const sac = String(tags.sac_scale ?? "").toLowerCase();
  if (sac) {
    if (sac === "hiking") return "easy";
    if (sac === "mountain_hiking") return "intermediate";
    if (sac === "demanding_mountain_hiking") return "advanced";
    return "expert";
  }

  if (activity === "cross-country-skiing" || activity === "snowshoeing") {
    return "easy";
  }
  return "unknown";
}

/** Turn "Appalachian Trail - New Jersey & New York" into both state names. */
export function statesFromTrailDescription(description) {
  const text = String(description ?? "").replace(/^.*?[–-]\s*/, "");
  if (!text) return [];
  return text
    .split(/\s*(?:&|\band\b|\/)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
}
