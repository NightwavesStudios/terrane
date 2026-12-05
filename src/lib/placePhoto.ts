import { activityPhotoFor } from "../data/activityPhotos";
import { activityFallbackPhoto } from "../data/activityPhotos/fallbacks";
import { cavePhotoFor } from "../data/cavePhotos";
import { climbingSpotPhotoFor } from "../data/climbingPhotos";
import { placePhotoFor } from "../data/placePhotos";
import { PLACES_TAB_PHOTOS, type PlacesTab } from "../data/tabPhotos";
import type { ActivityId } from "../types/activity";
import type { SourcePhoto } from "../types/photos";

/**
 * The peak photo index is generated and sharded into hash buckets, so a summit
 * page downloads one small slice rather than the whole catalogue of
 * photographs. The bundler caches each shard after the first load.
 */
export function loadPlacePhoto(slug: string): Promise<SourcePhoto | null> {
  if (!slug) return Promise.resolve(null);
  return placePhotoFor(slug).catch(() => null);
}

/** The cave index is keyed by the cave system key, not the page slug. */
export function loadCavePhoto(key: string): Promise<SourcePhoto | null> {
  if (!key) return Promise.resolve(null);
  return cavePhotoFor(key).catch(() => null);
}

/** The climbing index is keyed by OpenBeta's stable spot key. */
export function loadClimbingSpotPhoto(key: string): Promise<SourcePhoto | null> {
  if (!key) return Promise.resolve(null);
  return climbingSpotPhotoFor(key).catch(() => null);
}

/** Activity photographs are keyed by the published place slug. */
export function loadActivityPhoto(slug: string): Promise<SourcePhoto | null> {
  if (!slug) return Promise.resolve(null);
  return activityPhotoFor(slug).catch(() => null);
}

/**
 * A credited category illustration for a record that has no photograph of its
 * own. It is marked representative, so it can never be read as evidence of the
 * specific place.
 */
export function representativePhoto(
  category: Exclude<PlacesTab, "spots" | "caves" | "summits">,
): SourcePhoto | null {
  const photo = PLACES_TAB_PHOTOS[category];
  return photo ? { ...photo, representative: true } : null;
}

/** A credited illustration of the specific activity, not the whole group. */
export function representativeActivityPhoto(activity: ActivityId): SourcePhoto {
  return activityFallbackPhoto(activity);
}

/** Climbing, cave and summit category illustrations, also clearly labelled. */
export function representativePlacePhoto(
  category: "spots" | "caves" | "summits",
): SourcePhoto | null {
  const photo = PLACES_TAB_PHOTOS[category];
  return photo ? { ...photo, representative: true } : null;
}
