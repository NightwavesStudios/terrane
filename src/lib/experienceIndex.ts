import { EXPERIENCES_META } from "../data/experiencesMeta";
import type {
  ExperienceActivity,
  ExperienceIndexEntry,
} from "../types/experience";

const DATA_ROOT = "/data/experiences";

async function loadBucket(bucket: number): Promise<ExperienceIndexEntry[]> {
  const response = await fetch(`${DATA_ROOT}/${bucket}.json.gz`);
  if (!response.ok) {
    throw new Error(
      `The experience index returned HTTP ${response.status}.`,
    );
  }
  const compressed = await response.arrayBuffer();
  const bytes = new Uint8Array(compressed);
  let text: string;

  /* Some static hosts add Content-Encoding: gzip for a .gz asset. Sniff the
     magic so the client works with either behaviour. */
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("This browser cannot decompress the experience index.");
    }
    const stream = new Blob([compressed])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    text = await new Response(stream).text();
  } else {
    text = new TextDecoder().decode(bytes);
  }

  return JSON.parse(text) as ExperienceIndexEntry[];
}

let allExperiences: Promise<ExperienceIndexEntry[]> | null = null;

/** Load the published experience index once and keep it for the session. */
export function loadExperiences(): Promise<ExperienceIndexEntry[]> {
  if (allExperiences) return allExperiences;

  allExperiences = Promise.all(
    Array.from({ length: EXPERIENCES_META.bucketCount }, (_, bucket) =>
      loadBucket(bucket),
    ),
  )
    .then((buckets) => buckets.flat())
    .catch((error: unknown) => {
      allExperiences = null;
      throw error;
    });

  return allExperiences;
}

export function searchExperiences(
  entries: readonly ExperienceIndexEntry[],
  query: string,
  limit = 20,
): ExperienceIndexEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const matches: ExperienceIndexEntry[] = [];
  for (const entry of entries) {
    if (!entry.searchText.includes(needle)) continue;
    matches.push(entry);
    if (matches.length === limit) break;
  }
  return matches;
}

export function experienceActivityCounts(
  entries: readonly ExperienceIndexEntry[],
): Map<ExperienceActivity, number> {
  const counts = new Map<ExperienceActivity, number>();
  for (const entry of entries) {
    for (const activity of entry.activities) {
      counts.set(activity, (counts.get(activity) ?? 0) + 1);
    }
  }
  return counts;
}
