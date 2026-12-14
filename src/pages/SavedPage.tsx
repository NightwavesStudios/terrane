import CollectionsPage from "./CollectionsPage";

/**
 * The saved page. A save needs no account and no session: every reader sees
 * their own lists, kept by the one store module.
 */
export default function SavedPage() {
  return <CollectionsPage />;
}
