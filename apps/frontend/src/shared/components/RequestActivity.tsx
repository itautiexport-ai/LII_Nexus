import { useState, useSyncExternalStore } from "react";
import { diagnosticsEnabled, getPendingRequests, performanceSnapshot, subscribeActivity } from "../performance/requestActivity";

export function RequestActivity() {
  const pending = useSyncExternalStore(subscribeActivity, getPendingRequests, () => 0);
  const [snapshot, setSnapshot] = useState<ReturnType<typeof performanceSnapshot> | null>(null);
  return <div data-network-pending={pending}>
    {pending > 0 && <div role="status" aria-live="polite" style={{ position: "fixed", bottom: 12, left: 12, zIndex: 9999,
      maxWidth: "calc(100vw - 24px)", padding: "10px 14px", background: "#eff6ff", color: "#1e3a8a", border: "1px solid #bfdbfe", borderRadius: 8 }}>
      Loading data… Please wait.
    </div>}
    {diagnosticsEnabled && <details style={{ position: "fixed", bottom: 12, right: 12, maxWidth: "min(600px, 90vw)", maxHeight: "50vh", overflow: "auto", zIndex: 10000, background: "white", border: "1px solid #cbd5e1", padding: 8 }}>
      <summary>Local performance</summary>
      <button type="button" onClick={() => setSnapshot(performanceSnapshot())}>Read timings</button>
      <pre style={{ fontSize: 11, whiteSpace: "pre-wrap" }}>{snapshot ? JSON.stringify(snapshot, null, 2) : "In-memory timings only. No data sent or stored."}</pre>
    </details>}
  </div>;
}
