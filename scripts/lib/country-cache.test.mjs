import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadCountryBoundaries } from "./country-cache.mjs";

const emptyBoundaries = { type: "FeatureCollection", features: [] };

describe("country boundary cache", () => {
  it("fetches instead of throwing when the cache directory is absent", async () => {
    const cacheDir = path.join(
      mkdtempSync(path.join(os.tmpdir(), "terrane-cache-")),
      "not-created",
    );
    let calls = 0;
    const result = await loadCountryBoundaries({
      cacheDir,
      userAgent: "test",
      fetchImpl: async (url) => {
        calls += 1;
        expect(String(url)).toContain("ne_50m_admin_0_countries.geojson");
        return { ok: true, json: async () => emptyBoundaries };
      },
    });
    expect(calls).toBe(1);
    expect(result).toEqual(emptyBoundaries);
  });

  it("uses the newest cached file without fetching", async () => {
    const cacheDir = mkdtempSync(path.join(os.tmpdir(), "terrane-cache-"));
    writeFileSync(
      path.join(cacheDir, "countries-2025.geojson"),
      JSON.stringify({ type: "FeatureCollection", features: [{ old: true }] }),
    );
    writeFileSync(
      path.join(cacheDir, "countries-2026.geojson"),
      JSON.stringify(emptyBoundaries),
    );
    const result = await loadCountryBoundaries({
      cacheDir,
      userAgent: "test",
      fetchImpl: async () => {
        throw new Error("cached boundaries must not be fetched again");
      },
    });
    expect(result).toEqual(emptyBoundaries);
  });

  it("reports a failed boundary fetch instead of returning empty geometry", async () => {
    const cacheDir = path.join(
      mkdtempSync(path.join(os.tmpdir(), "terrane-cache-")),
      "not-created",
    );
    await expect(
      loadCountryBoundaries({
        cacheDir,
        userAgent: "test",
        fetchImpl: async () => ({ ok: false, status: 503 }),
      }),
    ).rejects.toThrow("503");
  });
});
