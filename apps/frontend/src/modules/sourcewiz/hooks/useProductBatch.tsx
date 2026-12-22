import { useEffect, useState } from "react";

export function useProductBatch<T>(products: T[], resetKey: string) {
  const [limit, setLimit] = useState(24);
  useEffect(() => setLimit(24), [resetKey]);
  return { visible: products.slice(0, limit), remaining: Math.max(0, products.length - limit), more: () => setLimit(value => value + 24) };
}
export function ProductBatchMore({ remaining, more }: { remaining: number; more: () => void }) {
  return remaining > 0 ? <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: 20 }}>
    <button type="button" onClick={more}>Show next {Math.min(24, remaining)} products ({remaining} remaining)</button>
  </div> : null;
}
