import type { SourcePhoto } from "../types/photos";

/**
 * Editorial photographs for the three Places tabs.
 *
 * Each file is a 1280 px Wikimedia Commons thumbnail stored in
 * `public/photos/`. The author, licence and file page are the ones Commons
 * reports for that file; the UI prints the credit and links both the licence
 * and the file page. These are place photographs, not claims about access,
 * conditions or a route.
 */
export type { SourcePhoto };

export type PlacesTab = "spots" | "caves" | "summits" | "activities";

export const PLACES_TAB_PHOTOS: Record<PlacesTab, SourcePhoto> = {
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
  caves: {
    src: "/photos/son-doong.jpg",
    width: 1280,
    height: 853,
    alt: "A daylight opening above the forested floor of Hang Son Doong, with a person standing on a rock ledge.",
    caption: "Hang Son Doong, Vietnam",
    credit: "Dave Bunnell",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Son_Doong_Cave_DB_(3).jpg",
  },
  summits: {
    src: "/photos/matterhorn.jpg",
    width: 1280,
    height: 853,
    alt: "The snow-covered Matterhorn under a blue sky with high cloud.",
    caption: "The Matterhorn, Valais Alps",
    credit: "Liridon",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Matterhorn,_March_2019_(01).jpg",
  },
  activities: {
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
};
