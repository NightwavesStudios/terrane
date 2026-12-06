import { afterEach, describe, expect, it, vi } from "vitest";

const manifest = {
  version: 1,
  registryVersion: 1,
  generatedAt: "2026-12-06T00:00:00.000Z",
  definition: "test",
  counts: {
    activity: {
      seen: 2,
      verified: 1,
      unverified: 1,
      byDiscipline: {},
      reasons: {},
    },
    climbing: {
      seen: 2,
      verified: 1,
      unverified: 1,
      byDiscipline: {},
      reasons: {},
    },
    cave: { seen: 1, verified: 0, unverified: 1, byDiscipline: {}, reasons: {} },
    peak: { seen: 1, verified: 0, unverified: 1, byDiscipline: {}, reasons: {} },
    totals: { seen: 6, verified: 2, unverified: 4 },
  },
  verified: {
    activity: ["verified-trail"],
    climbing: ["123"],
    cave: [],
    peak: [],
  },
  reasons: {},
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("doability client gate", () => {
  it("filters every loader through the verified manifest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => manifest,
      }),
    );
    const { filterDoability, isDoabilityVerifiedKey, loadDoability } =
      await import("./doability");

    expect(
      await filterDoability("activity", ["verified-trail", "osm-only"], (key) => key),
    ).toEqual(["verified-trail"]);
    expect(await isDoabilityVerifiedKey("climbing", "123")).toBe(true);
    expect(await isDoabilityVerifiedKey("climbing", "456")).toBe(false);
    expect((await loadDoability()).raw.counts.totals.verified).toBe(2);
  });

  it("fails closed when the manifest is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 404, json: async () => ({}) }),
    );
    const { loadDoability } = await import("./doability");
    await expect(loadDoability()).rejects.toThrow("Doability manifest returned 404");
  });
});
