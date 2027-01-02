import "./shared/styles/loading.css";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { initSelectEnhancer } from "./shared/utils/selectEnhancer";
import { initTableEnhancer } from "./shared/utils/tableEnhancer";
import "./shared/styles/mobileResponsive.css";

initSelectEnhancer();
initTableEnhancer();

performance.mark("nexus-entry-start");
if (import.meta.env.DEV && "serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations().then(registrations => {
    registrations.forEach(registration => {
      const worker = registration.active || registration.waiting || registration.installing;
      if (worker && new URL(worker.scriptURL).pathname === "/sw.js") void registration.unregister();
    });
  }).catch(() => undefined);
}
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Non-blocking if SW unavailable (e.g. plain HTTP non-localhost)
    });
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
