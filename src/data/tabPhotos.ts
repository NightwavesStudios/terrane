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

export type PlacesTab =
  | "spots"
  | "caves"
  | "summits"
  | "climbing"
  | "mountains-trails"
  | "caving"
  | "paddling"
  | "water"
  | "cycling-riding"
  | "snow-ice"
  | "air";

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
  paddling: {
    src: "/photos/activity-water.jpg",
    width: 1280,
    height: 853,
    alt: "A kayaker on the Nashua River in New Hampshire.",
    caption: "Kayaking on the Nashua River, New Hampshire",
    credit: "MarkBuckawicki",
    licence: "CC0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    filePage: "https://commons.wikimedia.org/wiki/File:River_Kayak.jpg",
  },
  "mountains-trails": {
    src: "/photos/activity-trail.jpg",
    width: 1280,
    height: 849,
    alt: "A hiking trail crossing the bare slopes of Námafjall in Iceland.",
    caption: "Hiking trail at Námafjall, Iceland",
    credit: "Jakub Hałun",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Hiking_trail_at_N%C3%A1mafjall_Mountain,_Iceland,_20240716_1124_1330.jpg",
  },
  "snow-ice": {
    src: "/photos/activity-snowshoeing.jpg",
    width: 1280,
    height: 855,
    alt: "Snowshoe hikers at Winterfest in Denali National Park.",
    caption: "Snowshoeing in Denali National Park, Alaska",
    credit: "Denali National Park and Preserve",
    licence: "Public domain",
    licenceUrl: "",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Snowshoe_Hikers_(8529625850).jpg",
  },
  "cycling-riding": {
    src: "/photos/activity-wheels.jpg",
    width: 1280,
    height: 853,
    alt: "A mountain biker riding a trail in Mohican State Park, Ohio.",
    caption: "Mountain biking in Mohican State Park, Ohio",
    credit: "AMcDermot",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:MTB_cyclist_(Mohican_State_Park).jpg",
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
  caving: {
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

};
