import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { facilityNameReason } from "../../scripts/lib/activity-name-rules.mjs";
import {
  ACTIVITY_CHUNK_COUNT,
  ACTIVITY_COUNTS,
  ACTIVITY_GROUP_COUNTS,
  ACTIVITY_PRIMARY_COUNTS,
  ACTIVITY_META,
  activityChunkForSlug,
  activityDisciplineCount,
  activityDisciplineOf,
  activityGroupOf,
  activityPlaceSearchText,
  placeHasDiscipline,
} from "../data/activityPlaces";
import {
  ACTIVITY_DEFINITIONS,
  ACTIVITY_GROUPS,
  LEGACY_ACTIVITY_ALIASES,
  activityDisciplineFor,
  type ActivityGroupId,
  type ActivityPlace,
  type ActivityPlaceCollection,
  type LegacyActivityId,
  type RecordedActivityId,
} from "../types/activity";

/** Activity ids the bundled catalogue carries, read from the generated meta. */
const DATA_ACTIVITY_IDS = Object.keys(
  ACTIVITY_COUNTS,
) as RecordedActivityId[];

/** The activities collected before the 2026-12 expansion. They stay large. */
const ESTABLISHED_ACTIVITY_IDS = [
  "kayaking",
  "whitewater",
  "tubing",
  "surfing",
  "scuba-diving",
  "hiking",
  "backpacking",
  "alpine-skiing",
  "snowboarding",
  "ski-touring",
  "cross-country-skiing",
  "snowshoeing",
  "sledding",
  "horse-riding",
  "mountain-biking",
  "cycling",
  "via-ferrata",
] as const satisfies readonly RecordedActivityId[];

const ACTIVITY_IDS = new Set<RecordedActivityId>([
  ...ACTIVITY_DEFINITIONS.map((activity) => activity.id),
  ...(Object.keys(LEGACY_ACTIVITY_ALIASES) as LegacyActivityId[]),
]);
const ACTIVITY_GROUP_IDS = ACTIVITY_GROUPS;
const GROUP_CHUNKS = Object.fromEntries(
  ACTIVITY_GROUP_IDS.map((group) => [
    group,
    Array.from({ length: ACTIVITY_CHUNK_COUNT }, (_, chunk) =>
      JSON.parse(
        readFileSync(`public/data/activity/${group}/${chunk}.json`, "utf8"),
      ),
    ) as ActivityPlaceCollection[],
  ]),
) as Record<ActivityGroupId, ActivityPlaceCollection[]>;
const GROUP_DATA = Object.fromEntries(
  ACTIVITY_GROUP_IDS.map((group) => [
    group,
    {
      version: GROUP_CHUNKS[group][0]?.version ?? 2,
      checkedAt: GROUP_CHUNKS[group][0]?.checkedAt ?? "",
      places: GROUP_CHUNKS[group].flatMap((chunk) => chunk.places),
    },
  ]),
) as Record<ActivityGroupId, ActivityPlaceCollection>;
const ACTIVITY_PLACES = ACTIVITY_GROUP_IDS.flatMap(
  (group) => GROUP_DATA[group].places,
);
const ACTIVITY_PLACES_BY_GROUP = new Map(
  ACTIVITY_GROUP_IDS.map((group) => [group, GROUP_DATA[group].places]),
);
const ACTIVITY_PLACES_BY_ACTIVITY = new Map<RecordedActivityId, ActivityPlace[]>(
  DATA_ACTIVITY_IDS.map((activity) => [
    activity,
    ACTIVITY_PLACES.filter((place) => place.activities.includes(activity)),
  ]),
);

describe("activity places", () => {
  it("keeps every place in its stable L2 slug-hash chunk", () => {
    expect(ACTIVITY_CHUNK_COUNT).toBe(4);
    for (const group of ACTIVITY_GROUP_IDS) {
      GROUP_CHUNKS[group].forEach((chunk, index) => {
        for (const place of chunk.places) {
          expect(activityChunkForSlug(place.slug), place.slug).toBe(index);
        }
      });
    }
  });

  it("publishes the seven-category taxonomy with its verified data-backed disciplines", () => {
    expect(ACTIVITY_PLACES).toHaveLength(ACTIVITY_META.count);
    expect(ACTIVITY_META.count).toBeGreaterThanOrEqual(5_000);
    expect(ACTIVITY_META.countries).toBeGreaterThanOrEqual(40);
    expect(ACTIVITY_META.generatedCount).toBeGreaterThan(0);

    /* Via ferrata is no longer an activity layer. The Climbing category is
       drawn from the crag, ferrata and alpine catalogues, not these bundles. */
    expect(ACTIVITY_GROUP_COUNTS.climbing).toBe(0);
    expect(ACTIVITY_GROUP_COUNTS["mountains-trails"]).toBeGreaterThan(200);
    expect(ACTIVITY_GROUP_COUNTS.water).toBeGreaterThan(300);
    expect(ACTIVITY_GROUP_COUNTS["cycling-riding"]).toBeGreaterThan(1_000);
    expect(ACTIVITY_GROUP_COUNTS["snow-ice"]).toBeGreaterThan(300);
    expect(ACTIVITY_GROUP_COUNTS.caving).toBe(0);
    expect(ACTIVITY_GROUP_COUNTS.air).toBeGreaterThan(2_000);

    expect(
      ACTIVITY_GROUP_IDS.reduce(
        (total, group) => total + ACTIVITY_GROUP_COUNTS[group],
        0,
      ),
    ).toBe(ACTIVITY_META.count);

    for (const group of ACTIVITY_GROUP_IDS) {
      expect(ACTIVITY_PLACES_BY_GROUP.get(group), group).toHaveLength(
        ACTIVITY_GROUP_COUNTS[group],
      );
      for (const place of GROUP_DATA[group].places) {
        expect(activityGroupOf(place), place.slug).toBe(group);
      }
    }

    /* The structure is complete even where no POIs exist yet: seven groups and
       forty-one disciplines, each with a unique id and label. Hidden entries
       keep source records countable without showing a filter row. */
    expect(ACTIVITY_DEFINITIONS).toHaveLength(41);
    expect(new Set(ACTIVITY_DEFINITIONS.map((activity) => activity.id)).size).toBe(
      ACTIVITY_DEFINITIONS.length,
    );
    expect(
      new Set(ACTIVITY_DEFINITIONS.map((activity) => activity.label)).size,
    ).toBe(ACTIVITY_DEFINITIONS.length);
    for (const activity of ACTIVITY_DEFINITIONS) {
      expect(ACTIVITY_GROUP_IDS, activity.id).toContain(activity.group);
    }

    /* Every bundled source activity is a canonical discipline or an explicit
       legacy alias. A discipline can be empty after the gate; its count must
       still match the payload, and no unverified record may remain. */
    expect(ACTIVITY_META.activities).toBe(DATA_ACTIVITY_IDS.length);
    expect(DATA_ACTIVITY_IDS.length).toBeGreaterThanOrEqual(30);
    for (const activity of DATA_ACTIVITY_IDS) {
      expect(ACTIVITY_IDS.has(activity), activity).toBe(true);
      const count = ACTIVITY_COUNTS[activity] ?? 0;
      expect(
        ACTIVITY_PLACES_BY_ACTIVITY.get(activity)?.length ?? 0,
        activity,
      ).toBe(count);
      expect(
        ACTIVITY_PLACES.filter((place) => place.activities[0] === activity),
        `${activity} primary records`,
      ).toHaveLength(ACTIVITY_PRIMARY_COUNTS[activity] ?? 0);
    }
    /* The gate can empty an established discipline; at least several remain
       large enough to exercise the full map and filters. */
    const large = ESTABLISHED_ACTIVITY_IDS.filter(
      (activity) => (ACTIVITY_COUNTS[activity] ?? 0) >= 40,
    );
    expect(large.length).toBeGreaterThanOrEqual(8);

    /* A discipline with no activity-place collection yet is valid structure,
       not a failure. It must still have zero published activity places. Some
       of these (the climbing styles and peak bagging) are populated by the
       climbing-spot and summit layers instead. */
    const dataDisciplines = new Set(
      DATA_ACTIVITY_IDS.map((activity) => activityDisciplineFor(activity)),
    );
    let emptyDisciplines = 0;
    for (const activity of ACTIVITY_DEFINITIONS) {
      if (dataDisciplines.has(activity.id)) continue;
      emptyDisciplines += 1;
      expect(
        ACTIVITY_PLACES.filter((place) =>
          placeHasDiscipline(place, activity.id),
        ),
        activity.id,
      ).toHaveLength(0);
    }
    /* 10 disciplines have no activity-place collection. The climbing styles,
       peak bagging and the caving rows are populated by their own catalogue
       layers; winter mountaineering is a genuine empty slot. */
    expect(emptyDisciplines).toBe(10);
  });

  it("keeps identity, sources and coordinates complete", () => {
    const slugs = new Set<string>();
    const names = new Set<string>();
    for (const place of ACTIVITY_PLACES) {
      expect(place.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slugs.has(place.slug), place.slug).toBe(false);
      slugs.add(place.slug);
      /* Same-named runs and trails are distinct when they are in different
         places; only a name at the same coordinate is a duplicate identity. */
      const nameKey = `${place.name.toLowerCase()}|${place.country.toLowerCase()}|${Math.round(place.lat * 100)}|${Math.round(place.lon * 100)}`;
      expect(names.has(nameKey), `${place.name} (${place.country})`).toBe(false);
      names.add(nameKey);

      expect(place.name.trim()).not.toBe("");
      expect(place.country.trim()).not.toBe("");
      expect(place.region.trim()).not.toBe("");
      expect(place.summary.trim()).not.toBe("");
      expect(place.access.trim()).not.toBe("");
      expect(place.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(place.lat).toBeGreaterThanOrEqual(-90);
      expect(place.lat).toBeLessThanOrEqual(90);
      expect(place.lon).toBeGreaterThanOrEqual(-180);
      expect(place.lon).toBeLessThanOrEqual(180);
      expect(`${place.lat},${place.lon}`).not.toBe("0,0");
      expect(place.activities.length).toBeGreaterThan(0);
      expect(new Set(place.activities).size).toBe(place.activities.length);
      for (const activity of place.activities) {
        expect(ACTIVITY_IDS.has(activity), `${place.slug}:${activity}`).toBe(true);
      }

      expect(place.sources.length).toBeGreaterThan(0);
      for (const source of place.sources) {
        expect(source.label.trim()).not.toBe("");
        expect(source.url).toMatch(/^https:\/\//);
        expect(source.license.trim()).not.toBe("");
        expect(["official", "reference", "map"]).toContain(source.kind);
      }
    }
    /* This test makes one assertion per source field for all 29k records. On a
       cold, shared CI worker the loop can exceed the 5s default even when every
       assertion passes; the timeout is a budget for the loop, not a weaker
       assertion. */
  }, 15_000);

  it("keeps facilities and tour products out of the activity layer", () => {
    for (const place of ACTIVITY_PLACES) {
      const reason = facilityNameReason(place.name);
      expect(reason, `${place.name}: ${reason}`).toBeNull();
    }
  });

  it("lets one place belong to several activities without duplicating it", () => {
    const shared = ACTIVITY_PLACES.filter((place) => place.activities.length > 1);
    expect(shared.length).toBeGreaterThan(0);
    const multiple = shared[0];
    for (const activity of multiple.activities) {
      expect(ACTIVITY_PLACES_BY_ACTIVITY.get(activity)).toContain(multiple);
    }
  });

  it("folds legacy activity ids into their modern disciplines and groups", () => {
    expect(activityDisciplineCount("water", "kayaking")).toBe(
      (ACTIVITY_COUNTS.kayaking ?? 0) + (ACTIVITY_COUNTS.whitewater ?? 0),
    );
    expect(activityDisciplineCount("snow-ice", "skiing")).toBe(
      ACTIVITY_COUNTS["alpine-skiing"] ?? 0,
    );
    expect(
      activityDisciplineCount("cycling-riding", "horseback-riding"),
    ).toBe(ACTIVITY_COUNTS["horse-riding"] ?? 0);

    const whitewater = ACTIVITY_PLACES.filter((place) =>
      place.activities.includes("whitewater"),
    );
    expect(whitewater.length).toBeGreaterThan(0);
    for (const place of whitewater) {
      expect(activityGroupOf(place), place.slug).toBe("water");
      expect(placeHasDiscipline(place, "kayaking"), place.slug).toBe(true);
    }

    const alpineSkiing = ACTIVITY_PLACES.filter((place) =>
      place.activities.includes("alpine-skiing"),
    );
    expect(alpineSkiing.length).toBeGreaterThan(0);
    for (const place of alpineSkiing) {
      expect(activityGroupOf(place), place.slug).toBe("snow-ice");
      expect(placeHasDiscipline(place, "skiing"), place.slug).toBe(true);
    }

    const horseRiding = ACTIVITY_PLACES.filter((place) =>
      place.activities.includes("horse-riding"),
    );
    expect(horseRiding.length).toBeGreaterThan(0);
    for (const place of horseRiding) {
      expect(activityGroupOf(place), place.slug).toBe("cycling-riding");
      expect(
        placeHasDiscipline(place, "horseback-riding"),
        place.slug,
      ).toBe(true);
    }

    const hawaii = ACTIVITY_PLACES.find((place) =>
      place.activities.includes("whitewater"),
    );
    expect(hawaii).toBeDefined();
    expect(activityDisciplineOf(hawaii!)).toBe("kayaking");
  });

  it("searches names, regions, countries and activity labels", () => {
    const hawaii = ACTIVITY_PLACES.find((place) =>
      place.activities.includes("whitewater"),
    );
    expect(hawaii).toBeDefined();
    expect(activityPlaceSearchText(hawaii!)).toContain("whitewater");
    expect(activityPlaceSearchText(hawaii!)).toContain(
      hawaii!.country.toLowerCase(),
    );
  });
});
