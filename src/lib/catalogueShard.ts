/**
 * One compressed JSON shard from a generated catalogue.
 *
 * The climbing, cave and photo catalogues all ship as `.json.gz` shards that
 * are fetched on demand. Static hosts disagree about whether a `.gz` asset is
 * served with `Content-Encoding: gzip` (so `fetch` hands back plain text) or as
 * the raw bytes, so the loader sniffs the gzip magic and decompresses only when
 * it has to. The promise is cached per URL: repeated lookups of one shard share
 * a single request, and a failed request is dropped so a later retry can run.
 */
const cache = new Map<string, Promise<unknown>>();

export function loadCatalogueShard<Raw, T = Raw[]>(
  url: string,
  label: string,
  select?: (rows: Raw[]) => T,
): Promise<T> {
  const cached = cache.get(url);
  if (cached) return cached as Promise<T>;

  const pending = (async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The ${label} index returned HTTP ${response.status}.`);
    }
    const compressed = await response.arrayBuffer();
    const bytes = new Uint8Array(compressed);
    let text: string;

    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error(`This browser cannot decompress the ${label} catalogue.`);
      }
      const stream = new Blob([compressed])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      text = await new Response(stream).text();
    } else {
      text = new TextDecoder().decode(bytes);
    }

    const rows = JSON.parse(text) as Raw[];
    return select ? select(rows) : (rows as unknown as T);
  })();

  cache.set(url, pending);
  pending.catch(() => cache.delete(url));
  return pending;
}
