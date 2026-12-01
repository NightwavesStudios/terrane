import Icon from "./Icon";

export interface PlanLink {
  label: string;
  href: string;
  /** One line saying what the link holds, never a promise about conditions. */
  note?: string;
}

/**
 * The consistent way out of Terrane.
 *
 * Every page that can lead to a trip shows the same block: labelled outbound
 * links, with the source's role stated and no claim of live access, conditions
 * or route beta.
 */
export default function PlanBlock({
  title,
  links,
  note = "Terrane links out to the sources that hold the detail. It does not publish route beta, access rules or live conditions.",
}: {
  title: string;
  links: PlanLink[];
  note?: string;
}) {
  if (!links.length) return null;

  return (
    <section className="data-card plan-block" aria-label="Plan">
      <p className="eyebrow">Plan</p>
      <h2>{title}</h2>
      <p className="plan-block__note">{note}</p>
      <div className="plan-links">
        {links.map((link) => (
          <a
            key={`${link.label}:${link.href}`}
            href={link.href}
            target="_blank"
            rel="noreferrer"
            className="plan-link"
          >
            <span>
              <strong>{link.label}</strong>
              {link.note ? <small>{link.note}</small> : null}
            </span>
            <Icon name="arrow" size={16} />
          </a>
        ))}
      </div>
    </section>
  );
}
