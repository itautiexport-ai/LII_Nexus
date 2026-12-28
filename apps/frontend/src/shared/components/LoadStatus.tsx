import { LoadingSkeleton } from "./LoadingSkeleton";
export function LoadStatus({ loading, error, retry, skeleton = false, label = "Loading data…" }: {
  loading: boolean; skeleton?: boolean; error?: string | null; retry?: () => unknown; label?: string;
}) {
  if (loading) return skeleton ? <LoadingSkeleton label={label} /> : <p role="status" aria-live="polite" style={{padding:16}}>⏳ {label}</p>;
  if (error) return <div role="alert" style={{ padding: 16, color: "#9f1239" }}>{error} {retry && <button type="button" onClick={retry}>Retry</button>}</div>;
  return null;
}
