import type { Discipline } from "../types/catalogue";

/**
 * The one climbing vocabulary.
 *
 * A discipline is a property of an objective, not a catalogue of its own. The
 * families below group the coarse tags used by catalogue records; a family with
 * no sourced objective simply has no records to show yet.
 */
export interface DisciplineFamily {
  id: "rock" | "bouldering" | "ice" | "alpine";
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
];

/**
 * The labels for the disciplines this catalogue still publishes. `Partial` is
 * deliberate: a style the catalogue has no records for has no label to show.
 */
export const DISCIPLINE_LABELS: Partial<Record<Discipline, string>> = {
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
};

export function disciplineLabel(discipline: Discipline): string {
  return DISCIPLINE_LABELS[discipline] ?? discipline;
}
