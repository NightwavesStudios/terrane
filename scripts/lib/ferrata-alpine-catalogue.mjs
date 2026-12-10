/**
 * Read the via ferrata and alpine catalogues the app ships.
 *
 * The app loads these shards in the browser with `import.meta.glob`; a Node
 * script cannot run that. This module reads the same `catalog.json` shard maps
 * and passes every shard's `items` through the same row functions the client
 * loaders use (`src/lib/catalogueRows.ts`), bundled with esbuild. The gate
 * therefore resolves the published rows, not a second copy of the rules.
 *
 * The published count is compared with the catalogue count the loaders export
 * as FERRATA_COUNT and ALPINE_COUNT, so a broken shard map fails here instead
 * of shrinking the catalogue quietly.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { importBundledModule } from "./script-utils.mjs";

let shapingPromise = null;

function shaping(root) {
  if (!shapingPromise) {
    shapingPromise = importBundledModule(
      root,
      "poi-catalogue-rows",
      [
        'export { ferrataRoutesFromItems, alpineObjectivesFromItems } from "./src/lib/catalogueRows.ts";',
        "",
      ].join("\n"),
    );
  }
  return shapingPromise;
}

function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}

function assertPublished(catalogue, expected, actual) {
  if (expected !== actual) {
    throw new Error(
      `The ${catalogue} catalogue count is ${expected} but the shards resolve ${actual} published rows.`,
    );
  }
}

/** Every published ferrata route, through the client loader's row rules. */
export async function loadFerrataCatalogue(root) {
  const { ferrataRoutesFromItems } = await shaping(root);
  const dir = path.join(root, "src", "data", "ferrata");
  const catalog = readJson(path.join(dir, "catalog.json"));
  const routes = [];
  for (const shardPath of Object.values(catalog.shards ?? {})) {
    const shard = readJson(path.join(dir, shardPath));
    routes.push(...ferrataRoutesFromItems(shard.items));
  }
  assertPublished("ferrata", catalog.count, routes.length);
  return { catalog, routes };
}

/** Every published alpine objective, through the client loader's row rules. */
export async function loadAlpineCatalogue(root) {
  const { alpineObjectivesFromItems } = await shaping(root);
  const dir = path.join(root, "src", "data", "alpine");
  const catalog = readJson(path.join(dir, "catalog.json"));
  const objectives = [];
  for (const shardPath of Object.values(catalog.shards ?? {})) {
    const shard = readJson(path.join(dir, shardPath));
    objectives.push(...alpineObjectivesFromItems(shard.items));
  }
  assertPublished("alpine", catalog.count, objectives.length);
  return { catalog, objectives };
}
