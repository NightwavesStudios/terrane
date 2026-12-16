// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import path from "node:path";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClimbingSpot } from "../lib/climbingSpots";
import { LocationProvider } from "../state/LocationContext";
import { RecordProvider } from "../state/RecordContext";
import ExplorePage from "./ExplorePage";
import PlacesPage from "./PlacesPage";

/**
 * The rendered climbing discovery surface.
 *
 * The list test mounts the real `PlacesPage` with a fixture of mixed-evidence
 * rows, so ordering, the "OSM only" badge and the evidence filter are checked
 * in the DOM a reader sees. The count test mounts the real `ExplorePage` with
 * the committed shards through the real loader and the real fetch shape, so the
 * four "areas you can X" numbers come from the data, not from a fixture.
 *
 * This file is plain `.ts` with `createElement`, so it runs under the vitest
 * config already in the repository; the docblock above switches only this file
 * to jsdom.
 */

const shared = vi.hoisted(() => ({
  /** When set, the page loader returns this fixture instead of the shards. */
  fixture: null as null | unknown[],
}));

vi.mock("../lib/climbingSpots", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/climbingSpots")>();
  return {
    ...actual,
    loadClimbingSpots: () => {
      if (shared.fixture) return Promise.resolve(shared.fixture);
      return actual.loadClimbingSpots();
    },
  };
});

/* The globe needs WebGL, which jsdom does not have. Its panels are the surface
   under test, so the map is replaced by a stub that reports one settled view:
   that is the signal the page uses to ask for the map's cells. */
vi.mock("../components/MapGlobe", async () => {
  const { useEffect } = await import("react");
  return {
    default: (props: { onView?: (bounds: unknown, zoom: number) => void }) => {
      const { onView } = props;
      useEffect(() => {
        onView?.({ west: -180, south: -85, east: 180, north: 85 }, 5);
      }, [onView]);
      return null;
    },
  };
});

/* The map's cells are files made at build time, which jsdom cannot fetch. The
   loader is replaced by the same projection the build makes: one cell holding
   every published map point, read through the real shard loader, so the counts
   under test still come from the committed data and not from a fixture. */
vi.mock("../lib/mapCells", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/mapCells")>();
  const { loadClimbingSpots } = await import("../lib/climbingSpots");
  return {
    ...actual,
    loadMapCellIndex: async () => ({
      cell: 6,
      columns: 60,
      rows: 30,
      counts: new Map([
        [
          "0-15",
          { spot: 10_555, ferrata: 0, alpine: 0, cave: 0, biking: 0, surf: 0 },
        ],
      ]),
      shapeCell: 1,
      shapeColumns: 360,
      shapeRows: 180,
      shapes: new Map(),
    }),
    loadMapCell: async () => ({
      spots: (await loadClimbingSpots()).filter(
        (spot) => spot.mapPoint && spot.coordinateQuality === "mapped",
      ),
      ferrata: [],
      alpine: [],
      caves: [],
      trails: [],
      areas: [],
      surfBreaks: [],
    }),
  };
});

let root: Root | null = null;
let container: HTMLDivElement | null = null;
const realFetch = globalThis.fetch;

function makeSpot(input: {
  name: string;
  key: string;
  doabilityVerified: boolean;
}): ClimbingSpot {
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const osmOnly = !input.doabilityVerified;
  const sourceUrl = osmOnly
    ? "https://www.openstreetmap.org/node/900001"
    : `https://www.mountainproject.com/area/${input.key}`;
  return {
    slug: `${slug}-${input.key}`,
    name: input.name,
    sectorLabel: false,
    key: input.key,
    country: "Testland",
    region: "",
    lat: 45.1,
    lon: 6.2,
    coordinateQuality: "mapped",
    verification: osmOnly ? "recorded" : "verified",
    verifiedArticle: null,
    climbTotal: 4,
    hasRecordedClimbs: true,
    mapPoint: true,
    kind: "crag",
    parentKey: null,
    childBuckets: [],
    disciplines: [{ id: "sport", count: 4 }],
    mountainProjectId: osmOnly ? null : input.key,
    mountainProjectUrl: sourceUrl,
    openBetaUrl: osmOnly ? null : sourceUrl,
    sourceUrl,
    sourceTier: osmOnly ? 2 : 1,
    doabilityVerified: input.doabilityVerified,
    doabilitySource: null,
    searchText: `${input.name} testland`.toLowerCase(),
  };
}

/* The OSM-only row is loaded first and sorts first by name, so a verified row
   that sorts above it can only do so through the evidence rank. */
const fixture: ClimbingSpot[] = [
  makeSpot({ name: "Aiguille Fixture", key: "100001", doabilityVerified: false }),
  makeSpot({ name: "Bastion Fixture", key: "100002", doabilityVerified: true }),
];

function withProviders(route: string, page: ReactElement): ReactElement {
  return createElement(
    MemoryRouter,
    { initialEntries: [route] },
    createElement(
      LocationProvider,
      null,
      createElement(RecordProvider, null, page),
    ),
  );
}

async function mount(element: ReactElement): Promise<HTMLDivElement> {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(element);
  });
  return container;
}

async function waitFor(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (check()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

function rowNames(element: ParentNode): string[] {
  return [...element.querySelectorAll(".list-index__row h2")].map(
    (heading) => heading.textContent ?? "",
  );
}

function buttonByText(
  element: ParentNode,
  text: string,
): HTMLButtonElement | undefined {
  return [...element.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => (button.textContent ?? "").includes(text),
  );
}

function disciplineButton(
  element: ParentNode,
  label: string,
): HTMLButtonElement | undefined {
  return [
    ...element.querySelectorAll<HTMLButtonElement>(
      ".globe-category__discipline",
    ),
  ].find((button) => (button.textContent ?? "").startsWith(label));
}

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  /* The shards are fetched as `/data/climbing-spots/<n>.json.gz`. Serve the
     committed plain-text shard for the same bucket so the real loader, its
     gate and the real component all run. */
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    const match = /^\/data\/climbing-spots\/(\d+)\.json\.gz$/.exec(url.pathname);
    if (!match) return new Response("not found", { status: 404 });
    const text = await readFile(
      path.join(process.cwd(), "data", "climbing-spots", `${match[1]}.json`),
      "utf8",
    );
    return new Response(text, { status: 200 });
  }) as typeof fetch;
});

afterEach(async () => {
  shared.fixture = null;
  if (root) {
    await act(async () => {
      root!.unmount();
    });
  }
  root = null;
  container?.remove();
  container = null;
  globalThis.fetch = realFetch;
});

describe("rendered climbing discovery", () => {
  it("lists OSM-only rows with their badge and ranks verified above them", async () => {
    shared.fixture = fixture;
    const page = await mount(
      withProviders("/climbing", createElement(PlacesPage, { initialTab: "spots" })),
    );

    await waitFor(
      () => rowNames(page).length === 2,
      "the two fixture rows to render",
    );

    /* Default view: both rows, verified first, one badge on the OSM row. */
    expect(rowNames(page)).toEqual(["Bastion Fixture", "Aiguille Fixture"]);
    const badges = [...page.querySelectorAll(".osm-only__badge")];
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toBe("Map data only");
    expect(
      page.querySelector('a[href="/places/aiguille-fixture-100001"]'),
    ).not.toBeNull();
    expect(
      page.querySelector('a[href="/places/bastion-fixture-100002"]'),
    ).not.toBeNull();

    /* Verified only: the OSM-only row leaves, the verified row stays. */
    const verifiedTab = buttonByText(page, "Verified only");
    expect(verifiedTab).toBeDefined();
    await act(async () => {
      verifiedTab!.click();
    });
    await waitFor(
      () => rowNames(page).length === 1,
      "the verified filter to drop the OSM-only row",
    );
    expect(rowNames(page)).toEqual(["Bastion Fixture"]);
    expect(page.querySelectorAll(".osm-only__badge")).toHaveLength(0);
    expect(page.textContent).toContain("Showing 1 of 1 entries");

    /* All restores the OSM-only row; the filter never deletes it. */
    const allTab = buttonByText(page, "All 2");
    expect(allTab).toBeDefined();
    await act(async () => {
      allTab!.click();
    });
    await waitFor(
      () => rowNames(page).length === 2,
      "the default view to restore the OSM-only row",
    );
    expect(page.querySelectorAll(".osm-only__badge")).toHaveLength(1);
  }, 30_000);

  it("renders the four default-view area counts from the committed data", async () => {
    shared.fixture = null;
    const page = await mount(withProviders("/explore", createElement(ExplorePage)));

    await waitFor(
      () => Boolean(buttonByText(page, "Climbing")),
      "the climbing category to render",
    );

    const expand = page.querySelector<HTMLButtonElement>(
      'button[aria-label="Show Climbing disciplines"]',
    );
    expect(expand).not.toBeNull();
    await act(async () => {
      expand!.click();
    });

    await waitFor(
      () => {
        const row = disciplineButton(page, "Bouldering");
        return Boolean(row && row.querySelector("small")?.textContent !== "…");
      },
      "the climbing discipline counts to load",
    );

    const expectCount = (label: string, value: number) => {
      const row = disciplineButton(page, label);
      expect(row, label).toBeDefined();
      expect(row!.querySelector("small")?.textContent, label).toBe(
        value.toLocaleString("en-US"),
      );
    };
    expectCount("Bouldering", 3_064);
    expectCount("Single-Pitched Climbing", 6_689);
    expectCount("Multi-Pitch Climbing", 463);
    expectCount("Ice", 247);

    /* The panel states the badge rule in the same view. */
    expect(page.textContent).toContain("Map data only badge");
  }, 60_000);
});
