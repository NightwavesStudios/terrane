export type Units = "metric" | "imperial";

export function formatElevation(
  metres: number | undefined,
  units: Units = "metric",
  feet?: number | undefined,
): string {
  if (metres === undefined || !Number.isFinite(metres)) return "Unknown";
  if (units === "imperial") {
    const value = feet !== undefined && Number.isFinite(feet) ? feet : metres * 3.28084;
    return `${Math.round(value).toLocaleString("en-US")} ft`;
  }
  return `${Math.round(metres).toLocaleString("en-US")} m`;
}

/** Short straight-line distance in the reader's units. */
export function formatDistance(
  km: number,
  units: Units = "metric",
): string {
  if (!Number.isFinite(km) || km < 0) return "Unknown";

  if (units === "imperial") {
    const miles = km * 0.621371;
    if (miles < 0.1) {
      return `${Math.round(km * 1000 * 3.28084).toLocaleString("en-US")} ft`;
    }
    return `${(miles < 10 ? miles.toFixed(1) : Math.round(miles).toLocaleString("en-US"))} mi`;
  }

  if (km < 1) {
    return `${Math.round(km * 1000).toLocaleString("en-US")} m`;
  }
  return `${(km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString("en-US"))} km`;
}

/** Radius of a device fix, or an empty string when the device omits it. */
export function formatAccuracy(
  metres: number,
  units: Units = "metric",
): string {
  if (!Number.isFinite(metres) || metres <= 0) return "";
  if (units === "imperial") {
    return `±${Math.round(metres * 3.28084).toLocaleString("en-US")} ft`;
  }
  return `±${Math.round(metres).toLocaleString("en-US")} m`;
}

export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}
