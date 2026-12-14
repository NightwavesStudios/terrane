import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import Icon from "../components/Icon";
import PageMetaTags from "../components/PageMetaTags";
import { fixedPageMeta } from "../lib/siteMeta";

export default function NotFoundPage() {
  return (
    <div className="content-page">
      <PageMetaTags meta={fixedPageMeta("/not-found")} />
      <EmptyState
        icon="compass"
        eyebrow="404 / Off the map"
        title="Page not found."
      >
        <Link to="/" className="text-link">
          Return to Explore <Icon name="arrow" size={16} />
        </Link>
      </EmptyState>
    </div>
  );
}
