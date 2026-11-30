import { describe, expect, it } from "vitest";
import { freshnessFor, freshnessLabel } from "./freshness";

const now = new Date("2026-11-30T12:00:00.000Z");

describe("source freshness", () => {
  it("treats a recent check as current", () => {
    expect(freshnessFor("2026-11-30", now)).toBe("current");
    expect(freshnessFor("2026-06-15", now)).toBe("current");
  });

  it("flags six to twelve months as due for a re-check", () => {
    expect(freshnessFor("2026-01-01", now)).toBe("aging");
  });

  it("flags more than a year as stale", () => {
    expect(freshnessFor("2025-01-01", now)).toBe("stale");
  });

  it("keeps a missing or invalid date unchecked", () => {
    expect(freshnessFor(undefined, now)).toBe("unknown");
    expect(freshnessFor("not-a-date", now)).toBe("unknown");
    expect(freshnessLabel("unknown")).toBe("Unchecked");
  });
});
