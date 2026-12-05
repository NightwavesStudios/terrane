import { activityPhotoFor } from "../data/activityPhotos";
import { cavePhotoFor } from "../data/cavePhotos";
import { climbingSpotPhotoFor } from "../data/climbingPhotos";
import { placePhotoFor } from "../data/placePhotos";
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
