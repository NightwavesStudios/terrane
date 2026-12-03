import { useState } from "react";
import type { SourcePhoto } from "../data/tabPhotos";

/**
 * A Commons photograph with the credit the licence requires. The caption names
 * the place; the credit line links the author's file page and the licence.
 * A failed image hides the figure rather than leaving a broken frame.
 */
export default function SourcePhotoFigure({ photo }: { photo: SourcePhoto }) {
  const [failed, setFailed] = useState(false);

  if (failed) return null;

  return (
    <figure className="source-photo">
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
            {photo.credit}
          </a>
          {" · "}
          <a href={photo.licenceUrl} target="_blank" rel="noreferrer">
            {photo.licence}
          </a>
          {" · Wikimedia Commons"}
        </span>
      </figcaption>
    </figure>
  );
}
