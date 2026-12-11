import { climbingSpotPhotoFor } from "../data/climbingPhotos";
import type { SourcePhoto } from "../types/photos";

/**
 * The climbing index is keyed by OpenBeta's stable spot key. The shards are
 * generated, so a page downloads one small slice rather than the whole
 * catalogue of photographs. The bundler caches each shard after the first load.
 */
export function loadClimbingSpotPhoto(key: string): Promise<SourcePhoto | null> {
  if (!key) return Promise.resolve(null);
  return climbingSpotPhotoFor(key).catch(() => null);
}
