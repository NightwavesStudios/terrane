/**
 * A photograph with the credit its licence requires.
 *
 * `src` may be a file in `public/photos/` or a Wikimedia Commons thumbnail.
 * `filePage` and `licenceUrl` are always the source's own pages, so a reader
 * can check the licence and the author's own description.
 */
export type SourcePhoto = {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  credit: string;
  licence: string;
  licenceUrl: string;
  filePage: string;
  /** A category illustration, not a photograph of this specific place. */
  representative?: boolean;
};
