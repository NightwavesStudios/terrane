import Icon from "./Icon";

interface Props {
  verified: boolean;
  /** Keep the label short inside dense list rows. */
  compact?: boolean;
}

/**
 * One honest label for both classes of POI.
 *
 * `verified` means the weekly live check found an exact page that establishes
 * the activity at this place. `source-only` means the record has a working
 * source page but has not passed that check; it must never be called verified.
 */
export default function DoabilityBadge({ verified, compact = false }: Props) {
  if (verified) {
    return (
      <span
        className={`doability-badge doability-badge--verified${
          compact ? " doability-badge--compact" : ""
        }`}
        title="A live exact doability source confirms this activity at this place."
      >
        <Icon name="check" size={12} />
        {compact ? "Verified" : "Doability verified"}
      </span>
    );
  }

  return (
    <span
      className={`doability-badge doability-badge--source${
        compact ? " doability-badge--compact" : ""
      }`}
      title="This record has an exact source page, but no live doability check confirms the activity here."
    >
      <span className="doability-badge__dot" aria-hidden="true" />
      {compact ? "Source-only" : "Source-only · not verified"}
    </span>
  );
}
