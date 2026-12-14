export const CONTINENT_IDS: Record<string, string>;
export const CONTINENT_NAMES: Set<string>;
export const MP_FIELDS: string[];

export interface AreaAncestor {
  id: string | null;
  name: string;
}

export interface AreaChild {
  id: string;
  slug: string;
  name: string;
}

export interface InterpretedArea {
  id: string;
  name: string | null;
  slug: string;
  lat: number | null;
  lon: number | null;
  country: string | null;
  region: string;
  parentId: string | null;
  level: number | null;
  areaType: "area" | "crag" | "boulder_area";
  children: AreaChild[];
}

export function breadcrumbs(html: string): AreaAncestor[];
export function areaName(html: string): string | null;
export function areaCoordinate(
  html: string,
): { lat: number; lon: number } | null;
export function childAreas(html: string): AreaChild[];
export function areaLevel(
  id: string,
  ancestors: AreaAncestor[],
): number | null;
export function parseAreaPage(
  html: string,
  input: { id: string; slug: string },
): InterpretedArea;
export interface AreaPoint {
  lat: number | null;
  lon: number | null;
}

export function isContainerArea(
  area: Pick<
    InterpretedArea,
    "level" | "areaType" | "name" | "country" | "lat" | "lon"
  >,
  children?: AreaPoint[],
): boolean;

export function rowForArea(
  area: InterpretedArea,
  children?: AreaPoint[],
): unknown[] | null;
