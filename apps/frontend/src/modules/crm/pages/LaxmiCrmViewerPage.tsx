import React from "react";

interface LaxmiCrmViewerPageProps {
  variant: "lcrm1" | "lcrm2";
}

const CONFIG: Record<"lcrm1" | "lcrm2", { title: string; subtitle: string; src: string }> = {
  lcrm1: {
    title: "LCRM1 — Laxmi CRM Features",
    subtitle: "Laxmi CRM Features Roadmap",
    src: "/laxmi-crm/Laxmi_CRM_Features_Roadmap_for_ERP.html",
  },
  lcrm2: {
    title: "LCRM2 — Laxmi CRM Demo",
    subtitle: "Interactive Laxmi CRM Demo",
    src: "/laxmi-crm/Laxmi_CRM_Demo_for_ERP.html",
  },
};

export default function LaxmiCrmViewerPage({ variant }: LaxmiCrmViewerPageProps) {
  const cfg = CONFIG[variant];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 88px)", width: "100%" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 14px",
          background: "#ffffff",
          borderBottom: "1px solid #e2e8f0",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontWeight: 700, fontSize: 15, color: "#0f172a" }}>{cfg.title}</span>
          <span style={{ fontSize: 12, color: "#64748b" }}>{cfg.subtitle}</span>
        </div>
        <a
          href={cfg.src}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            padding: "5px 12px",
            borderRadius: 6,
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            color: "#1e293b",
            fontSize: 12.5,
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          ↗ Open Fullscreen
        </a>
      </div>
      <iframe
        key={cfg.src}
        src={cfg.src}
        title={cfg.title}
        style={{
          flex: 1,
          width: "100%",
          height: "100%",
          border: "none",
          background: "#ffffff",
        }}
      />
    </div>
  );
}

