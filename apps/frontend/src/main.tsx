import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { initSelectEnhancer } from "./shared/utils/selectEnhancer";
import { initTableEnhancer } from "./shared/utils/tableEnhancer";

initSelectEnhancer();
initTableEnhancer();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    if (import.meta.env.DEV) {
      // Unregister stale SW in local dev so Safari never caches dev errors
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      }).catch(() => {});
    } else {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-blocking if SW unavailable (e.g. plain HTTP non-localhost)
      });
    }
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
