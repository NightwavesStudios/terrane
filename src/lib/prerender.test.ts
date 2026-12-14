/**
 * The prerendered fixed pages hold one title, one description, one canonical
 * link and one copy of each social tag, and every tag is marked as the
 * fallback so the client can replace it.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";
import {
  FIXED_PUBLIC_PATHS,
  fixedPageMeta,
  SITE_ORIGIN,
  type PageMeta,
} from "./siteMeta";
import { headTagsFor, prerenderHtml } from "../../scripts/prerender";

const ROOT = process.cwd();
const PAGES = FIXED_PUBLIC_PATHS.filter((pagePath) => pagePath !== "/");

let shell = "";

beforeAll(async () => {
  shell = await readFile(path.join(ROOT, "index.html"), "utf8");
});

function countOf(html: string, pattern: RegExp): number {
  return (html.match(pattern) ?? []).length;
}

describe("prerendered pages", () => {
  it("gives every fixed page one title, one description and one canonical", () => {
    for (const pagePath of PAGES) {
      const meta = fixedPageMeta(pagePath);
      const html = prerenderHtml(shell, meta);
      expect(countOf(html, /<title\b/gi), pagePath).toBe(1);
      expect(countOf(html, /<meta\b[^>]*name="description"/gi), pagePath).toBe(1);
      expect(countOf(html, /<link\b[^>]*rel="canonical"/gi), pagePath).toBe(1);
      expect(countOf(html, /<meta\b[^>]*property="og:title"/gi), pagePath).toBe(1);
      expect(countOf(html, /<meta\b[^>]*name="twitter:card"/gi), pagePath).toBe(1);
      expect(html, pagePath).toContain(`<title data-fallback>${meta.title.replace(/&/g, "&amp;")}</title>`);
      expect(html, pagePath).toContain(`href="${SITE_ORIGIN}${pagePath}"`);
    }
  });

  it("marks every tag it writes as the fallback", () => {
    const html = prerenderHtml(shell, fixedPageMeta("/places"));
    const tags = html.match(/<(title|meta|link)\b[^>]*>/gi) ?? [];
    const head = tags.filter(
      (tag) => tag.includes('rel="canonical"') || tag.includes('name="description"') || tag.includes("og:") || tag.includes("twitter:"),
    );
    expect(head.length).toBeGreaterThan(10);
    for (const tag of head) {
      expect(tag, tag).toContain("data-fallback");
    }
  });

  it("keeps the root free of a canonical link and an og:url", () => {
    const html = prerenderHtml(shell, fixedPageMeta("/"), { canonical: false });
    expect(countOf(html, /<title\b/gi)).toBe(1);
    expect(countOf(html, /<link\b[^>]*rel="canonical"/gi)).toBe(0);
    expect(countOf(html, /property="og:url"/gi)).toBe(0);
    expect(html).toContain("<title data-fallback>Terrane — climbing places on one globe</title>");
  });

  it("escapes a title and a description from the record", () => {
    const meta: PageMeta = {
      title: `A "quoted" name & a <tag>`,
      description: `5 < 6 and "7" & more`,
      path: "/places",
    };
    const html = headTagsFor(meta);
    expect(html).toContain("A &quot;quoted&quot; name &amp; a &lt;tag&gt;");
    expect(html).toContain("5 &lt; 6 and &quot;7&quot; &amp; more");
    expect(html).not.toContain("<tag>");
  });
});
