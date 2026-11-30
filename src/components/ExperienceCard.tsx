import { Link } from "react-router-dom";
import {
  EXPERIENCE_ACTIVITY_LABELS,
  EXPERIENCE_TYPE_BY_ID,
} from "../data/experienceTypes";
import { formatDistance } from "../lib/format";
import { useRecord } from "../state/RecordContext";
import type { ExperienceIndexEntry } from "../types/experience";

export default function ExperienceCard({
  entry,
  distanceKm,
  compact = false,
}: {
  entry: ExperienceIndexEntry;
  distanceKm?: number | null;
  compact?: boolean;
}) {
  const { units } = useRecord();
  const type = EXPERIENCE_TYPE_BY_ID.get(entry.type);
  const activities = entry.activities
    .slice(0, compact ? 2 : undefined)
    .map((activity) => EXPERIENCE_ACTIVITY_LABELS[activity])
    .join(" · ");
  const place = entry.region || entry.country;

  return (
    <Link
      to={entry.canonicalUrl}
      className={`experience-card${compact ? " experience-card--compact" : ""}`}
    >
      <p className="experience-card__eyebrow">
        {type?.label ?? entry.type}
        {activities ? ` · ${activities}` : ""}
      </p>
      <h3 className="experience-card__name">{entry.name}</h3>
      {!compact && entry.summary ? (
        <p className="experience-card__summary">{entry.summary}</p>
      ) : null}
      <div className="experience-card__foot">
        <span>{place}</span>
        <span>
          {typeof distanceKm === "number"
            ? `${formatDistance(distanceKm, units)} away`
            : "Source-checked"}
        </span>
      </div>
    </Link>
  );
}
