import type { Catalogue, Objective, Place } from "../types/catalogue";
import { TENSLEEP_PLACE, TENSLEEP_ROUTES } from "./tensleep";

/**
 * The hand-maintained places and route objectives.
 *
 * The global climbing catalogue is loaded from the OpenBeta shards, so this
 * module holds only the places and routes that a person maintains in the
 * repository: the Tensleep Canyon place and its sourced route selection.
 */
export const PLACES: Place[] = [TENSLEEP_PLACE];
export const OBJECTIVES: Objective[] = TENSLEEP_ROUTES;

export const CATALOGUE: Catalogue = {
  places: PLACES,
  objectives: OBJECTIVES,
};

export const PLACE_BY_SLUG = new Map(PLACES.map((place) => [place.slug, place]));
export const OBJECTIVE_BY_SLUG = new Map(
  OBJECTIVES.map((objective) => [objective.slug, objective]),
);

export function getPlace(slug: string): Place | undefined {
  return PLACE_BY_SLUG.get(slug);
}

export function getObjective(slug: string): Objective | undefined {
  return OBJECTIVE_BY_SLUG.get(slug);
}

export function getObjectivesForPlace(placeSlug: string): Objective[] {
  return OBJECTIVES.filter((objective) => objective.placeSlug === placeSlug);
}
