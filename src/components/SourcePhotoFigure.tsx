import { useState } from "react";
import type { SourcePhoto } from "../types/photos";

/**
 * A Commons photograph with the credit the licence requires. The caption names
 * the place; the credit line links the author's file page and the licence.
 * A failed image hides the figure rather than leaving a broken frame.
 */
export default function SourcePhotoFigure({
  photo,
  variant = "aside",
}: {
  photo: SourcePhoto;
  /** "banner" fills the page column; "aside" sits in a header's right column. */
  variant?: "aside" | "banner";
}) {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  /* Some source credits repeat the licence in brackets, and the line prints
     the licence again. Drop the bracketed copy so it appears once. */
  const credit = photo.credit.replace(
    /\s*\((?:published under\s+)?[^)]*(?:CC[ -]|public domain)[^)]*\)\s*$/i,
    "",
  );

  return (
    <figure
      className={
        variant === "banner" ? "source-photo source-photo--banner" : "source-photo"
      }
    >
      <img
        src={photo.src}
        width={photo.width}
        height={photo.height}
        alt={photo.alt}
        loading="eager"
        decoding="async"
        onError={() => setFailed(true)}
      />
      <figcaption>
        <span className="source-photo__caption">{photo.caption}</span>
        <span>
          {" "}Photo:{" "}
          <a href={photo.filePage} target="_blank" rel="noreferrer">
            {credit}
          </a>
          {" · "}
          {photo.licenceUrl ? (
            <a href={photo.licenceUrl} target="_blank" rel="noreferrer">
              {photo.licence}
            </a>
          ) : (
            photo.licence
          )}
          {" · Wikimedia Commons"}
        </span>
      </figcaption>
    </figure>
  );
}
