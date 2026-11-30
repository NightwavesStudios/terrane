/** One device location fix, held in memory for this browsing session only. */
export interface UserLocation {
  lat: number;
  lon: number;
  accuracyM: number;
  updatedAt: number;
  revision: number;
}
