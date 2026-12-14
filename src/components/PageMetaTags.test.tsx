// @vitest-environment jsdom
/**
 * The head tags reach the document head in a DOM, and a page change replaces
 * them.
 *
 * The static-markup test proves each page renders its tags; this one proves
 * React moves them into `<head>`, which is what a browser and a crawler that
 * runs JavaScript see. It runs in jsdom, not a real browser.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import PageMetaTags from "./PageMetaTags";
import { fixedPageMeta, SITE_ORIGIN } from "../lib/siteMeta";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(pagePath: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<PageMetaTags meta={fixedPageMeta(pagePath)} />);
  });
}

/**
 * Put the static fallback tags from `index.html` in the head, as a browser
 * does before the app runs.
 */
function seedFallbackTags() {
  const html = readFileSync(path.join(process.cwd(), "index.html"), "utf8");
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const tags = Array.from(
    parsed.head.querySelectorAll("[data-fallback]"),
  );
  for (const tag of tags) {
    document.head.appendChild(document.importNode(tag, true));
  }
  return tags.length;
}

/** The number of head tags for each kind of tag a page owns. */
function headCounts() {
  return {
    title: document.head.querySelectorAll("title").length,
    description: document.head.querySelectorAll('meta[name="description"]')
      .length,
    canonical: document.head.querySelectorAll('link[rel="canonical"]').length,
    ogTitle: document.head.querySelectorAll('meta[property="og:title"]').length,
    ogImage: document.head.querySelectorAll('meta[property="og:image"]').length,
    twitterCard: document.head.querySelectorAll('meta[name="twitter:card"]')
      .length,
  };
}

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

describe("PageMetaTags", () => {
  it("puts the title, description, canonical link and social cards in the head", () => {
    mount("/places");
    expect(document.title).toBe("Climbing places — Terrane");
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content"),
    ).toBeTruthy();
    expect(
      document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href"),
    ).toBe(`${SITE_ORIGIN}/places`);
    expect(
      document.head
        .querySelector('meta[property="og:image"]')
        ?.getAttribute("content"),
    ).toContain("/icon-180.png");
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content"),
    ).toBe("index, follow");
  });

  it("replaces the head tags when the page changes", () => {
    mount("/places");
    act(() => {
      root!.render(<PageMetaTags meta={fixedPageMeta("/caving")} />);
    });
    expect(document.title).toBe(fixedPageMeta("/caving").title);
    expect(document.head.querySelectorAll("title").length).toBe(1);
    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toBe(`${SITE_ORIGIN}/caving`);
  });

  it("keeps a private page out of the index", () => {
    mount("/settings");
    expect(document.title).toBe("Settings — Terrane");
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content"),
    ).toBe("noindex, nofollow");
  });

  it("leaves one title, one description and one social set after the fallback", () => {
    expect(seedFallbackTags()).toBeGreaterThan(0);
    expect(headCounts().title).toBe(1);

    mount("/climbing");
    expect(headCounts()).toEqual({
      title: 1,
      description: 1,
      canonical: 1,
      ogTitle: 1,
      ogImage: 1,
      twitterCard: 1,
    });
    expect(document.title).toBe(fixedPageMeta("/climbing").title);
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content"),
    ).toBe(fixedPageMeta("/climbing").description);
  });

  it("does the same on the caving page", () => {
    seedFallbackTags();
    mount("/caving");
    expect(headCounts()).toEqual({
      title: 1,
      description: 1,
      canonical: 1,
      ogTitle: 1,
      ogImage: 1,
      twitterCard: 1,
    });
    expect(document.title).toBe(fixedPageMeta("/caving").title);
  });
});
