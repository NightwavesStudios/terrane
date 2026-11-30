import type { UserLocation } from "../types/location";
import { accuracyRing } from "../lib/geo";

export type UserLocationFeature =
  | {
      type: "Feature";
      properties: { kind: "accuracy" };
      geometry: { type: "Polygon"; coordinates: [number, number][][] };
    }
  | {
      type: "Feature";
      properties: { kind: "point" };
      geometry: { type: "Point"; coordinates: [number, number] };
    };

/** The accuracy circle and the device point, as one map source. */
export function buildUserLocationFeatures(
  location: UserLocation,
): UserLocationFeature[] {
  const features: UserLocationFeature[] = [];
  const ring = accuracyRing(location.lat, location.lon, location.accuracyM);
  if (ring.length) {
    features.push({
      type: "Feature",
      properties: { kind: "accuracy" },
      geometry: { type: "Polygon", coordinates: [ring] },
    });
  }
  features.push({
    type: "Feature",
    properties: { kind: "point" },
    geometry: {
      type: "Point",
      coordinates: [location.lon, location.lat],
    },
  });
  return features;
}
