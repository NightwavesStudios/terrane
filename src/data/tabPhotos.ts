import type { SourcePhoto } from "../types/photos";

/**
 * Editorial photographs for the Places tabs.
 *
 * Each file is a 1280 px Wikimedia Commons thumbnail stored in
 * `public/photos/`. The author, licence and file page are the ones Commons
 * reports for that file; the UI prints the credit and links both the licence
 * and the file page. These are place photographs, not claims about access,
 * conditions or a route.
 */
export type { SourcePhoto };

export type PlacesTab = "spots" | "climbing";

export const PLACES_TAB_PHOTOS: Partial<Record<PlacesTab, SourcePhoto>> = {
  spots: {
    src: "/photos/yosemite-climbing.jpg",
    width: 1280,
    height: 853,
    alt: "A climber moving over granite in Yosemite Valley, with other climbers on the wall above.",
    caption: "Yosemite Valley, California",
    credit: "tpuyol",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0/",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Climbing_in_Yosemite_Valley_-_01.jpg",
  },
  climbing: {
    src: "/photos/activity-vertical.jpg",
    width: 1280,
    height: 960,
    alt: "A via ferrata traversing a rock face above Lodalen, Norway.",
    caption: "Via Ferrata Loen above Lodalen, Norway",
    credit: "Ie-hjelle",
    licence: "CC BY-SA 3.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Via_Ferrata_og_utsikt_mot_Lodalen.JPG",
  },
};
