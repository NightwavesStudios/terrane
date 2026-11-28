import type { Peak } from "../types/geography";

export interface PeakFeature {
  type: "Feature";
  properties: {
    slug: string;
    name: string;
    elevationM: number;
    elevationFt?: number;
    prominenceM?: number;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

/**
 * Build the globe's only peak source from the shared catalogue. A peak without
 * coordinates is left off the map; a peak with several list memberships still
 * produces one feature because PEAKS is keyed by slug.
 */
export function buildPeakFeatures(peaks: Peak[]): PeakFeature[] {
  return peaks
    .filter(
      (peak) => typeof peak.lat === "number" && typeof peak.lon === "number",
    )
    .map((peak) => ({
      type: "Feature" as const,
      properties: {
        slug: peak.slug,
        name: peak.name,
        elevationM: peak.elevationM,
        elevationFt: peak.elevationFt,
        prominenceM: peak.prominenceM,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [peak.lon as number, peak.lat as number],
      },
    }));
}
