export type Freshness = "current" | "aging" | "stale" | "unknown";

const DAY = 24 * 60 * 60 * 1000;

/**
 * A checked date is evidence, not a permanent guarantee. These thresholds only
 * flag what a reader should re-check; they never rewrite the source date.
 */
export function freshnessFor(
  verifiedAt: string | undefined,
  now: Date = new Date(),
): Freshness {
  if (!verifiedAt) return "unknown";
  const checked = new Date(`${verifiedAt}T00:00:00.000Z`);
  if (Number.isNaN(checked.getTime())) return "unknown";
  const days = Math.floor((now.getTime() - checked.getTime()) / DAY);
  if (days <= 180) return "current";
  if (days <= 365) return "aging";
  return "stale";
}

export function freshnessLabel(value: Freshness): string {
  switch (value) {
    case "current":
      return "Current";
    case "aging":
      return "Re-check due";
    case "stale":
      return "Stale";
    default:
      return "Unchecked";
  }
}

export function freshnessNote(value: Freshness): string {
  switch (value) {
    case "current":
      return "Checked within the last six months.";
    case "aging":
      return "Checked six to twelve months ago.";
    case "stale":
      return "Checked more than a year ago; verify before relying on it.";
    default:
      return "No checked date is recorded for this source.";
  }
}
