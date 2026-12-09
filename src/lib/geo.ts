const EARTH_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** A closed ring approximating a location accuracy circle on the globe. */
export function accuracyRing(
  lat: number,
  lon: number,
  accuracyM: number,
  steps = 64,
): [number, number][] {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    !Number.isFinite(accuracyM) ||
    accuracyM <= 0 ||
    steps < 8
  ) {
    return [];
  }

  const earthRadiusM = EARTH_KM * 1000;
  const angular = accuracyM / earthRadiusM;
  const latRad = toRadians(lat);
  const lonRad = toRadians(lon);
  const ring: [number, number][] = [];

  for (let step = 0; step <= steps; step += 1) {
    const bearing = (step / steps) * Math.PI * 2;
    const nextLat = Math.asin(
      Math.sin(latRad) * Math.cos(angular) +
        Math.cos(latRad) * Math.sin(angular) * Math.cos(bearing),
    );
    const nextLon =
      lonRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(latRad),
        Math.cos(angular) - Math.sin(latRad) * Math.sin(nextLat),
      );
    ring.push([(nextLon * 180) / Math.PI, (nextLat * 180) / Math.PI]);
  }

  return ring;
}

/**
 * Great-circle distance in kilometres between two WGS84 points.
 *
 * `kmBetween` is the name the catalogue and nearby search import. It is the
 * same function; keep both exports so neither caller breaks.
 */
export const kmBetween = distanceKm;

export function distanceKm(
  aLat: number,
  aLon: number,
  bLat: number,
  bLon: number,
): number {
  const dLat = toRadians(bLat - aLat);
  const dLon = toRadians(bLon - aLon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(aLat)) *
      Math.cos(toRadians(bLat)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}
