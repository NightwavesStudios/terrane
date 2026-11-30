import { describe, expect, it } from "vitest";
import { formatAccuracy, formatDistance, formatElevation } from "./format";

describe("formatElevation", () => {
  it("uses the source feet value when one is available", () => {
    expect(formatElevation(1344.5, "imperial", 4411)).toBe("4,411 ft");
  });

  it("converts metres to rounded feet when the source has no feet value", () => {
    expect(formatElevation(1000, "imperial")).toBe("3,281 ft");
  });

  it("uses rounded metres for the metric setting", () => {
    expect(formatElevation(4411 / 3.28084, "metric", 4411)).toBe("1,344 m");
  });

  it("keeps a missing elevation explicit", () => {
    expect(formatElevation(undefined, "imperial")).toBe("Unknown");
  });
});

describe("formatDistance", () => {
  it("uses metres and kilometres for a metric reader", () => {
    expect(formatDistance(0.05, "metric")).toBe("50 m");
    expect(formatDistance(4.24, "metric")).toBe("4.2 km");
    expect(formatDistance(12.6, "metric")).toBe("13 km");
  });

  it("uses feet and miles for an imperial reader", () => {
    expect(formatDistance(0.01, "imperial")).toBe("33 ft");
    expect(formatDistance(4.24, "imperial")).toBe("2.6 mi");
    expect(formatDistance(123.4, "imperial")).toBe("77 mi");
  });

  it("keeps an invalid distance explicit", () => {
    expect(formatDistance(Number.NaN)).toBe("Unknown");
    expect(formatDistance(-1)).toBe("Unknown");
  });
});

describe("formatAccuracy", () => {
  it("formats the device radius in the reader's units", () => {
    expect(formatAccuracy(12.4, "metric")).toBe("±12 m");
    expect(formatAccuracy(12.4, "imperial")).toBe("±41 ft");
  });

  it("stays empty when the device does not report accuracy", () => {
    expect(formatAccuracy(0)).toBe("");
  });
});
