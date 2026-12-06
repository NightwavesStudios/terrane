/**
 * Client gate for doability-verified records.
 *
 * The weekly verifier writes public/data/verification.json. The UI loads that
 * manifest once and filters every catalogue loader through it, so a record that
 * failed verification cannot reappear through search, a map source, a child
 * list or a direct detail route.
 *
 * The gate is fail-closed: if the manifest cannot be loaded, the UI shows no
 * doability records rather than treating an unverified catalogue as safe.
 */

export type DoabilityKind = "activity" | "climbing" | "cave" | "peak";

export interface DoabilitySummary {
  seen: number;
  verified: number;
  unverified: number;
  byDiscipline: Record<
    string,
    { seen: number; verified: number; unverified: number }
  >;
  reasons: Record<string, number>;
}

export interface DoabilityManifest {
  version: number;
  registryVersion: number;
  generatedAt: string;
  definition: string;
  counts: Record<DoabilityKind, DoabilitySummary> & {
    totals: { seen: number; verified: number; unverified: number };
  };
  verified: Record<DoabilityKind, string[]>;
  /** Exact outbound pages for verified records, where the UI can link one. */
  sources?: Partial<
    Record<
      DoabilityKind,
      Record<
        string,
        {
          url: string;
          class: string;
          label?: string | null;
          checkedAt?: string;
        }
      >
    >
  >;
  reasons: Record<string, number>;
}

interface LoadedDoability {
  raw: DoabilityManifest;
  sets: Record<DoabilityKind, Set<string>>;
}

let manifestPromise: Promise<LoadedDoability> | null = null;

interface LegacyDoabilityCounts {
  activities?: DoabilitySummary;
  climbing?: DoabilitySummary;
  caves?: DoabilitySummary;
  peaks?: DoabilitySummary;
}

/** Accept manifests written before the category keys were singularised. */
function normalizeCounts(raw: DoabilityManifest): void {
  const counts = raw.counts as DoabilityManifest["counts"] & LegacyDoabilityCounts;
  if (!counts) return;
  if (counts.activities) counts.activity = counts.activities;
  if (counts.caves) counts.cave = counts.caves;
  if (counts.peaks) counts.peak = counts.peaks;
}

function buildSets(raw: DoabilityManifest): LoadedDoability {
  normalizeCounts(raw);
  return {
    raw,
    sets: {
      activity: new Set(raw.verified?.activity ?? []),
      climbing: new Set(raw.verified?.climbing ?? []),
      cave: new Set(raw.verified?.cave ?? []),
      peak: new Set(raw.verified?.peak ?? []),
    },
  };
}

/**
 * Load and index the public gate. Callers get the same promise for one page
 * lifetime, so the manifest is fetched once even when several map layers load.
 */
export function loadDoability(): Promise<LoadedDoability> {
  if (manifestPromise) return manifestPromise;
  const base = import.meta.env.BASE_URL ?? "/";
  manifestPromise = fetch(`${base}data/verification.json`, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Doability manifest returned ${response.status}.`);
      }
      const raw = (await response.json()) as DoabilityManifest;
      if (!raw.verified || raw.version !== 1) {
        throw new Error("The doability manifest is malformed.");
      }
      return buildSets(raw);
    })
    .catch((error: unknown) => {
      manifestPromise = null;
      throw error;
    });
  return manifestPromise;
}

/**
 * Filter a loaded list through the manifest. A loader that cannot read the
 * manifest should surface the error rather than fall back to an unfiltered
 * catalogue.
 */
export async function filterDoability<T>(
  kind: DoabilityKind,
  items: readonly T[],
  keyOf: (item: T) => string,
): Promise<T[]> {
  const loaded = await loadDoability();
  const set = loaded.sets[kind];
  return items.filter((item) => set.has(keyOf(item)));
}

export async function isDoabilityVerifiedKey(
  kind: DoabilityKind,
  key: string,
): Promise<boolean> {
  const loaded = await loadDoability();
  return loaded.sets[kind].has(key);
}
