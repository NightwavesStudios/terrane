import type { ActivityId } from "../../types/activity";
import type { SourcePhoto } from "../../types/photos";

/**
 * Category illustrations for activity pages that have no photographed identity
 * of their own. Every entry is a real, credited Wikimedia Commons photograph
 * of that activity, never a claim that it shows the specific place. The UI
 * labels these as representative.
 */
export const ACTIVITY_FALLBACK_PHOTOS: Record<ActivityId, SourcePhoto> = {
  kayaking: {
    src: "/photos/activity-water.jpg",
    width: 1280,
    height: 853,
    alt: "A kayaker on the Nashua River in New Hampshire.",
    caption: "Kayaking on the Nashua River, New Hampshire",
    credit: "MarkBuckawicki",
    licence: "CC0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    filePage: "https://commons.wikimedia.org/wiki/File:River_Kayak.jpg",
    representative: true,
  },
  whitewater: {
    src: "/photos/activity-whitewater.jpg",
    width: 1280,
    height: 853,
    alt: "A kayaker navigating a whitewater rapid.",
    caption: "Whitewater kayaking",
    credit: "cjuneau",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Whitewater_rapids_kayaking_(8751584041).jpg",
    representative: true,
  },
  tubing: {
    src: "/photos/activity-tubing.jpg",
    width: 1280,
    height: 851,
    alt: "People tubing on the Lehigh River in Pennsylvania.",
    caption: "Tubing the Lehigh River, Pennsylvania",
    credit: "Michael Stokes",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Tubing_Lehigh_River_Pennsylvania_2020.jpg",
    representative: true,
  },
  surfing: {
    src: "/photos/activity-surfing.jpg",
    width: 1280,
    height: 836,
    alt: "Surfers riding a wave at Paea, Tahiti.",
    caption: "Surfing at Paea, Tahiti",
    credit: "Brigitte Bourger",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:La_horde_-_Surfers_riding_a_wave_in_Paea,_Tahiti.jpg",
    representative: true,
  },
  "scuba-diving": {
    src: "/photos/activity-scuba-diving.jpg",
    width: 1280,
    height: 960,
    alt: "A scuba diver in silhouette underwater near Apo Island.",
    caption: "Scuba diving near Apo Island, Philippines",
    credit: "Clotho",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Scuba_diver_in_silhouette.jpg",
    representative: true,
  },
  hiking: {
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
    representative: true,
  },
  backpacking: {
    src: "/photos/activity-backpacking.jpg",
    width: 1280,
    height: 960,
    alt: "A tent at a subalpine backpacking camp in the Olympic Mountains.",
    caption: "Backpacking camp in the Olympic Mountains, Washington",
    credit: "Olympic National Park",
    licence: "Public domain",
    licenceUrl: "",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Subalpine_tent_backpacking_bruces_roost_mountains_WIC_npsphoto_(22656430828).jpg",
    representative: true,
  },
  snowshoeing: {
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
    representative: true,
  },
  "horse-riding": {
    src: "/photos/activity-horse-riding.jpg",
    width: 900,
    height: 600,
    alt: "Horse trail riding in the Matobo Hills, Zimbabwe.",
    caption: "Horse trail riding in the Matobo Hills, Zimbabwe",
    credit: "Babakathy",
    licence: "Public domain",
    licenceUrl: "",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Trail_riding,_Maleme.jpg",
    representative: true,
  },
  "mountain-biking": {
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
    representative: true,
  },
  cycling: {
    src: "/photos/activity-cycling.jpg",
    width: 1280,
    height: 960,
    alt: "Loaded touring bicycles on the FGV cycle route in Italy.",
    caption: "Cycle touring on the FGV route, Italy",
    credit: "Giubar",
    licence: "CC BY 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by/4.0",
    filePage:
      "https://commons.wikimedia.org/wiki/File:Bici_da_cicloturismo_sulla_ciclabile_FGV_1.jpg",
    representative: true,
  },
  "via-ferrata": {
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
    representative: true,
  },
};

export function activityFallbackPhoto(activity: ActivityId): SourcePhoto {
  return ACTIVITY_FALLBACK_PHOTOS[activity] ?? ACTIVITY_FALLBACK_PHOTOS.hiking;
}
