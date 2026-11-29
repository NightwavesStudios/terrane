import type {
  DiscoveryBounds,
  DiscoveryCategory,
  DiscoveryFamily,
  DiscoveryFamilyId,
  DiscoveryKind,
  DiscoveryLayer,
  DiscoveryPlace,
  DiscoveryRegion,
} from "../types/discovery";

/**
 * The White Mountains discovery pilot.
 *
 * This is deliberately one region. The place records are curated, not a dump
 * of map POIs: every entry names a real place, carries a point, a short piece
 * of Terrane copy and a source the reader can check. Coordinates are WGS84 from
 * Wikidata (CC0), cross-checked against the linked source; the summaries are
 * editorial copy, not copied text.
 *
 * Peaks remain in the separate catalogue. A summit that appears on a list is
 * not repeated here, even when it is the obvious landmark above a hut or lake.
 */
export const WHITE_MOUNTAINS_REGION: DiscoveryRegion = {
  id: "white-mountains",
  slug: "white-mountains",
  name: "White Mountains",
  shortName: "The Whites",
  summary:
    "New England's highest range: alpine ridges, eight mountain huts, roadside waterfalls, quiet lakes and the passes between them.",
  description:
    "The White Mountains rise across northern New Hampshire and western Maine, a compact range of granite ridges, glacial cirques and spruce valleys inside the White Mountain National Forest. This pilot collects the places that make the range worth wandering when no summit is the goal: the huts, waterfalls, lakes, passes, ravines, scenic roads and historic sites around them.",
  bounds: { west: -71.92, south: 43.78, east: -70.82, north: 44.72 },
  center: [-71.37, 44.22],
  sourceUrl: "https://en.wikipedia.org/wiki/White_Mountains_(New_England)",
  sourceLabel: "Wikipedia — White Mountains",
  checked: "2026-11-29",
};

export const DISCOVERY_CATEGORY_META: Record<
  DiscoveryCategory,
  { label: string; layer: DiscoveryLayer; color: string }
> = {
  range: { label: "Mountain range", layer: "landscape", color: "#8dd6bf" },
  wilderness: { label: "Wilderness", layer: "landscape", color: "#6fc9a8" },
  park: { label: "Park or reserve", layer: "landscape", color: "#a7d9b8" },
  notch: { label: "Mountain pass", layer: "experience", color: "#9fb3c8" },
  lake: { label: "Lake", layer: "experience", color: "#5ad2de" },
  waterfall: { label: "Waterfall", layer: "experience", color: "#8fe6ee" },
  ravine: { label: "Ravine", layer: "experience", color: "#b9c7ff" },
  hut: { label: "Mountain hut", layer: "experience", color: "#f7eeda" },
  drive: { label: "Scenic drive", layer: "experience", color: "#d8a06a" },
  heritage: { label: "Heritage", layer: "experience", color: "#e2b98c" },
};

/**
 * What each record actually is. This is the audit that keeps the pilot from
 * becoming a dump of pins: 29 point places, 3 routes and 15 areas.
 *
 * A record only counts as a point of interest when it is a single named feature
 * at a location (hut, waterfall, lake, pass, ravine, historic site). Scenic roads
 * and the cog railway are routes; ranges, the wilderness, the national forest and
 * the state parks are areas. Nothing generic — a town, a trailhead, a parking lot
 * or a viewpoint picked to fill a gap — is eligible at all.
 */
export const DISCOVERY_KIND_META: Record<
  DiscoveryKind,
  { label: string; note: string }
> = {
  poi: { label: "Place", note: "One named feature you can stand at." },
  route: { label: "Route", note: "A linear way through the range." },
  area: { label: "Area", note: "A landscape or protected area, not a point." },
};

const KIND_BY_CATEGORY: Record<DiscoveryCategory, DiscoveryKind> = {
  hut: "poi",
  waterfall: "poi",
  lake: "poi",
  notch: "poi",
  ravine: "poi",
  heritage: "poi",
  drive: "route",
  range: "area",
  wilderness: "area",
  park: "area",
};

/**
 * Browse families. These are not hand-picked lists: each family is a group of
 * existing sourced categories, so a place cannot drift between tabs and a new
 * place joins the right tab by its type alone.
 */
export const DISCOVERY_FAMILIES: DiscoveryFamily[] = [
  {
    id: "stays",
    label: "Stays",
    summary:
      "Eight AMC huts, from roadside Lonesome Lake to Lakes of the Clouds above treeline.",
    categories: ["hut"],
  },
  {
    id: "water",
    label: "Water",
    summary:
      "Waterfalls and lakes: roadside plunges, swimming beaches and quiet ponds.",
    categories: ["waterfall", "lake"],
  },
  {
    id: "passes",
    label: "Passes & ravines",
    summary:
      "The notches that cut the range and the ravines that climb into it.",
    categories: ["notch", "ravine"],
  },
  {
    id: "drives",
    label: "Drives",
    summary:
      "Scenic byways, a toll road and a cog railway to the summit of Mount Washington.",
    categories: ["drive"],
  },
  {
    id: "heritage",
    label: "Heritage",
    summary:
      "A grand 1902 hotel and the site of the Old Man of the Mountain.",
    categories: ["heritage"],
  },
  {
    id: "landscapes",
    label: "Landscapes",
    summary:
      "Ranges, wilderness and protected areas that frame everything else.",
    categories: ["range", "wilderness", "park"],
  },
];

const AMC_HUTS = "https://www.outdoors.org/lodging-camping/huts/";

export const WHITE_MOUNTAINS_PLACES: DiscoveryPlace[] = [
  /* ── mountain huts ─────────────────────────────────────────────────── */
  {
    slug: "lakes-of-the-clouds-hut",
    name: "Lakes of the Clouds Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.258888888,
    lon: -71.318888888,
    elevationFt: 5012,
    summary:
      "The highest of the AMC's eight mountain huts, on the shoulder of Mount Washington.",
    detail:
      "Lakes of the Clouds is a full-service summer hut above treeline, a steep walk from the Ammonoosuc Ravine Trail and a short climb from the Mount Washington summit. Its 90 bunks fill early, and the view west across the Great Gulf is the reason many people start working through the hut system. Storms arrive fast here; the hut is a base, not shelter from poor decisions.",
    access:
      "5,012 ft · 90 bunks · full service in summer; via the Ammonoosuc Ravine or Crawford Path.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "madison-spring-hut",
    name: "Madison Spring Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.327777777,
    lon: -71.283333333,
    elevationFt: 4825,
    summary:
      "A stone hut in the Northern Presidentials, between Mount Madison and Mount Adams.",
    detail:
      "Madison Spring is the oldest site in the AMC hut system and the usual overnight on a Presidential Range traverse. The rebuilt hut has 52 bunks and a long view down the Osgood Trail into Pinkham Notch. Above treeline in every direction, it is exposed to the weather that makes these summits famous.",
    access:
      "4,825 ft · 52 bunks · full service in summer; about 3.8 miles from the Appalachia trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "galehead-hut",
    name: "Galehead Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.187777777,
    lon: -71.568888888,
    elevationFt: 3800,
    summary:
      "The most remote full-service hut in the Whites, at the foot of Galehead Mountain.",
    detail:
      "Galehead sits at 3,800 ft where the Twin Brook and Frost trails meet, a long walk from any road. It has 38 bunks and a front-row view of the Twin Range and the Pemigewasset Wilderness. Most people reach it on a two- or three-day traverse rather than a day hike.",
    access:
      "3,800 ft · 38 bunks · full service in summer; 4.6 miles from the Gale River trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "greenleaf-hut",
    name: "Greenleaf Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.160277777,
    lon: -71.660277777,
    elevationFt: 4200,
    summary:
      "A hut on the shoulder of Mount Lafayette, above Eagle Lake and the Franconia Ridge.",
    detail:
      "Greenleaf is the classic overnight for the Franconia Ridge loop. It sits at 4,200 ft, a little over a mile below the summit of Lafayette, with 48 bunks and a view across the notch to Cannon Mountain. The ridge above is fully exposed, so the hut is often the difference between a safe crossing and a rushed one.",
    access:
      "4,200 ft · 48 bunks · full service in summer; 2.6 miles from the Lafayette Place trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "lonesome-lake-hut",
    name: "Lonesome Lake Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.138611111,
    lon: -71.703333333,
    elevationFt: 2760,
    summary:
      "A lakeside hut below Cannon Mountain, the easiest of the eight to reach.",
    detail:
      "Lonesome Lake Hut sits beside a small alpine lake in a glacial cirque, with 48 bunks and a short approach from Lafayette Place. The lake is a gentle first hut trip and a good place to watch the Franconia Range at dusk. In winter it becomes a self-service base for skiers and snowshoers.",
    access:
      "2,760 ft · 48 bunks · 1.6 miles from Lafayette Place via the Lonesome Lake Trail.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "mizpah-spring-hut",
    name: "Mizpah Spring Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.219166666,
    lon: -71.369444444,
    elevationFt: 3800,
    summary:
      "A full-service hut below Mount Pierce, on the southern edge of the Presidential Range.",
    detail:
      "Mizpah Spring is the first or last stop on a Presidential traverse, with 60 bunks in a spruce clearing at 3,800 ft. The quickest approach is from the Crawford Path trailhead on Mount Clinton Road, and the ridge above opens quickly into alpine country. It is also the usual base for the southern Presidentials and the Dry River Wilderness.",
    access:
      "3,800 ft · 60 bunks · full service in summer; 2.6 miles from the Crawford Path trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "zealand-falls-hut",
    name: "Zealand Falls Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.196111111,
    lon: -71.494444444,
    elevationFt: 2700,
    summary:
      "A hut beside Zealand Falls, on the edge of the Pemigewasset Wilderness.",
    detail:
      "Zealand Falls Hut sits at 2,700 ft in a birch and spruce basin, with 36 bunks and a short walk to the falls and a view into the Pemi. The approach from the Zealand Road trailhead is one of the gentlest in the hut system, which makes it a popular first overnight. In winter the hut is self-service.",
    access:
      "2,700 ft · 36 bunks · about 2.7 miles from the Zealand Road trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },
  {
    slug: "carter-notch-hut",
    name: "Carter Notch Hut",
    category: "hut",
    regionId: "white-mountains",
    lat: 44.259166666,
    lon: -71.195555555,
    elevationFt: 3288,
    summary:
      "A self-service hut in Carter Notch, between Wildcat Mountain and Carter Dome.",
    detail:
      "Carter Notch Hut is the oldest surviving hut in the system, a low building between two small lakes at 3,288 ft. It has 40 bunks and is self-service in winter, which makes it a useful base for the Carter-Moriah Range. The notch is reached by the Nineteen-Mile Brook Trail or over Wildcat Ridge.",
    access:
      "3,288 ft · 40 bunks · about 3.6 miles from the Nineteen-Mile Brook trailhead.",
    sourceUrl: AMC_HUTS,
    sourceLabel: "Appalachian Mountain Club",
  },

  /* ── waterfalls ────────────────────────────────────────────────────── */
  {
    slug: "arethusa-falls",
    name: "Arethusa Falls",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.148055555,
    lon: -71.385277777,
    summary:
      "New Hampshire's tallest waterfall, a 140-foot plunge in Crawford Notch State Park.",
    detail:
      "Arethusa Falls drops about 140 feet down a granite headwall in a wooded ravine. The trail climbs steadily from the trailhead on NH 302, then ends at a view of the whole fall. It is one of the most popular hikes in the notch, and the rocks at the base are slippery year-round.",
    access:
      "About 3 miles round trip from the Arethusa Falls trailhead on NH 302; steady climb.",
    sourceUrl: "https://en.wikipedia.org/wiki/Arethusa_Falls",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "flume-gorge",
    name: "Flume Gorge",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.099722222,
    lon: -71.67,
    summary:
      "An 800-foot granite gorge with a boardwalk, at the southern end of Franconia Notch.",
    detail:
      "The Flume is a narrow gorge cut between granite walls, with a boardwalk and stairs that follow the water through it. The full loop also passes Avalanche Falls and a covered bridge, and takes about two hours at an easy pace. It is a state park attraction with an admission fee and a seasonal opening.",
    access:
      "About 2 miles round trip on the boardwalk loop; admission fee; seasonal.",
    sourceUrl: "https://www.nhstateparks.org/find-parks-trails/flume-gorge",
    sourceLabel: "NH State Parks",
  },
  {
    slug: "sabbaday-falls",
    name: "Sabbaday Falls",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 43.99396,
    lon: -71.39616,
    summary:
      "A three-tier cascade a short walk from the Kancamagus Highway.",
    detail:
      "Sabbaday Brook drops through a series of slides and pools just off NH 112, making this one of the easiest waterfall stops in the Whites. An evenly graded gravel trail and a stone staircase lead to the falls in about fifteen minutes. The middle tier is the one to linger at; the upper chute is best after rain. Swimming is not allowed.",
    access:
      "About 15 minutes each way on a gravel trail from the paved lot; fee site spring through fall.",
    sourceUrl:
      "https://www.fs.usda.gov/r09/whitemountain/recreation/sabbaday-falls-observation-site",
    sourceLabel: "US Forest Service",
  },
  {
    slug: "glen-ellis-falls",
    name: "Glen Ellis Falls",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.24431,
    lon: -71.25251,
    summary:
      "A 66-foot waterfall in Pinkham Notch, reached through a stone tunnel under Route 16.",
    detail:
      "Glen Ellis Falls pours over a granite ledge into a clear pool below the road, and the path to it starts at a small parking area in Pinkham Notch. The trail drops through a stone tunnel and then down a long staircase to the base. It is a short stop with a lot of reward, and the rocks are slick.",
    access:
      "About 0.5 miles round trip from the Glen Ellis Scenic Area parking area; stairs, recreation fee.",
    sourceUrl:
      "https://www.fs.usda.gov/r09/whitemountain/recreation/glen-ellis-scenic-area",
    sourceLabel: "US Forest Service",
  },
  {
    slug: "dianas-baths",
    name: "Diana's Baths",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.0711,
    lon: -71.1706,
    summary:
      "A staircase of small waterfalls and granite pools on Lucy Brook, near North Conway.",
    detail:
      "Diana's Baths is a series of cascades and pools in a hemlock ravine, easy to reach and easy to spend an afternoon at. The trail follows an old carriage road from West Side Road, then drops to the ledges. Swimming is tempting but the pools are cold and the rocks are slippery; it is a place to look as much as to plunge.",
    access:
      "About 1.4 miles round trip from the Diana's Baths trailhead on West Side Road.",
    sourceUrl: "https://en.wikipedia.org/wiki/Diana%27s_Baths",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "bickford-slides",
    name: "Bickford Slides",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.27,
    lon: -70.9892,
    summary:
      "A 90-foot two-tier slide on Bickford Brook, in Evans Notch on the Maine side.",
    detail:
      "Bickford Brook drops down a series of open granite slides, with views back across Evans Notch and the Baldface-Royce Range. The loop via the Bickford Brook and Blueberry Mountain trails is quiet even in summer. It is a wilder, less developed waterfall walk than the roadside stops.",
    access:
      "About 2.5 miles round trip from the Bickford Brook trailhead on Route 113.",
    sourceUrl: "https://en.wikipedia.org/wiki/Bickford_Slides",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "screw-auger-falls",
    name: "Screw Auger Falls",
    category: "waterfall",
    regionId: "white-mountains",
    lat: 44.57176,
    lon: -70.90142,
    summary:
      "A 23-foot waterfall in a narrow gorge in Grafton Notch, where the Bear River cuts through granite.",
    detail:
      "Screw Auger Falls is a 23-foot waterfall in a narrow gorge, a short walk from Route 26, where the Bear River drops through a polished chute into a pool below. The gorge is part of Grafton Notch State Park, and the walk is easy enough for a road-trip stop. Spring runoff is the best time to see it.",
    access:
      "A short walk from the Screw Auger Falls lot on Route 26, Grafton Notch State Park, Maine; day-use fee May to October.",
    sourceUrl: "https://www.maine.gov/graftonnotch",
    sourceLabel: "Maine Bureau of Parks and Lands",
  },

  /* ── lakes ─────────────────────────────────────────────────────────── */
  {
    slug: "lonesome-lake",
    name: "Lonesome Lake",
    category: "lake",
    regionId: "white-mountains",
    lat: 44.14,
    lon: -71.7011,
    summary:
      "A small alpine lake at 2,760 ft in a cirque below Cannon Mountain.",
    detail:
      "Lonesome Lake is a shallow, quiet lake on the west side of Franconia Notch, ringed by spruce and looking up at the Franconia Ridge. The AMC hut on its shore makes it a natural first overnight, and the loop around the lake is a gentle walk. Early morning, before the hut crowd wakes, is the best time.",
    access:
      "1.6 miles one way from Lafayette Place via the Lonesome Lake Trail; about 1,000 ft of gain.",
    sourceUrl: "https://en.wikipedia.org/wiki/Lonesome_Lake_(New_Hampshire)",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "profile-lake",
    name: "Profile Lake",
    category: "lake",
    regionId: "white-mountains",
    lat: 44.163611111,
    lon: -71.678055555,
    summary:
      "A small lake at the foot of Cannon Mountain, once the viewing point for the Old Man.",
    detail:
      "Profile Lake sits at the north end of Franconia Notch, directly below the cliff where the Old Man's profile used to hang. It is a quiet, spring-fed lake with a paved path along the shore and a memorial plaza at the south end. Catch-and-release fly fishing is allowed; swimming is not.",
    access:
      "Roadside at the Old Man of the Mountain Memorial, off I-93 in Franconia Notch State Park.",
    sourceUrl: "https://en.wikipedia.org/wiki/Profile_Lake_(New_Hampshire)",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "echo-lake-franconia-notch",
    name: "Echo Lake",
    category: "lake",
    regionId: "white-mountains",
    lat: 44.1753,
    lon: -71.6922,
    summary:
      "A mountain lake and beach at the base of Cannon Mountain, below Franconia Ridge.",
    detail:
      "Echo Lake is the swimming lake of Franconia Notch, with a sandy beach, a bathhouse and a view straight up at Cannon and the ridge. The state park runs it in summer, and the water is cold enough to be refreshing after a hike. A trail around the shore connects the beach with the notch.",
    access:
      "Echo Lake Beach, off I-93 in Franconia Notch State Park; seasonal fee.",
    sourceUrl:
      "https://www.nhstateparks.org/find-parks-trails/echo-lake-beach-at-franconia-notch-state-park",
    sourceLabel: "NH State Parks",
  },
  {
    slug: "chocorua-lake",
    name: "Chocorua Lake",
    category: "lake",
    regionId: "white-mountains",
    lat: 43.900555555,
    lon: -71.237222222,
    summary:
      "A broad lake at the foot of Mount Chocorua, with one of the classic views in the Whites.",
    detail:
      "Chocorua Lake is shallow, warm enough to swim in, and framed by Mount Chocorua at its northern end. The Chocorua Lake Conservancy protects the shore, and motorboats are banned, which keeps the water calm. The view from the south shore at sunrise is the one everyone photographs.",
    access:
      "Roadside access from NH 16; carry-in boats only, no motors.",
    sourceUrl: "https://en.wikipedia.org/wiki/Chocorua_Lake",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "silver-lake-madison",
    name: "Silver Lake",
    category: "lake",
    regionId: "white-mountains",
    lat: 43.8658,
    lon: -71.1733,
    summary:
      "A quiet lake with a town beach and a long view toward the Sandwich Range.",
    detail:
      "Silver Lake sits in Madison, at the southern edge of the Whites, with a small beach and a view north to the mountains. It is a locals' lake rather than a resort, with a picnic area and a boat launch. The water is clear and shallow at the shore, and the sunset side is the far bank.",
    access:
      "Silver Lake Beach, off NH 113 in Madison; seasonal.",
    sourceUrl:
      "https://en.wikipedia.org/wiki/Silver_Lake_(Madison,_New_Hampshire)",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "russell-pond",
    name: "Russell Pond",
    category: "lake",
    regionId: "white-mountains",
    lat: 44.009166666,
    lon: -71.653333333,
    summary:
      "A quiet pond and campground in Waterville Valley, at the edge of the Sandwich Range.",
    detail:
      "Russell Pond is a small, spring-fed pond in the northwestern corner of Waterville Valley, with a Forest Service campground on the hillside above it and trails into the Sandwich Range. The pond is stocked for fishing, boats are non-motorised, and there is a beach and boat ramp. It is a good base for the Tripyramids and Mount Osceola.",
    access:
      "Russell Pond Campground, off Tripoli Road; mid-May to mid-October.",
    sourceUrl:
      "https://www.fs.usda.gov/r09/whitemountain/recreation/russell-pond-campground",
    sourceLabel: "US Forest Service",
  },

  /* ── ranges and wild country ───────────────────────────────────────── */
  {
    slug: "white-mountains",
    name: "White Mountains",
    category: "range",
    regionId: "white-mountains",
    lat: 44.27,
    lon: -71.31,
    summary:
      "New England's highest range, rising to 6,288 ft at Mount Washington.",
    detail:
      "The White Mountains are the northern end of the Appalachian chain in New England, a landscape of granite ridges, glacial cirques, spruce forest and fast rivers. Mount Washington is the highest summit, and the range carries the region's densest concentration of 4,000-footers. Most of the high country is inside the White Mountain National Forest.",
    access:
      "Across northern New Hampshire and western Maine; principal access from I-93, US 302 and NH 16.",
    sourceUrl: "https://en.wikipedia.org/wiki/White_Mountains_(New_England)",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "presidential-range",
    name: "Presidential Range",
    category: "range",
    regionId: "white-mountains",
    lat: 44.24201,
    lon: -71.34619,
    summary:
      "The highest alpine ridge in the Northeast, home to Mount Washington and a chain of 4,000-footers.",
    detail:
      "The Presidential Range runs from Mount Madison in the north to Mount Webster in the south, with Mount Washington at its center. Above treeline the ridge is fully exposed for miles, and the weather is closer to Labrador than to lowland New England. It is the classic traverse of the Whites and a place to take seriously.",
    access:
      "Trailheads at Appalachia, the Crawford Path, Pinkham Notch and the Mount Washington Auto Road.",
    sourceUrl: "https://en.wikipedia.org/wiki/Presidential_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "franconia-range",
    name: "Franconia Range",
    category: "range",
    regionId: "white-mountains",
    lat: 44.160833333,
    lon: -71.644666666,
    summary:
      "The ridge above Franconia Notch, carrying Lafayette, Lincoln, Liberty and Flume.",
    detail:
      "The Franconia Range is a north-south ridge on the west side of Franconia Notch, with a long stretch of open ridgeline between Lafayette and Flume. The classic loop climbs Falling Waters, crosses the ridge and descends the Old Bridle Path. It is one of the most popular alpine walks in the Northeast, and one of the most weather-exposed.",
    access:
      "Lafayette Place trailhead off I-93; the ridge loop is about 9 miles with 3,800 ft of gain.",
    sourceUrl: "https://en.wikipedia.org/wiki/Franconia_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "kinsman-range",
    name: "Kinsman Range",
    category: "range",
    regionId: "white-mountains",
    lat: 44.1231,
    lon: -71.7367,
    summary:
      "The western wall of Franconia Notch, from Cannon Mountain to the twin Kinsmans.",
    detail:
      "The Kinsman Range forms the west side of Franconia Notch, with Cannon Mountain at its northern end and North and South Kinsman at the south. The ridge is lower and more wooded than Franconia, with ledges that look across the notch. Lonesome Lake sits in a cirque on its flank.",
    access:
      "Trails from Lafayette Place, the Cannon Mountain base and the Kinsman Ridge Trail.",
    sourceUrl: "https://en.wikipedia.org/wiki/Kinsman_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "sandwich-range",
    name: "Sandwich Range",
    category: "range",
    regionId: "white-mountains",
    lat: 43.91951,
    lon: -71.47952,
    summary:
      "The southern arm of the Whites, a wooded range of slides, ledges and quiet summits.",
    detail:
      "The Sandwich Range runs across the southern White Mountains, from Mount Chocorua west to the Tripyramids and Mount Whiteface. Much of it is designated wilderness, with older forest and fewer people than the Presidential ridge. The views come from ledges and slide paths rather than long alpine traverses.",
    access:
      "Trailheads from Waterville Valley, the Kancamagus Highway and NH 113A.",
    sourceUrl: "https://en.wikipedia.org/wiki/Sandwich_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "carter-moriah-range",
    name: "Carter-Moriah Range",
    category: "range",
    regionId: "white-mountains",
    lat: 44.3131,
    lon: -71.1644,
    summary:
      "The eastern wall of the Whites, from Wildcat Mountain to Mount Moriah.",
    detail:
      "The Carter-Moriah Range forms the eastern rim of the White Mountains, looking across Pinkham Notch at the Presidentials. Carter Dome is the highest point, and the ridge carries the Appalachian Trail over Wildcat and through Carter Notch. It is a long, wooded traverse with sharp views from the ledges.",
    access:
      "Trailheads at Pinkham Notch, Nineteen-Mile Brook and Bangor Street in Gorham.",
    sourceUrl: "https://en.wikipedia.org/wiki/Carter-Moriah_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "mahoosuc-range",
    name: "Mahoosuc Range",
    category: "range",
    regionId: "white-mountains",
    lat: 44.5,
    lon: -71.0,
    summary:
      "A rugged range on the Maine–New Hampshire line, home to Mahoosuc Notch.",
    detail:
      "The Mahoosuc Range straddles the border and carries the Appalachian Trail over Old Speck and through Mahoosuc Notch, a boulder-choked gap often called the trail's hardest mile. The rock is sharp, the grades are steep, and the forest is dense. It is a range for people who like their hiking rough.",
    access:
      "Trailheads from Grafton Notch on Route 26 and Success Pond Road.",
    sourceUrl: "https://en.wikipedia.org/wiki/Mahoosuc_Range",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "pemigewasset-wilderness",
    name: "Pemigewasset Wilderness",
    category: "wilderness",
    regionId: "white-mountains",
    lat: 44.1125,
    lon: -71.5267,
    summary:
      "A 45,000-acre roadless area at the heart of the Whites.",
    detail:
      "The Pemigewasset Wilderness is the largest roadless area in the White Mountains, bounded by Franconia Ridge, the Twin Range and the Sandwich Range. Its valleys hold old logging railroad grades, streams and remote ponds, and its ridges carry some of the longest loops in the Northeast. There are no roads and no shelters beyond the trails.",
    access:
      "Access from Lincoln, Waterville Valley, Zealand Road and the Kancamagus Highway.",
    sourceUrl: "https://en.wikipedia.org/wiki/Pemigewasset_Wilderness",
    sourceLabel: "Wikipedia",
  },

  /* ── parks, forests and scenic areas ───────────────────────────────── */
  {
    slug: "white-mountain-national-forest",
    name: "White Mountain National Forest",
    category: "park",
    regionId: "white-mountains",
    lat: 44.1,
    lon: -71.4,
    summary:
      "A 750,000-acre national forest covering most of the White Mountains.",
    detail:
      "The White Mountain National Forest was established in 1918 after decades of logging and fire, and now covers about 750,000 acres across New Hampshire and Maine. It contains most of the alpine country, more than 1,200 miles of trail and a network of campgrounds and huts. The forest is public land, but much of the trailhead parking and camping is fee-based.",
    access:
      "Across northern New Hampshire and western Maine; visitor centers at Lincoln and Campton.",
    sourceUrl: "https://www.fs.usda.gov/whitemountain",
    sourceLabel: "US Forest Service",
  },
  {
    slug: "franconia-notch-state-park",
    name: "Franconia Notch State Park",
    category: "park",
    regionId: "white-mountains",
    lat: 44.143333333,
    lon: -71.683888888,
    summary:
      "An eight-mile parkway through Franconia Notch, between the Kinsman and Franconia ranges.",
    detail:
      "Franconia Notch State Park protects the floor and walls of the notch, with I-93 running through it as a controlled-access parkway. Flume Gorge, Echo Lake Beach, Cannon Mountain and the Old Man memorial are all inside the park. It is the most developed part of the Whites and the easiest place to see the big scenery without a long hike.",
    access:
      "I-93 through Franconia Notch; park attractions have separate fees and seasons.",
    sourceUrl:
      "https://www.nhstateparks.org/find-parks-trails/franconia-notch-state-park",
    sourceLabel: "NH State Parks",
  },
  {
    slug: "crawford-notch-state-park",
    name: "Crawford Notch State Park",
    category: "park",
    regionId: "white-mountains",
    lat: 44.181944444,
    lon: -71.399166666,
    summary:
      "A narrow notch on NH 302, with Arethusa Falls, Willey House and the Saco River.",
    detail:
      "Crawford Notch State Park follows the Saco River through a steep gap between the Presidential and Willey ranges. The park holds Arethusa Falls, the Willey House site and a network of trails into the Dry River Wilderness. It is quieter than Franconia and feels more like a mountain pass than a park.",
    access:
      "NH 302 through Crawford Notch; park office and campground at the notch.",
    sourceUrl:
      "https://www.nhstateparks.org/find-parks-trails/crawford-notch-state-park",
    sourceLabel: "NH State Parks",
  },
  {
    slug: "rocky-gorge-scenic-area",
    name: "Rocky Gorge Scenic Area",
    category: "park",
    regionId: "white-mountains",
    lat: 44.005,
    lon: -71.278333333,
    summary:
      "A narrow gorge and waterfall on the Swift River, right off the Kancamagus Highway.",
    detail:
      "Rocky Gorge is a short, signed stop where the Swift River squeezes through a granite channel and drops into a pool. A footpath crosses the bridge and follows the rim, with views into the gorge from both sides. It is a five-minute stop that is worth more than that, especially after rain.",
    access:
      "Roadside parking on the Kancamagus Highway (NH 112), about 6 miles east of Lincoln.",
    sourceUrl: "https://en.wikipedia.org/wiki/Rocky_Gorge_(New_Hampshire)",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "lost-river-reservation",
    name: "Lost River Reservation",
    category: "park",
    regionId: "white-mountains",
    lat: 44.037777777,
    lon: -71.783888888,
    summary:
      "A boulder cave and gorge reserve in Kinsman Notch, with a boardwalk through the rocks.",
    detail:
      "Lost River Reservation protects a steep gorge where Lost River disappears under a jumble of glacial boulders and reappears below. A boardwalk and stair route threads through the caves and along the river, with interpretive signs along the way. It is a family-friendly attraction with a fee, and the rocks are wet.",
    access:
      "Off NH 112 in Kinsman Notch, about 7 miles west of Lincoln; seasonal fee.",
    sourceUrl: "https://en.wikipedia.org/wiki/Lost_River_Reservation",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "the-bowl-natural-area",
    name: "The Bowl Natural Area",
    category: "park",
    regionId: "white-mountains",
    lat: 43.938888888,
    lon: -71.398611111,
    summary:
      "A protected glacial cirque above Wonalancet, holding unlogged old-growth forest.",
    detail:
      "The Bowl is a deep cirque between Mount Whiteface and Mount Passaconaway, set aside as a Forest Service research natural area. There is no record of logging or fire in the main valley, and some trees are four centuries old. Trails skirt the rim; there is no trail into the main valley, so most visitors look down into it from the Blueberry Ledge and Rollins trails.",
    access:
      "From the Ferncroft trailhead via the Dicey's Mill Trail, which skirts the cirque; no trail enters the main valley, and camping and fires are prohibited.",
    sourceUrl: "https://research.fs.usda.gov/nrs/rnas/locations/bowl",
    sourceLabel: "US Forest Service Research",
  },
  {
    slug: "greeley-ponds-scenic-area",
    name: "Greeley Ponds Scenic Area",
    category: "park",
    regionId: "white-mountains",
    lat: 44.009166666,
    lon: -71.503055555,
    summary:
      "Two quiet ponds in Mad River Notch, in a protected scenic area off the Kancamagus.",
    detail:
      "Greeley Ponds are a pair of small, cold ponds at the head of the Mad River, in the notch between Mount Osceola and Mount Kancamagus. The valley has been the Greeley Ponds Scenic Area since 1964, and the trail through it is an old logging road with a few wet sections. It is a good place to see moose and to escape the ridge crowds.",
    access:
      "1.7 miles one way from the Greeley Ponds trailhead on the Kancamagus Highway; the Livermore Road approach is longer.",
    sourceUrl:
      "https://www.fs.usda.gov/r09/whitemountain/recreation/greeley-pond-trailhead-kancamagus-hwy",
    sourceLabel: "US Forest Service",
  },

  /* ── mountain passes ───────────────────────────────────────────────── */
  {
    slug: "pinkham-notch",
    name: "Pinkham Notch",
    category: "notch",
    regionId: "white-mountains",
    lat: 44.2576,
    lon: -71.2537,
    summary:
      "The gateway to the Presidential Range, with the AMC visitor center at its floor.",
    detail:
      "Pinkham Notch is the pass between the Presidential Range and the Carter-Moriah Range, and the main northern approach to Mount Washington. The AMC's Pinkham Notch Visitor Center sits at the trailhead for Tuckerman Ravine, the Glen Boulder Trail and the Wildcat Ridge. It is a hub in every season, from spring ski tours to winter ascents.",
    access:
      "NH 16 between Gorham and Jackson; visitor center and trailhead parking.",
    sourceUrl: "https://en.wikipedia.org/wiki/Pinkham_Notch",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "crawford-notch",
    name: "Crawford Notch",
    category: "notch",
    regionId: "white-mountains",
    lat: 44.2083,
    lon: -71.405,
    summary:
      "A steep pass on the Saco River, between the Presidential and Willey ranges.",
    detail:
      "Crawford Notch carries NH 302 and the Saco River through a narrow gap in the Whites, with walls that rise abruptly on both sides. The notch is the setting for the Willey House story and the starting point for the Crawford Path, the oldest continuously maintained hiking trail in the United States. It is also the low point of the Presidential traverse.",
    access:
      "NH 302 between Bartlett and Bretton Woods; trailheads at the notch.",
    sourceUrl: "https://en.wikipedia.org/wiki/Crawford_Notch",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "franconia-notch",
    name: "Franconia Notch",
    category: "notch",
    regionId: "white-mountains",
    lat: 44.1707,
    lon: -71.6881,
    summary:
      "An eight-mile pass between the Kinsman and Franconia ranges, with I-93 through it.",
    detail:
      "Franconia Notch is the deep gap between two of the Whites' great ridges, with a parkway and a bike path along the floor. The notch holds Flume Gorge, Echo Lake, Profile Lake and the Old Man memorial, all within a few miles. It is the most accessible big-mountain landscape in New Hampshire.",
    access:
      "I-93 between Lincoln and Franconia; park attractions along the notch.",
    sourceUrl: "https://en.wikipedia.org/wiki/Franconia_Notch",
    sourceLabel: "Wikipedia",
  },

  /* ── ravines ───────────────────────────────────────────────────────── */
  {
    slug: "tuckerman-ravine",
    name: "Tuckerman Ravine",
    category: "ravine",
    regionId: "white-mountains",
    lat: 44.2625,
    lon: -71.298333333,
    summary:
      "A glacial cirque on Mount Washington's east face, famous for spring skiing.",
    detail:
      "Tuckerman Ravine is a deep bowl carved into the east side of Mount Washington, with snow that lasts into June and a headwall that attracts skiers from across the country. The Tuckerman Ravine Trail climbs from Pinkham Notch to Hermit Lake in about 2.4 miles, and the floor of the ravine is another mile beyond. Avalanches and ice are real hazards; this is not a casual snow climb.",
    access:
      "2.4 miles one way from Pinkham Notch to Hermit Lake; steep and exposed above.",
    sourceUrl: "https://en.wikipedia.org/wiki/Tuckerman_Ravine",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "huntington-ravine",
    name: "Huntington Ravine",
    category: "ravine",
    regionId: "white-mountains",
    lat: 44.2722,
    lon: -71.2833,
    summary:
      "The steepest of Mount Washington's eastern cirques, with a notorious headwall trail.",
    detail:
      "Huntington Ravine is a narrow, steep bowl on Mount Washington's east face, smaller and more serious than Tuckerman. The Huntington Ravine Trail climbs the headwall through ledges and loose rock, and is widely regarded as one of the hardest routes in the Northeast. Ice climbers use it in winter; hikers should treat it as a mountaineering route.",
    access:
      "From Pinkham Notch via the Huntington Ravine Trail; exposed scrambling, not a beginner hike.",
    sourceUrl: "https://en.wikipedia.org/wiki/Huntington_Ravine",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "king-ravine",
    name: "King Ravine",
    category: "ravine",
    regionId: "white-mountains",
    lat: 44.351944444,
    lon: -71.300277777,
    summary:
      "A deep glacial cirque on Mount Adams, with a talus cave and a rough climb.",
    detail:
      "King Ravine cuts into the north side of Mount Adams, a broad bowl of talus and spruce below the Presidential ridge. The King Ravine Trail climbs through boulders and a natural subway of fallen rock, with views back into the ravine. It is a rough, slow route and one of the most dramatic approaches to the northern Presidentials.",
    access:
      "From the Appalachia trailhead via the Air Line and King Ravine trails; rough, steep ground.",
    sourceUrl:
      "https://randolphmountainclub.org/wp-content/uploads/Recommended-Hikes-1.pdf",
    sourceLabel: "Randolph Mountain Club",
  },

  /* ── scenic roads ──────────────────────────────────────────────────── */
  {
    slug: "kancamagus-highway",
    name: "Kancamagus Highway",
    category: "drive",
    regionId: "white-mountains",
    lat: 44.025,
    lon: -71.4925,
    summary:
      "A 34.5-mile scenic byway across the Whites between Lincoln and Conway.",
    detail:
      "The Kancamagus Highway is NH Route 112, climbing over Kancamagus Pass at 2,855 ft and following the Swift River through the southern Whites. It is a National Scenic Byway, with pullouts for Rocky Gorge, Sabbaday Falls and the Sugar Hill overlook. The road is usually open year-round but can close in winter weather.",
    access:
      "NH 112 between Lincoln and Conway; about 34.5 miles, with seasonal closures.",
    sourceUrl: "https://en.wikipedia.org/wiki/New_Hampshire_Route_112",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "mount-washington-auto-road",
    name: "Mount Washington Auto Road",
    category: "drive",
    regionId: "white-mountains",
    lat: 44.2881,
    lon: -71.2793,
    summary:
      "A 7.6-mile toll road to the summit of Mount Washington, open since 1861.",
    detail:
      "The Auto Road climbs from Pinkham Notch to the 6,288-ft summit, gaining about 4,600 ft over 7.6 miles. It is one of the oldest mountain roads in the United States, and the drive is as much about the weather as the view. The road is steep, narrow and exposed; check the summit forecast before starting.",
    access:
      "Toll road from NH 16 in Pinkham Notch; seasonal and weather-dependent.",
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Washington_Auto_Road",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "mount-washington-cog-railway",
    name: "Mount Washington Cog Railway",
    category: "drive",
    regionId: "white-mountains",
    lat: 44.273888888,
    lon: -71.331944444,
    summary:
      "A three-mile rack railway from Bretton Woods to the summit, running since 1869.",
    detail:
      "The Cog Railway climbs the western side of Mount Washington on a steep rack-and-pinion track, with a grade that reaches over 37 percent. It has run since 1869 and is billed as the world's first mountain-climbing cog railway. The trip takes about an hour up, with time at the summit before the descent.",
    access:
      "Base station at 3168 Base Station Road, Bretton Woods; seasonal, reservations recommended.",
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Washington_Cog_Railway",
    sourceLabel: "Wikipedia",
  },

  /* ── heritage ──────────────────────────────────────────────────────── */
  {
    slug: "mount-washington-hotel",
    name: "Mount Washington Hotel",
    category: "heritage",
    regionId: "white-mountains",
    lat: 44.257618,
    lon: -71.440216,
    summary:
      "A grand 1902 hotel in Bretton Woods, host of the 1944 Bretton Woods Conference.",
    detail:
      "The Mount Washington Hotel is a long, white veranda hotel at the foot of the Presidential Range, opened in 1902. In July 1944 it hosted the Bretton Woods Conference, which set up the postwar monetary system. It is a National Historic Landmark and still operates as a resort, with the view of Mount Washington from the front lawn.",
    access:
      "310 Mount Washington Hotel Road, Bretton Woods; open seasonally, day visits possible.",
    sourceUrl: "https://en.wikipedia.org/wiki/Mount_Washington_Hotel",
    sourceLabel: "Wikipedia",
  },
  {
    slug: "old-man-of-the-mountain",
    name: "Old Man of the Mountain",
    category: "heritage",
    regionId: "white-mountains",
    lat: 44.1606203,
    lon: -71.6834169,
    summary:
      "The site of the Old Man of the Mountain profile, which collapsed in 2003.",
    detail:
      "The Old Man was a series of granite ledges on Cannon Mountain that read as a human profile from Profile Lake. It collapsed on 3 May 2003, after years of freeze-thaw damage and stabilization work. The memorial plaza at Profile Lake uses steel profiles to recreate the view and tell the story.",
    access:
      "Old Man of the Mountain Memorial at Profile Lake, off I-93 in Franconia Notch State Park.",
    sourceUrl: "https://en.wikipedia.org/wiki/Old_Man_of_the_Mountain",
    sourceLabel: "Wikipedia",
  },
];

export const PLACES_BY_SLUG = new Map(
  WHITE_MOUNTAINS_PLACES.map((place) => [place.slug, place]),
);

export function getPlace(slug: string): DiscoveryPlace | undefined {
  return PLACES_BY_SLUG.get(slug);
}

export function discoveryLayer(category: DiscoveryCategory): DiscoveryLayer {
  return categoryKind(category) === "area" ? "landscape" : "experience";
}

export function categoryKind(category: DiscoveryCategory): DiscoveryKind {
  return KIND_BY_CATEGORY[category];
}

export function placeKind(
  place: Pick<DiscoveryPlace, "category">,
): DiscoveryKind {
  return categoryKind(place.category);
}

/** The noun for one record of a kind: "Place", "Route" or "Area". */
export function kindLabel(kind: DiscoveryKind): string {
  return DISCOVERY_KIND_META[kind].label;
}

/** The honest split: how many records are places, routes and areas. */
export function kindCounts(): Record<DiscoveryKind, number> {
  const counts: Record<DiscoveryKind, number> = { poi: 0, route: 0, area: 0 };
  for (const place of WHITE_MOUNTAINS_PLACES) {
    counts[placeKind(place)] += 1;
  }
  return counts;
}

export function categoryLabel(category: DiscoveryCategory): string {
  return DISCOVERY_CATEGORY_META[category].label;
}

export function placesInRegion(regionId: string): DiscoveryPlace[] {
  return WHITE_MOUNTAINS_PLACES.filter((place) => place.regionId === regionId);
}

export function placesInCategory(category: DiscoveryCategory): DiscoveryPlace[] {
  return WHITE_MOUNTAINS_PLACES.filter((place) => place.category === category);
}

export function familyForCategory(
  category: DiscoveryCategory,
): DiscoveryFamily {
  const family = DISCOVERY_FAMILIES.find((candidate) =>
    candidate.categories.includes(category),
  );
  if (!family) throw new Error(`No discovery family for ${category}`);
  return family;
}

export function placesInFamily(id: DiscoveryFamilyId): DiscoveryPlace[] {
  const family = DISCOVERY_FAMILIES.find((candidate) => candidate.id === id);
  if (!family) return [];
  return WHITE_MOUNTAINS_PLACES.filter((place) =>
    family.categories.includes(place.category),
  );
}

/** Tight bounds around a family's own places, for focusing that collection. */
export function familyBounds(id: DiscoveryFamilyId): DiscoveryBounds | null {
  const places = placesInFamily(id);
  if (!places.length) return null;
  return {
    west: Math.min(...places.map((place) => place.lon)),
    south: Math.min(...places.map((place) => place.lat)),
    east: Math.max(...places.map((place) => place.lon)),
    north: Math.max(...places.map((place) => place.lat)),
  };
}

/** The White Mountains region used by the pilot; kept as a named export. */
export const DISCOVERY_REGIONS: DiscoveryRegion[] = [WHITE_MOUNTAINS_REGION];

export function inRegionBounds(
  place: Pick<DiscoveryPlace, "lat" | "lon">,
  bounds: DiscoveryBounds,
): boolean {
  return (
    place.lat >= bounds.south &&
    place.lat <= bounds.north &&
    place.lon >= bounds.west &&
    place.lon <= bounds.east
  );
}
