export interface PublishedPoiFamilyResult {
  family: string;
  category: string;
  checked: number;
  errors: { family: string; id: string; code: string; detail: string | null }[];
  citations: Record<string, number>;
  exceptions: { code: string; count: number; detail: string }[];
}

export interface PublishedPoiValidation {
  valid: boolean;
  errors: { family: string; id: string; code: string; detail: string | null }[];
  families: Record<string, PublishedPoiFamilyResult>;
  counts: {
    recordsChecked: number;
    publishedRecords: number;
    placeablePois: number;
    exactUrlCitations: number;
    openBetaAreaCitations: number;
    hierarchyContainers: number;
    excludedUnplaceablePeaks: number;
  };
}

export const ACTIVITY_IDS: Set<string>;
export const ACTIVITY_GROUPS: string[];
export const ACTIVITY_CHUNK_COUNT: number;
export function validatePublishedCatalogue(
  root: string,
): Promise<PublishedPoiValidation>;
export function validateActivityPlaces(root: string): PublishedPoiFamilyResult;
export function validateClimbingSpots(root: string): PublishedPoiFamilyResult;
export function coordinatesValid(lat: unknown, lon: unknown): boolean;
export function climbingCitationUrl(row: unknown[]): string | null;
export function activityVerificationValid(verification: unknown): boolean;
