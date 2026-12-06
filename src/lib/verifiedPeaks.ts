/**
 * The summit projection of the published doability manifest.
 *
 * Unlike the activity/climbing/cave loaders, summits are already local data, so
 * the build imports the same generated manifest that those loaders fetch. That
 * makes a summit gate synchronous and deterministic: an unverified summit can
 * never render for one frame while a request is in flight, and a stale manifest
 * is caught during the build instead of being treated as "allow everything".
 *
 * The manifest is the single source of truth; this module invents no verdict.
 */
import verification from "../../public/data/verification.json";
import { PEAKS } from "../data/catalogue";
import type { Peak } from "../types/geography";

export interface PeakDoabilitySource {
  url: string;
  class: string;
  label?: string | null;
  checkedAt?: string;
}

const verifiedSlugs = new Set<string>(verification.verified?.peak ?? []);

/** Summits that passed the live exact-source check, in catalogue order. */
export const VERIFIED_PEAKS: Peak[] = PEAKS.filter((peak) =>
  verifiedSlugs.has(peak.slug),
);

export const VERIFIED_PEAK_SLUGS: ReadonlySet<string> = verifiedSlugs;

export const VERIFIED_PEAK_BY_SLUG = new Map(
  VERIFIED_PEAKS.map((peak) => [peak.slug, peak]),
);

const sources = (verification.sources?.peak ?? {}) as Record<
  string,
  PeakDoabilitySource
>;

export function isVerifiedPeak(slug: string): boolean {
  return verifiedSlugs.has(slug);
}

export function verifiedPeak(slug: string): Peak | undefined {
  return VERIFIED_PEAK_BY_SLUG.get(slug);
}

/** The exact outbound page that made a summit doability-verified. */
export function peakDoabilitySource(
  slug: string,
): PeakDoabilitySource | undefined {
  return sources[slug];
}
