/**
 * Attach a sourced Wikimedia Commons photograph to cave pages.
 *
 * The cave catalogue comes from OpenStreetMap via Cave World Map. A minority of
 * its entrances carry the OSM `wikidata` or `wikipedia` tag, which is the source
 * saying which item the entrance is. The access audit also matches some records
 * to a Wikidata show-cave item by name or coordinate; that item is used here
 * only for the photo, not as an OSM tag. The photograph comes from the item's
 * P18, through the article's Wikidata item when the source names an article.
 *
 * No name search, no coordinate radius and no parent photograph. A cave the
 * source did not identify is left without a photo rather than given a nearby
 * one, and the page says nothing about conditions or access.
 *
 * Usage:
 *   node scripts/sync-cave-photos.mjs
 *
 * Images stay on upload.wikimedia.org as 1280 px thumbnails; the credit links
 * the Commons file page. Modules are sharded into 32 hash buckets by cave key.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import process from "node:process";
import {
  altFrom,
  COMMONS_API,
  licenceTable,
  resolveEntities,
  resolveImages,
  resolveTitles,
  THUMB_WIDTH,
  writePhotoShards,
} from "./lib/photo-source.mjs";

const DATA_DIR = "data/caves";
const SNAPSHOT = "data/cave-photos.json";
const MODULE_DIR = "src/data/cavePhotos";
const SHARD_COUNT = 32;

/** `en:Cave`, `de:Höhle` or a bare title; the tag's own wiki is the identity. */
function splitWikipediaTag(tag) {
  const separator = tag.indexOf(":");
  if (separator > 0) {
    const language = tag.slice(0, separator);
    if (/^[a-z]{2,3}(?:-[a-z]+)?$/i.test(language)) {
      return { language: language.toLowerCase(), title: tag.slice(separator + 1) };
    }
  }
  return { language: "en", title: tag };
}

function titleOf(tag) {
  return splitWikipediaTag(tag).title.replace(/_/g, " ");
}

async function loadSystems() {
  const systems = new Map();
  const files = (await readdir(DATA_DIR))
    .filter((name) => name.endsWith(".json"))
    .sort();
  for (const file of files) {
    const rows = JSON.parse(await readFile(`${DATA_DIR}/${file}`, "utf8"));
    for (const row of rows) {
      const [
        name,
        ,
        country,
        lat,
        lon,
        ,
        ,
        ,
        ,
        wikipedia,
        wikidata,
        ,
        ,
        ,
        ,
        ,
        ,
        ,
        ,
        systemKey,
        ,
        systemName,
      ] = row;
      const accessQid = row[25];
      let system = systems.get(systemKey);
      if (!system) {
        system = {
          key: systemKey,
          name: systemName || name || "Unnamed cave",
          country,
          lat,
          lon,
          published: false,
          accessQid: null,
          wikidata: [],
          articles: [],
        };
        systems.set(systemKey, system);
      }
      /* The page only exists for a system with an admitted identity and
         positive public-access evidence. */
      if ((row[22] === 0 || row[22] === 1) && row[23] === 0) {
        system.published = true;
      }
      if (typeof accessQid === "string" && /^Q\d+$/.test(accessQid)) {
        system.accessQid = accessQid;
      }
      if (typeof wikidata === "string" && /^Q\d+$/.test(wikidata)) {
        if (!system.wikidata.includes(wikidata)) system.wikidata.push(wikidata);
      }
      if (wikipedia) {
        const tag = splitWikipediaTag(wikipedia);
        system.articles.push(tag);
      }
    }
  }
  return [...systems.values()];
}

async function main() {
  const systems = await loadSystems();
  console.log(`Cave systems: ${systems.length}.`);

  /* A wikipedia tag can be in any language, so resolve each wiki separately.
     The returned item is still the exact article the OSM record names. */
  const articlesByLanguage = new Map();
  for (const system of systems) {
    if (!system.published) continue;
    for (const article of system.articles) {
      const list = articlesByLanguage.get(article.language) ?? [];
      list.push(article.title.replace(/_/g, " "));
      articlesByLanguage.set(article.language, list);
    }
  }
  const resolvedArticles = new Map();
  for (const [language, titles] of articlesByLanguage) {
    const endpoint = `https://${language}.wikipedia.org/w/api.php`;
    const byTitle = await resolveTitles(titles, endpoint);
    for (const [title, hit] of byTitle) {
      resolvedArticles.set(`${language}:${title.toLowerCase()}`, hit);
    }
    console.log(`  ${language}: ${byTitle.size} of ${new Set(titles).size} titles resolve.`);
  }

  const directQids = systems.flatMap((system) => [
    ...system.wikidata,
    ...(system.accessQid ? [system.accessQid] : []),
  ]);
  const articleQids = systems.flatMap((system) =>
    system.articles
      .map((article) =>
        resolvedArticles.get(
          `${article.language}:${article.title.replace(/_/g, " ").toLowerCase()}`,
        ),
      )
      .filter(Boolean)
      .map((hit) => hit.qid),
  );
  const qids = [...directQids, ...articleQids];
  console.log(`Resolving ${new Set(qids).size} cave items…`);
  const entities = await resolveEntities(qids);

  const rejected = { noItem: 0, unpublished: 0, noImage: 0, image: 0 };
  const chosen = [];
  for (const system of systems) {
    if (!system.published) {
      rejected.unpublished += 1;
      continue;
    }
    if (!system.wikidata.length && !system.articles.length && !system.accessQid) {
      rejected.noItem += 1;
      continue;
    }
    let qid = system.wikidata.find((candidate) => entities.get(candidate)?.images.length);
    if (!qid && system.accessQid && entities.get(system.accessQid)?.images.length) {
      qid = system.accessQid;
    }
    if (!qid) {
      for (const article of system.articles) {
        const key = `${article.language}:${article.title.replace(/_/g, " ").toLowerCase()}`;
        const hit = resolvedArticles.get(key);
        if (hit && entities.get(hit.qid)?.images.length) {
          qid = hit.qid;
          break;
        }
      }
    }
    if (!qid) {
      rejected.noImage += 1;
      continue;
    }
    chosen.push({ system, qid, entity: entities.get(qid) });
  }

  const imageNames = chosen.flatMap(({ entity }) => entity.images.slice(0, 3));
  console.log(`Fetching ${new Set(imageNames).size} Commons files…`);
  const images = await resolveImages(imageNames);

  const photos = [];
  for (const { system, qid, entity } of chosen) {
    const image = entity.images
      .map((name) => images.get(name))
      .find((value) => value && value.width && value.height);
    if (!image) {
      rejected.image += 1;
      continue;
    }
    const caption = system.country
      ? `${system.name}, ${system.country}`
      : system.name;
    photos.push({
      slug: system.key,
      key: system.key,
      name: system.name,
      qid,
      title: image.title,
      thumbnailUrl: image.thumbnailUrl,
      width: image.width,
      height: image.height,
      caption,
      alt: altFrom(image.description, caption),
      credit: image.credit,
      licence: image.licence,
      licenceUrl: image.licenceUrl,
      filePage: image.filePage,
    });
  }

  photos.sort((left, right) => left.slug.localeCompare(right.slug));
  const licences = licenceTable(photos);
  const withIdentity = systems.filter(
    (system) => system.wikidata.length || system.articles.length || system.accessQid,
  ).length;
  const publishedWithIdentity = systems.filter(
    (system) =>
      system.published &&
      (system.wikidata.length || system.articles.length || system.accessQid),
  ).length;

  await writeFile(
    SNAPSHOT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString().slice(0, 10),
        source: "Wikimedia Commons",
        endpoint: COMMONS_API,
        resolution: {
          method: "OSM wikidata/wikipedia tag, or the access audit's show-cave item",
          directWikidata: systems.filter((system) => system.wikidata.length).length,
          wikipediaTag: systems.filter((system) => system.articles.length).length,
          withIdentity,
          publishedWithIdentity,
        },
        counts: { systems: systems.length, withPhoto: photos.length, rejected },
        licences,
        records: photos,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  await writePhotoShards({
    moduleDir: MODULE_DIR,
    photos,
    shardCount: SHARD_COUNT,
    metaName: "CAVE_PHOTOS_META",
    bucketFunctionName: "cavePhotoBucket",
    loaderFunctionName: "cavePhotoFor",
    docComment:
      "Photographs for public-access cave pages whose OSM record names a " +
      "Wikidata item or Wikipedia article, or whose show-cave item the access " +
      "audit matched. Keyed by the cave system key.",
    meta: {
      checkedAt: new Date().toISOString().slice(0, 10),
      source: "Wikimedia Commons",
      sourceUrl: "https://commons.wikimedia.org/",
      count: photos.length,
      thumbnailWidth: THUMB_WIDTH,
      bucketCount: SHARD_COUNT,
    },
  });

  console.log(
    `Photos: ${photos.length} of ${systems.length} cave systems (${withIdentity} carry an identity tag).`,
  );
  console.log(`Rejected: ${JSON.stringify(rejected)}`);
  console.log(`Wrote ${MODULE_DIR} and ${SNAPSHOT}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
