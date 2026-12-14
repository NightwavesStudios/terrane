import { describe, expect, it } from "vitest";
import {
  areaLevel,
  isContainerArea,
  parseAreaPage,
  rowForArea,
} from "../../scripts/lib/mp-international.mjs";

/**
 * Directory facts from a Mountain Project area page.
 *
 * A continent lists countries. A country is not a climbing point. An area
 * below a country is: it keeps its point, its breadcrumb and its own page, and
 * it starts as source-only evidence until the audit says otherwise.
 */

function page({ title, crumbs, children = [], coords = null }: {
  title: string;
  crumbs: [string, string][];
  children?: [string, string, string][];
  coords?: [number, number] | null;
}) {
  const items = crumbs
    .map(
      ([id, name], index) => `{
        "@type": "ListItem",
        "position": ${index + 1},
        "item": "https://www.mountainproject.com/area/${id}/${name.toLowerCase()}",
        "name": "${name}"
      }`,
    )
    .join(",");
  const rows = children
    .map(
      ([id, slug, name]) =>
        `<div class="lef-nav-row">
           <a href="https://www.mountainproject.com/area/${id}/${slug}">${name}</a>
           <span class="text-warm">12</span>
         </div>`,
    )
    .join("");
  return `<html><head><title>Climbing in ${title}</title></head><body>
    <h1>${title} <span class="hidden-md-down">Climbing</span></h1>
    <script type="application/ld+json">
      {"@context":"http://schema.org","@type":"BreadcrumbList","itemListElement":[${items}]}
    </script>
    ${coords ? `<a href="http://maps.google.com/maps?q=${coords[0]},${coords[1]}&t=h">Map</a>` : ""}
    ${children.length ? `<h3>Areas in ${title}</h3>${rows}` : `<h3>Routes in ${title}</h3>`}
  </body></html>`;
}

describe("Mountain Project international directory", () => {
  it("reads a continent as level 0 and lists its countries", () => {
    const html = page({
      title: "Europe",
      crumbs: [["105907743", "International"]],
      children: [
        ["108057610", "albania", "Albania"],
        ["106781467", "austria", "Austria"],
      ],
    });
    const area = parseAreaPage(html, { id: "106660030", slug: "europe" });
    expect(area.level).toBe(0);
    expect(area.country).toBeNull();
    expect(area.children.map((child: { id: string }) => child.id)).toEqual([
      "108057610",
      "106781467",
    ]);
  });

  it("reads a country as level 1, which is not a climbing point", () => {
    const html = page({
      title: "Spain",
      crumbs: [
        ["105907743", "International"],
        ["106660030", "Europe"],
      ],
      children: [["106798807", "catalonia", "Catalonia"]],
    });
    const area = parseAreaPage(html, { id: "106423314", slug: "spain" });
    expect(area.level).toBe(1);
    expect(area.country).toBeNull();
    expect(areaLevel("106423314", [
      { id: "105907743", name: "International" },
      { id: "106660030", name: "Europe" },
    ])).toBe(1);
  });

  it("reads an area under a country as a point with country and breadcrumb", () => {
    const html = page({
      title: "Montserrat",
      crumbs: [
        ["105907743", "International"],
        ["106660030", "Europe"],
        ["106423314", "Spain"],
      ],
      coords: [41.5931, 1.8375],
    });
    const area = parseAreaPage(html, {
      id: "106798807",
      slug: "montserrat",
    });
    expect(area).toMatchObject({
      name: "Montserrat",
      level: 2,
      country: "Spain",
      region: "International › Europe › Spain",
      lat: 41.5931,
      lon: 1.8375,
      areaType: "crag",
    });
    const row = rowForArea(area);
    expect(row).not.toBeNull();
    if (!row) return;
    expect(row).toHaveLength(18);
    expect(row.slice(0, 3)).toEqual(["Montserrat", "106798807", "Spain"]);
    expect(row[6]).toBe("c");
    expect(row[10]).toBe(3);
    expect(row[13]).toBe(
      "https://www.mountainproject.com/area/106798807",
    );
    expect(row[14]).toBe(1);
    expect(row[15]).toBe("106798807");
    expect(row[17]).toBe(1);
  });

  it("tells a level 3 grouping from a crag by where its children sit", () => {
    /* Yorkshire is a level 3 area whose children are separate crags 5 km to
       hundreds of km away; no child sits at the row's own point. */
    const grouping = {
      id: "106007108",
      name: "Yorkshire",
      level: 3,
      areaType: "area" as const,
      country: "United Kingdom",
      lat: 53.948,
      lon: -1.8512,
    };
    const farCrags = [
      { lat: 53.9, lon: -1.6 },
      { lat: 54.07, lon: -1.66 },
      { lat: 53.75, lon: -2.0 },
    ];
    expect(isContainerArea(grouping, farCrags)).toBe(true);
    /* A crag's sectors sit on the crag, metres from its own point. */
    const crag = { ...grouping, id: "106000009", name: "Almscliff", lat: 53.9, lon: -1.6 };
    const sectors = [
      { lat: 53.9001, lon: -1.6 },
      { lat: 53.8992, lon: -1.6012 },
    ];
    expect(isContainerArea(crag, sectors)).toBe(false);
    /* A level 2 crag with no children is still a crag. */
    expect(
      isContainerArea({
        ...grouping,
        level: 2,
        name: "Montserrat",
        areaType: "crag",
      }),
    ).toBe(false);
  });

  it("still labels a boulder area by its name when no type field is published", () => {
    const html = page({
      title: "Boulder 9",
      crumbs: [
        ["105907743", "International"],
        ["106660030", "Europe"],
        ["106423314", "Spain"],
      ],
      coords: [40.1, -3.7],
    });
    const area = parseAreaPage(html, { id: "1", slug: "boulder-9" });
    expect(area.areaType).toBe("boulder_area");
    expect(rowForArea(area)?.[6]).toBe("b");
  });

  it("returns no row for an area without a point", () => {
    const html = page({
      title: "Catalonia",
      crumbs: [
        ["105907743", "International"],
        ["106660030", "Europe"],
        ["106423314", "Spain"],
      ],
    });
    const area = parseAreaPage(html, { id: "2", slug: "catalonia" });
    expect(area.country).toBe("Spain");
    expect(rowForArea(area)).toBeNull();
  });
});
