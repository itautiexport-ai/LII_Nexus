import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

type DocTabKey = "invoice" | "stuffing-sheet" | "si" | "vgm";

interface DocTabDef {
  key: DocTabKey;
  label: string;
  fullName: string;
  description: string;
  accent: string;
  accentSoft: string;
  icon: React.ReactNode;
}

const TABS: DocTabDef[] = [
  {
    key: "invoice",
    label: "Invoice",
    fullName: "Commercial Invoice",
    description: "Prepare export invoices with buyer, item, value and shipment details.",
    accent: "#4338CA",
    accentSoft: "#EEF2FF",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="13" y2="17" />
      </svg>
    ),
  },
  {
    key: "stuffing-sheet",
    label: "Stuffing Sheet",
    fullName: "Container Stuffing Sheet",
    description: "Record how cartons and items are loaded into each container.",
    accent: "#0F766E",
    accentSoft: "#F0FDFA",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="7" width="20" height="13" rx="1.5" />
        <line x1="7" y1="7" x2="7" y2="20" />
        <line x1="12" y1="7" x2="12" y2="20" />
        <line x1="17" y1="7" x2="17" y2="20" />
        <path d="M6 7V4h12v3" />
      </svg>
    ),
  },
  {
    key: "si",
    label: "SI",
    fullName: "Shipping Instruction",
    description: "Send shipping instructions to the forwarder / shipping line for BL drafting.",
    accent: "#B45309",
    accentSoft: "#FFFBEB",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 20h20" />
        <path d="M4 16l2-6h12l2 6" />
        <path d="M12 4v6" />
        <path d="M9 7h6" />
      </svg>
    ),
  },
  {
    key: "vgm",
    label: "VGM",
    fullName: "Verified Gross Mass",
    description: "Prepare verified gross mass declaration for export containers.",
    accent: "#7C3AED",
    accentSoft: "#F5F3FF",
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3v3" />
        <path d="M6 8h12l2 12H4L6 8z" />
        <path d="M9 13h6" />
        <path d="M12 11v4" />
      </svg>
    ),
  },
];

export default function ShippingDocumentationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as DocTabKey | null;
  const activeKey: DocTabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as DocTabKey) : "invoice";

  const navigate = useNavigate();

  const selectTab = (key: DocTabKey) => {
    if (key === "invoice") {
      navigate("/admin/shipping-dispatch/documentation/invoice");
      return;
    }
    if (key === "stuffing-sheet") {
      navigate("/admin/shipping-dispatch/documentation/stuffing-sheet");
      return;
    }
    if (key === "si") {
      navigate("/admin/shipping-dispatch/documentation/si");
      return;
    }
    if (key === "vgm") {
      navigate("/admin/shipping-dispatch/documentation/vgm");
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set("tab", key);
    setSearchParams(next, { replace: true });
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "28px 40px 60px",
        maxWidth: 1240,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div style={{ fontSize: 13, color: "#64748B", marginBottom: 8 }}>
        Shipping &amp; Dispatch <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
        <span style={{ color: "#0F172A", fontWeight: 500 }}>Documentation</span>
      </div>
      <h1 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
        Documentation
      </h1>
      <p style={{ color: "#64748B", fontSize: 14.5, margin: "0 0 26px" }}>
        Create and manage export shipping documents for every dispatch.
      </p>

      {/* Tab Buttons */}
      <div
        role="tablist"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 14,
          marginBottom: 24,
        }}
      >
        {TABS.map((tab) => {
          const isActive = tab.key === activeKey;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => selectTab(tab.key)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "16px 18px",
                borderRadius: 12,
                border: isActive ? `1.5px solid ${tab.accent}` : "1px solid #E2E8F0",
                background: isActive ? tab.accentSoft : "#FFFFFF",
                boxShadow: isActive
                  ? "0 6px 18px rgba(15, 23, 42, 0.08)"
                  : "0 1px 2px rgba(15, 23, 42, 0.04)",
                cursor: "pointer",
                textAlign: "left",
                transition: "all 0.15s ease",
              }}
            >
              <span
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 10,
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: isActive ? tab.accent : tab.accentSoft,
                  color: isActive ? "#FFFFFF" : tab.accent,
                }}
              >
                {tab.icon}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "#0F172A" }}>
                  {tab.label}
                </span>
                <span style={{ display: "block", fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
                  {tab.fullName}
                </span>
              </span>
            </button>
          );
        })}
      </div>

    </div>
  );
}
