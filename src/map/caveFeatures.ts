import type { CaveSystem } from "../lib/caves";
import { isDoabilityVerified } from "../lib/doabilityStatus";

export interface CaveFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    country: string;
    entrances: number;
    verified: boolean;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * One globe feature per cave record, not per entrance. Entrances that belong
 * to the same cave are listed on its page. The slug is the stable identity; a
 * record without a finite coordinate is left off rather than placed at zero.
 */
export function buildCaveFeatures(systems: CaveSystem[]): CaveFeature[] {
  return systems
    .filter(
      (system) =>
        Number.isFinite(system.lat) &&
        Number.isFinite(system.lon) &&
        system.lat >= -90 &&
        system.lat <= 90 &&
        system.lon >= -180 &&
        system.lon <= 180,
    )
    .map((system) => ({
      type: "Feature" as const,
      properties: {
        slug: system.slug,
        name: system.name,
        country: system.country,
        entrances: system.entrances.length,
        verified: isDoabilityVerified("cave", system.key),
      },
      geometry: {
        type: "Point" as const,
        coordinates: [system.lon, system.lat],
      },
    }));
}
