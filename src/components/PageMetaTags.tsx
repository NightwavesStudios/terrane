import { useEffect } from "react";
import { enforceSingleHeadTags } from "../lib/headTags";
import {
  DEFAULT_SOCIAL_IMAGE,
  SITE_NAME,
  absoluteUrl,
  type PageMeta,
} from "../lib/siteMeta";

/**
 * The head tags for one page: title, description, canonical, social card and
 * any structured data.
 *
 * React 19 moves `<title>`, `<meta>` and `<link>` into the document head from
 * anywhere in the tree, and removes them again on navigation. A page that
 * forgets this component has no title, which the page-meta test catches.
 *
 * The static fallback in `index.html` sits in the head before these tags, so
 * the effect removes it: a head with two titles or two descriptions is a
 * mistake a crawler reads as one page with two names.
 */
export default function PageMetaTags({ meta }: { meta: PageMeta }) {
  useEffect(() => {
    enforceSingleHeadTags();
  }, [meta.path, meta.title]);

  const canonical = absoluteUrl(meta.path);
  const image = absoluteUrl(meta.image ?? DEFAULT_SOCIAL_IMAGE);
  return (
    <>
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      <link rel="canonical" href={canonical} />
      <meta
        name="robots"
        content={meta.private ? "noindex, nofollow" : "index, follow"}
      />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content="website" />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={image} />
      <meta name="twitter:card" content="summary" />
      <meta name="twitter:title" content={meta.title} />
      <meta name="twitter:description" content={meta.description} />
      <meta name="twitter:image" content={image} />
      {meta.structuredData ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(meta.structuredData),
          }}
        />
      ) : null}
    </>
  );
}
