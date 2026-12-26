import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { initSelectEnhancer } from "./shared/utils/selectEnhancer";
import { initTableEnhancer } from "./shared/utils/tableEnhancer";

initSelectEnhancer();
initTableEnhancer();

if ("serviceWorker" in navigator) {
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
