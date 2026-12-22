import { useEffect, useRef } from "react";

// Coalesce imports/edits and avoid downloading the same list on every window focus.
export function useCatalogueRefresh(reload: () => unknown) {
  const current = useRef(reload); current.current = reload;
  useEffect(() => {
    let lastFocus = Date.now(); let timer: ReturnType<typeof setTimeout> | undefined;
    const changed = () => { clearTimeout(timer); timer = setTimeout(() => { void current.current(); }, 150); };
    const focus = () => {
      if (document.visibilityState === "hidden" || Date.now() - lastFocus < 30_000) return;
      lastFocus = Date.now(); changed();
    };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    window.addEventListener("lii-catalogue-products-updated", changed);
    return () => {
      clearTimeout(timer); window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("lii-catalogue-products-updated", changed);
    };
  }, []);
}
