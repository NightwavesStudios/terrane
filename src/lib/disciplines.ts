import type { Discipline, ObjectiveKind } from "../types/catalogue";

/**
 * The one climbing vocabulary.
 *
 * A discipline is a property of an objective, not a catalogue of its own. The
 * families below group the coarse tags used by catalogue records; a family with
 * no sourced objective simply has no records to show yet.
 */
export interface DisciplineFamily {
  id: "rock" | "bouldering" | "ice" | "alpine" | "caving";
  label: string;
  disciplines: Discipline[];
}

export const DISCIPLINE_FAMILIES: DisciplineFamily[] = [
  {
    id: "rock",
    label: "Rock",
    disciplines: ["trad", "sport", "multipitch", "bigwall"],
  },
  {
    id: "bouldering",
    label: "Bouldering",
    disciplines: ["boulder"],
  },
  {
    id: "ice",
    label: "Ice & mixed",
    disciplines: ["ice", "mixed"],
  },
  {
    id: "alpine",
    label: "Alpine & scrambling",
    disciplines: ["summit", "scramble", "mountaineering"],
  },
  {
    id: "caving",
    label: "Caving",
    disciplines: ["cave"],
  },
];

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  summit: "Summit",
  scramble: "Scramble",
  mountaineering: "Mountaineering",
  trad: "Trad",
  sport: "Sport",
  multipitch: "Multipitch",
  bigwall: "Big wall",
  boulder: "Boulder",
  ice: "Ice",
  mixed: "Mixed",
  cave: "Cave",
};

export const OBJECTIVE_KIND_LABELS: Record<ObjectiveKind, string> = {
  summit: "Summits",
  scramble: "Scrambles",
  route: "Routes",
  boulder_problem: "Boulder problems",
  cave_trip: "Cave trips",
};

export function disciplineLabel(discipline: Discipline): string {
  return DISCIPLINE_LABELS[discipline] ?? discipline;
}

export function objectiveKindLabel(kind: ObjectiveKind): string {
  return OBJECTIVE_KIND_LABELS[kind] ?? kind;
}
