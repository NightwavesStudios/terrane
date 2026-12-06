/**
 * Human-readable orientation for an imported activity place.
 *
 * This is deliberately factual and place-shaped rather than a provenance note:
 * the page's "About" area should describe what the place is, not the OSM tag
 * that produced the row. It is still a source note, not editorial copy; the
 * page marks it as such until an editor writes a local guide.
 */
export function activitySummary(activity, region, country) {
  const where =
    region && region !== "Countrywide" ? `${region}, ${country}` : country;
  switch (activity) {
    case "via-ferrata":
      return `A protected climbing route in ${where}, with fixed cables, ladders or rungs. Check the current grade and equipment before committing.`;
    case "whitewater":
      return `A whitewater feature on a river in ${where}. The open record names the feature; it does not describe the full river line, flow or access.`;
    case "surfing":
      return `A surf break in ${where}. The open record gives the break a name and a position, not a board recommendation or a seasonal forecast.`;
    case "scuba-diving":
      return `A dive site in ${where}. Entry, depth and hazards appear only where the source records them.`;
    case "kayaking":
      return `A paddling route in ${where}. The open record identifies the route; check water levels, portages and access before launching.`;
    case "hiking":
      return `A long-distance walking route through ${where}. It is a named line on the map, not a turn-by-turn guide.`;
    case "backpacking":
      return `A multi-day walking route through ${where}. Check permits, campsites and water before committing to an overnight trip.`;
    case "alpine-skiing":
      return `A downhill ski run in ${where}. It is a named piste, not a condition report or a lift-status check.`;
    case "snowboarding":
      return `A snow park in ${where}. Check which features are built and open before travelling.`;
    case "ski-touring":
      return `A ski-touring route in ${where}. Treat it as a line to research, not a substitute for avalanche training or local guidance.`;
    case "cross-country-skiing":
      return `A cross-country ski trail in ${where}. Check grooming, fees and snow cover with the trail operator.`;
    case "snowshoeing":
      return `A snowshoe route in ${where}. Check snow cover, access and avalanche exposure before setting out.`;
    case "sledding":
      return `A sled run in ${where}. Check snow cover, access and whether the run is open.`;
    case "horse-riding":
      return `A horse-riding route in ${where}. Check bridleway access, gates and ground conditions locally.`;
    case "mountain-biking":
      return `A mountain-bike route in ${where}. It is a named trail line, not a difficulty grade or a current conditions report.`;
    case "cycling":
      return `A long-distance cycle route through ${where}. Check surface, access and closures before following it.`;
    case "bikepacking":
      return `A multi-day bikepacking route through ${where}. Check surface, water, resupply, camping rules and closures before following it.`;
    case "tubing":
      return `A river-tubing stretch in ${where}. Check flow, access and whether the stretch is open for tubing.`;
    case "canoeing":
      return `A canoe route in ${where}. Check water levels, portages, access and current conditions before setting out.`;
    case "rafting":
      return `A rafting run in ${where}. Check whether an operator is running, the grade and flow, and access before booking or travelling.`;
    case "stand-up-paddleboarding":
      return `A stand-up paddleboarding launch spot in ${where}. Check access, wind, currents and local rules before getting on the water.`;
    case "canyoning":
      return `A canyoning route in ${where}. Ropework, water levels and weather all matter; treat the record as a place to research, not a route guide.`;
    case "freediving":
      return `A freediving site in ${where}. Depth, currents and boat traffic are not recorded here; dive with a trained buddy and a local briefing.`;
    case "snorkeling":
      return `A snorkelling site in ${where}. Check access, currents, boat traffic and visibility locally.`;
    case "open-water-swimming":
      return `An open-water swimming area in ${where}. Check access, water quality, currents and whether the site is officially open.`;
    case "trail-running":
      return `A running route in ${where}. It is a named line on the map, not a surface or distance guide.`;
    case "scrambling":
      return `An alpine hiking route in ${where}, classified by the source as T5: hands may be needed and the ground is exposed.`;
    case "mountaineering":
      return `A glacier-grade alpine route in ${where}, classified by the source as T6. Ropework, equipment and local judgement are required.`;
    case "trekking":
      return `A long-distance international walking route through ${where}. Plan stages, supplies and access rather than treating it as a day walk.`;
    case "paragliding":
      return `A paragliding takeoff in ${where}. A mapped launch site is not a site briefing, a wind check or a licence.`;
    case "hang-gliding":
      return `A hang-gliding launch site in ${where}. A mapped launch is not a site briefing, a wind check or a licence.`;
    case "backcountry-skiing":
      return `An ungroomed backcountry ski line in ${where}. Check the snowpack, forecast, access and closures before committing.`;
    case "road-cycling":
      return `A signed cycle route on a paved surface through ${where}. Check traffic, access and closures before following it.`;
    case "gravel-cycling":
      return `A signed cycle route on gravel or unpaved surface through ${where}. Check surface, access and closures before following it.`;
    default:
      return `An outdoor activity place in ${where}.`;
  }
}
