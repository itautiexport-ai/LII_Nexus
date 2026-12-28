type Sample = { endpoint: string; durationMs: number; status: number; outcome: "success" | "error" | "cancelled" };
let nextId = 0;
const active = new Map<number, { started: number; endpoint: string; dataRead:boolean }>();
const listeners = new Set<() => void>();
const samples: Sample[] = [];
const local = typeof location !== "undefined" && ["localhost", "127.0.0.1", "::1"].includes(location.hostname);
export const diagnosticsEnabled = local && (import.meta.env.DEV || import.meta.env.VITE_LOCAL_PERFORMANCE === "true");
const emit = () => listeners.forEach(listener => listener());
export const subscribeActivity = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getPendingRequests = () => active.size;
export const getLastRequestId = () => nextId;
export const getPendingDataRequestsSince = (since:number) => [...active].filter(([id,item])=>id>since&&item.dataRead).length;

// Fixed endpoint labels only. Never retain URLs, query values, headers, bodies or identities.
function label(url: string) {
  const path = url.split("?")[0];
  for (const route of ["/catalogue/products", "/catalogue/records", "/documents", "/users", "/crm/leads", "/orders-in-hand", "/task-center", "/auth"]) {
    if (path === route || path.startsWith(route + "/")) return route;
  }
  return "/other";
}
export function beginRequest(url = "", method = "GET") {
  const id = ++nextId;
  const background = /(?:^|\/)(auth|notifications|me|table-freeze-settings|jarvis)(?:\/|\?|$)/.test(url);
  active.set(id, { started: performance.now(), endpoint: label(url), dataRead:!background && (method.toUpperCase()==="GET" || (method.toUpperCase()==="POST" && /\/(reports\/run|costing\/calculate-cft|kpi-engine\/validate-formula|catalogue\/public-records)(?:\/|\?|$)/.test(url))) }); emit(); return id;
}
export function finishRequest(id: number | undefined, status = 0, cancelled = false) {
  if (id === undefined) return;
  const item = active.get(id);
  if (!item) return;
  active.delete(id);
  if (diagnosticsEnabled) {
    samples.push({ endpoint: item.endpoint, durationMs: Number((performance.now() - item.started).toFixed(1)), status,
      outcome: cancelled ? "cancelled" : status >= 200 && status < 400 ? "success" : "error" });
    if (samples.length > 200) samples.shift();
  }
  emit();
}
let longTaskCount = 0;
let longTaskTotalMs = 0;
if (diagnosticsEnabled && typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) { longTaskCount++; longTaskTotalMs += entry.duration; }
  });
  observer.observe({ type: "longtask", buffered: true });
}
export function performanceSnapshot() {
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const paint = performance.getEntriesByName("first-contentful-paint")[0];
  const ready = performance.getEntriesByName("nexus-react-ready")[0];
  return { pending: active.size, longTasks: { count: longTaskCount, totalMs: Math.round(longTaskTotalMs) }, requests: [...samples], navigation: navigation ? {
    ttfbMs: Math.round(navigation.responseStart - navigation.startTime),
    domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
    loadMs: Math.round(navigation.loadEventEnd),
    firstContentfulPaintMs: paint ? Math.round(paint.startTime) : null,
    reactReadyMs: ready ? Math.round(ready.startTime) : null,
  } : null };
}
