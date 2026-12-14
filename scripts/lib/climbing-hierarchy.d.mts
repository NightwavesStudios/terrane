export function normalizedName(name: unknown): string;

export function isLandManagerName(name: unknown): boolean;

export function isContainerRow(row: unknown[]): boolean;

export function regionKeys(rows: unknown[][]): Set<string>;

export function cragOf(
  row: unknown[],
  byKey: Map<string, unknown[]>,
  regions: Set<string>,
): unknown[] | null;

export interface HierarchyFoldResult {
  regions: Set<string>;
  additions: Map<string, Record<string, number>>;
  sections: { key: string; name: string; cragKey: string; cragName: string }[];
  suppressed: { key: string; name: string; lat: number | null; lon: number | null; sourceUrl: string | null }[];
  counts: {
    mapPoints: number;
    sections: number;
    regions: number;
    cragsWithSections: number;
    suppressedRegionalDefaults: number;
  };
}

export function foldHierarchy(
  rows: unknown[][],
  base?: Map<string, [string, number][]>,
  options?: { allowlist?: Record<string, { source: string; lat: number; lon: number }> },
): HierarchyFoldResult;
