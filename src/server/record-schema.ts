import { z } from "zod";
import { OBJECTIVE_BY_SLUG } from "../data/places";
import type { RecordData } from "../types/account";

/* The summit catalogue left main, so a stored trip keeps its peak references as
   opaque legacy values: the slug shape is checked, but there is no catalogue to
   check membership against. A list's objective slugs follow the same rule, so
   an older account still loads and saves. */
const ROUTE_SLUGS = new Set(OBJECTIVE_BY_SLUG.keys());
const CLIMB_STYLES = [
  "summit",
  "scramble",
  "mountaineering",
  "trad",
  "sport",
  "multipitch",
  "bigwall",
  "ice",
  "mixed",
  "boulder",
  "cave",
  /* Old records may still carry the whole-category rock style. */
  "rock",
] as const;
const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** A shaped date that also exists on the calendar, so 31 February is refused. */
function calendarDate(value: string): boolean {
  if (!DATE_SHAPE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

const peakSchema = z.object({
  slug: z.string().min(1).max(160),
  outcome: z.enum(["summit", "attempt", "traverse"]),
});

const objectiveSchema = z.object({
  slug: z.string().min(1).max(160),
  outcome: z.enum(["sent", "attempt", "repeat"]),
});

const customClimbSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  area: z.string().max(160).optional(),
  outcome: z.enum(["summit", "attempt", "traverse"]),
});

const tripSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().max(200),
  date: z.string().refine(calendarDate, "Use a real calendar date."),
  precision: z.enum(["day", "month", "year"]),
  source: z.enum(["manual", "backfill"]),
  notes: z.string().max(20_000),
  peaks: z.array(peakSchema).max(25),
  objectives: z.array(objectiveSchema).max(25).optional(),
  style: z.enum(CLIMB_STYLES).optional(),
  customClimbs: z.array(customClimbSchema).max(25).optional(),
  createdAt: z.string().regex(ISO),
  updatedAt: z.string().regex(ISO),
});

const savedLocationSchema = z.object({
  kind: z.enum(["spot", "cave", "place"]),
  slug: z.string().min(1).max(160),
  name: z.string().trim().min(1).max(160),
});

const userListSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  objectiveSlugs: z.array(z.string().min(1).max(160)).max(200),
  locations: z.array(savedLocationSchema).max(200).optional(),
  createdAt: z.string().regex(ISO),
  updatedAt: z.string().regex(ISO),
});

export const recordDataSchema = z
  .object({
    userLists: z.array(userListSchema).max(50).optional(),
    trips: z.array(tripSchema).max(500),
  })
  .superRefine((record, ctx) => {
    const seenTrips = new Set<string>();
    for (const [index, trip] of record.trips.entries()) {
      if (seenTrips.has(trip.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["trips", index, "id"],
          message: "Trip ids must be unique.",
        });
      }
      seenTrips.add(trip.id);

      if (trip.precision === "month" && !trip.date.endsWith("-01")) {
        ctx.addIssue({
          code: "custom",
          path: ["trips", index, "date"],
          message: "Month-precision dates must be stored on the first of the month.",
        });
      }
      if (trip.precision === "year" && !trip.date.endsWith("-01-01")) {
        ctx.addIssue({
          code: "custom",
          path: ["trips", index, "date"],
          message: "Year-precision dates must be stored on 1 January.",
        });
      }

      if (
        !trip.peaks.length &&
        !(trip.customClimbs?.length ?? 0) &&
        !(trip.objectives?.length ?? 0)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["trips", index],
          message: "A trip needs at least one climb.",
        });
      }

      const seenCustom = new Set<string>();
      for (const [climbIndex, climb] of (trip.customClimbs ?? []).entries()) {
        if (seenCustom.has(climb.id)) {
          ctx.addIssue({
            code: "custom",
            path: ["trips", index, "customClimbs", climbIndex, "id"],
            message: "Custom climb ids must be unique within a trip.",
          });
        }
        seenCustom.add(climb.id);
      }

      const seenPeaks = new Set<string>();
      for (const [peakIndex, peak] of trip.peaks.entries()) {
        if (!peak.slug.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["trips", index, "peaks", peakIndex, "slug"],
            message: "A peak reference needs a slug.",
          });
        }
        if (seenPeaks.has(peak.slug)) {
          ctx.addIssue({
            code: "custom",
            path: ["trips", index, "peaks", peakIndex, "slug"],
            message: "A peak can appear only once in a trip.",
          });
        }
        seenPeaks.add(peak.slug);
      }

      const seenObjectives = new Set<string>();
      for (const [objectiveIndex, objective] of (trip.objectives ?? []).entries()) {
        if (!ROUTE_SLUGS.has(objective.slug)) {
          ctx.addIssue({
            code: "custom",
            path: ["trips", index, "objectives", objectiveIndex, "slug"],
            message: `Unknown route objective: ${objective.slug}`,
          });
        }
        if (seenObjectives.has(objective.slug)) {
          ctx.addIssue({
            code: "custom",
            path: ["trips", index, "objectives", objectiveIndex, "slug"],
            message: "A route can appear only once in a trip.",
          });
        }
        seenObjectives.add(objective.slug);
      }
    }

    const seenUserLists = new Set<string>();
    for (const [listIndex, list] of (record.userLists ?? []).entries()) {
      if (seenUserLists.has(list.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["userLists", listIndex, "id"],
          message: "User list ids must be unique.",
        });
      }
      seenUserLists.add(list.id);
      const seenMembers = new Set<string>();
      for (const [memberIndex, slug] of list.objectiveSlugs.entries()) {
        if (!slug.trim()) {
          ctx.addIssue({
            code: "custom",
            path: ["userLists", listIndex, "objectiveSlugs", memberIndex],
            message: "An objective reference needs a slug.",
          });
        }
        if (seenMembers.has(slug)) {
          ctx.addIssue({
            code: "custom",
            path: ["userLists", listIndex, "objectiveSlugs", memberIndex],
            message: "An objective can appear only once in a user list.",
          });
        }
        seenMembers.add(slug);
      }

      const seenLocations = new Set<string>();
      for (const [locationIndex, location] of (list.locations ?? []).entries()) {
        const key = `${location.kind}:${location.slug}`;
        if (seenLocations.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: ["userLists", listIndex, "locations", locationIndex],
            message: "A location can appear only once in a user list.",
          });
        }
        seenLocations.add(key);
      }
    }

    if (JSON.stringify(record).length > 900_000) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "Record is too large.",
      });
    }
  });

export function parseRecordData(input: unknown): RecordData {
  return recordDataSchema.parse(input) as RecordData;
}
