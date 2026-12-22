import { useCallback, useEffect, useRef, useState } from "react";

// Request sequencing for read-only loaders. No retries or writes run automatically.
export function useReadOnlyLoad<T>(read: () => Promise<T>, apply: (value: T) => void) {
  const readRef = useRef(read);
  const applyRef = useRef(apply);
  readRef.current = read;
  applyRef.current = apply;
  const version = useRef(0);
  const mounted = useRef(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const request = ++version.current;
    setLoading(true); setError(null);
    try {
      const value = await readRef.current();
      if (mounted.current && request === version.current) applyRef.current(value);
    } catch {
      if (mounted.current && request === version.current) setError("Unable to load data. Please try again.");
    } finally {
      if (mounted.current && request === version.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => { mounted.current = false; ++version.current; };
  }, [reload]);
  return { loading, error, reload };
}
