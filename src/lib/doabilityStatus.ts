/**
 * Build-time doability status for every POI family.
 *
 * `public/data/verification.json` is written by the weekly verifier. Reading it
 * here keeps the map, lists and detail pages on exactly the same gate as the
 * published data: a record is either doability-verified or it is labelled
 * source-only. A missing key is never treated as verified.
 */
import verification from "../../public/data/verification.json";
import type { DoabilityKind, DoabilityManifest } from "./doability";

const manifest = verification as unknown as DoabilityManifest;

const verifiedSets: Record<DoabilityKind, ReadonlySet<string>> = {
  activity: new Set(manifest.verified?.activity ?? []),
  climbing: new Set(manifest.verified?.climbing ?? []),
  cave: new Set(manifest.verified?.cave ?? []),
  peak: new Set(manifest.verified?.peak ?? []),
};

export const DOABILITY_COUNTS = manifest.counts;

/** True only when the exact key appears in the live doability manifest. */
export function isDoabilityVerified(
  kind: DoabilityKind,
  key: string,
): boolean {
  return verifiedSets[kind].has(key);
}

export interface DoabilitySource {
  url: string;
  class: string;
  label?: string | null;
  checkedAt?: string;
}

/** The exact live page that passed the doability check, when one exists. */
export function doabilitySource(
  kind: DoabilityKind,
  key: string,
): DoabilitySource | null {
  return manifest.sources?.[kind]?.[key] ?? null;
}
