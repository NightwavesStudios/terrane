import { formatAccuracy, formatDistance } from "../lib/format";
import { distanceKm } from "../lib/geo";
import { useUserLocation } from "../state/LocationContext";
import { useRecord } from "../state/RecordContext";
import Icon from "./Icon";

interface Props {
  lat?: number | null;
  lon?: number | null;
}

/** A visible distance bar with an explicit locate/update action. */
export default function NearYou({ lat, lon }: Props) {
  const { units } = useRecord();
  const { location, status, error, locate } = useUserLocation();
  const point =
    typeof lat === "number" &&
    Number.isFinite(lat) &&
    typeof lon === "number" &&
    Number.isFinite(lon)
      ? { lat, lon }
      : null;
  const distance =
    point && location
      ? distanceKm(location.lat, location.lon, point.lat, point.lon)
      : null;
  const accuracy = location ? formatAccuracy(location.accuracyM, units) : "";

  return (
    <div className="near-you">
      <Icon name="compass" size={15} />
      <span className="near-you__text" aria-live="polite">
        {!point ? (
          "No coordinates are recorded here to measure from."
        ) : distance !== null ? (
          <>
            <strong>{formatDistance(distance, units)} away</strong> as the crow
            flies{accuracy ? ` · ${accuracy} accuracy` : ""}.
          </>
        ) : status === "locating" ? (
          "Reading your location…"
        ) : (
          "See how far this is from where you are right now."
        )}
      </span>
      {point ? (
        <button
          type="button"
          className="near-you__action"
          onClick={locate}
          disabled={status === "locating"}
        >
          {status === "locating"
            ? "Locating…"
            : distance !== null
              ? "Update"
              : "Use my location"}
        </button>
      ) : null}
      {error ? <small className="near-you__error">{error}</small> : null}
    </div>
  );
}
