import { LISTS } from "../data/catalogue";
import type { ListCompletion, ListStart, Trip } from "../types/record";
import { listProgress } from "./progress";

/**
 * A completion is a snapshot against the edition the user is on. Once written it
 * is never recalculated or deleted; a later publisher change leaves it intact.
 */
export function missingCompletions(
  trips: Trip[],
  startedLists: string[],
  listStarts: Record<string, ListStart>,
  existing: ListCompletion[],
  now = new Date().toISOString(),
): ListCompletion[] {
  const existingKeys = new Set(
    existing.map((completion) => `${completion.listId}:${completion.listVersion}`),
  );
  const missing: ListCompletion[] = [];

  for (const list of LISTS) {
    if (!startedLists.includes(list.id)) continue;
    const progress = listProgress(trips, startedLists, list.id, list.peaks);
    if (progress.total === 0 || progress.completed !== progress.total) continue;

    const start = listStarts[list.id];
    const listVersion = start?.version ?? list.version;
    const key = `${list.id}:${listVersion}`;
    if (existingKeys.has(key)) continue;

    const memberSlugs =
      start?.memberSlugs ??
      start?.peakSlugs ??
      list.objectives.map((objective) => objective.slug);
    const snapshotSlugs = new Set(memberSlugs);
    const evidenceTrip =
      list.subject === "route"
        ? [...trips]
            .map((trip) => ({
              trip,
              matches: (trip.objectives ?? []).filter(
                (objective) =>
                  (objective.outcome === "sent" ||
                    objective.outcome === "repeat") &&
                  snapshotSlugs.has(objective.slug),
              ).length,
            }))
            .filter((candidate) => candidate.matches > 0)
            .sort((a, b) => b.matches - a.matches)[0]?.trip
        : [...trips]
            .map((trip) => ({
              trip,
              matches: trip.peaks.filter(
                (peak) =>
                  peak.outcome === "summit" && snapshotSlugs.has(peak.slug),
              ).length,
            }))
            .filter((candidate) => candidate.matches > 0)
            .sort((a, b) => b.matches - a.matches)[0]?.trip;

    missing.push({
      id: `completion_${list.id}_${listVersion}`,
      listId: list.id,
      listVersion,
      edition: start?.edition ?? list.edition,
      completedAt: now,
      peakSlugs: list.subject === "route" ? [] : memberSlugs,
      memberSlugs,
      evidenceTripId: evidenceTrip?.id,
    });
    existingKeys.add(key);
  }

  return missing;
}
