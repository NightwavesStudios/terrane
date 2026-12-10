export const PARENT_SOURCE_TIER: number;

export function nameTokenKey(name: unknown): string;

export interface AdmittedParent {
  key: string;
  name: string;
  evidence: string;
  mpId: string | null;
  mpAreaType: string | null;
  shownChildren: number;
}

export interface AmbiguousParent {
  key: string;
  name: string;
  candidates: string[];
}

export interface ParentAdmissionResult {
  rows: unknown[][];
  admitted: AdmittedParent[];
  ambiguous: AmbiguousParent[];
  counts: {
    families: number;
    admitted: number;
    directoryId: number;
    directoryName: number;
    sitemapUnique: number;
    sitemapAmbiguous: number;
    ownSource: number;
    shownChildren: number;
  };
}

export function admitParentRows(input: {
  rows: unknown[][];
  shownKeys: Set<string>;
  directory?: unknown[][];
  sitemap?: [string, string][];
}): ParentAdmissionResult;
