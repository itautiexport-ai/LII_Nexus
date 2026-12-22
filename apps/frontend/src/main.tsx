import React from "react";
import ReactDOM from "react-dom/client";
import App from "./app/App";
import { initSelectEnhancer } from "./shared/utils/selectEnhancer";
import { initTableEnhancer } from "./shared/utils/tableEnhancer";
import "./shared/styles/mobileResponsive.css";

initSelectEnhancer();
initTableEnhancer();

performance.mark("nexus-entry-start");
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
