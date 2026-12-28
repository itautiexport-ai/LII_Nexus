import { LoadingSkeleton } from "./LoadingSkeleton";
export function LoadStatus({ loading, error, retry, label = "Loading data…" }: {
  loading: boolean; error?: string | null; retry?: () => unknown; label?: string;
}) {
  if (loading) return <LoadingSkeleton label={label} />;
  if (error) return <div role="alert" style={{ padding: 16, color: "#9f1239" }}>{error} {retry && <button type="button" onClick={retry}>Retry</button>}</div>;
  return null;
}
