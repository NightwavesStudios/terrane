/**
 * The eight fixed public pages, written as real HTML files at build time.
 *
 * A crawler that does not run JavaScript reads `dist/index.html` and nothing
 * else, so it saw the same fallback title on every address. These files give
 * the fixed pages their own title, description, canonical link and social
 * tags in the HTML itself. Each tag carries `data-fallback`, the same mark the
 * static fallback uses, so the client removes it and then renders the tags
 * from the record it shows. The page's own values stay the ones that decide.
 *
 * The root is the one exception. `dist/index.html` is also the file the
 * rewrite sends every deep link to, so it takes the home page's title,
 * description and social tags but no canonical link and no `og:url`: a
 * canonical there would tell a crawler that every place page is the home page.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_SOCIAL_IMAGE,
  FIXED_PUBLIC_PATHS,
  SITE_NAME,
  absoluteUrl,
  fixedPageMeta,
  type PageMeta,
} from "../src/lib/siteMeta";

const FALLBACK_TITLE = /<title\b[^>]*\bdata-fallback\b[^>]*>[\s\S]*?<\/title>/gi;
const FALLBACK_META = /<meta\b[^>]*\bdata-fallback\b[^>]*\/?>/gi;
const FALLBACK_LINK = /<link\b[^>]*\bdata-fallback\b[^>]*\/?>/gi;

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

export interface PrerenderOptions {
  /** False for the root file, which every deep link also receives. */
  canonical?: boolean;
}

/** The head tags for one fixed page, each marked as the fallback. */
export function headTagsFor(meta: PageMeta, options: PrerenderOptions = {}): string {
  const withCanonical = options.canonical ?? true;
  const canonical = absoluteUrl(meta.path);
  const image = absoluteUrl(meta.image ?? DEFAULT_SOCIAL_IMAGE);
  const tags = [
    `<title data-fallback>${escapeText(meta.title)}</title>`,
    `<meta data-fallback name="description" content="${escapeAttribute(meta.description)}" />`,
    `<meta data-fallback name="robots" content="${meta.private ? "noindex, nofollow" : "index, follow"}" />`,
    `<meta data-fallback property="og:site_name" content="${SITE_NAME}" />`,
    `<meta data-fallback property="og:type" content="website" />`,
    `<meta data-fallback property="og:title" content="${escapeAttribute(meta.title)}" />`,
    `<meta data-fallback property="og:description" content="${escapeAttribute(meta.description)}" />`,
    `<meta data-fallback property="og:image" content="${escapeAttribute(image)}" />`,
    `<meta data-fallback name="twitter:card" content="summary" />`,
    `<meta data-fallback name="twitter:title" content="${escapeAttribute(meta.title)}" />`,
    `<meta data-fallback name="twitter:description" content="${escapeAttribute(meta.description)}" />`,
    `<meta data-fallback name="twitter:image" content="${escapeAttribute(image)}" />`,
  ];
  if (withCanonical) {
    tags.splice(2, 0, `<link data-fallback rel="canonical" href="${escapeAttribute(canonical)}" />`);
    tags.splice(3, 0, `<meta data-fallback property="og:url" content="${escapeAttribute(canonical)}" />`);
  }
  return tags.map((tag) => `    ${tag}`).join("\n");
}

/** The app shell with the fallback tags replaced by one page's own tags. */
export function prerenderHtml(
  shell: string,
  meta: PageMeta,
  options: PrerenderOptions = {},
): string {
  if (!shell.includes("</head>")) {
    throw new Error("The app shell has no head to write into.");
  }
  const stripped = shell
    .replace(FALLBACK_TITLE, "")
    .replace(FALLBACK_META, "")
    .replace(FALLBACK_LINK, "");
  return stripped.replace("</head>", `${headTagsFor(meta, options)}\n  </head>`);
}

/**
 * Write the fixed pages into the build output, from the shell Vite emitted.
 * It returns the files it wrote, relative to the output directory.
 */
export async function prerenderSite(distDir: string): Promise<string[]> {
  const shellPath = path.join(distDir, "index.html");
  const shell = await readFile(shellPath, "utf8");
  const written: string[] = [];

  /* The root: the home page's tags, but no canonical and no `og:url`, because
     every deep link without its own file is served from this one file. */
  await writeFile(shellPath, prerenderHtml(shell, fixedPageMeta("/"), { canonical: false }));
  written.push("index.html");

  for (const pagePath of FIXED_PUBLIC_PATHS) {
    if (pagePath === "/") continue;
    const target = path.join(distDir, pagePath, "index.html");
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, prerenderHtml(shell, fixedPageMeta(pagePath)));
    written.push(path.relative(distDir, target));
  }
  return written;
}
