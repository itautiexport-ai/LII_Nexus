import React from "react";
import { Link } from "react-router-dom";

export default function PpicPage() {
  return (
    <div style={{ padding: "24px 32px", maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
          Production / PPIC
        </div>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, color: "#0F172A" }}>
          PPIC
        </h1>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 20,
        }}
      >
        <Link
          to="/admin/production/ppic/bom"
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: 24,
            textDecoration: "none",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
          }}
        >
          <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
            BOM
          </h3>
          <div style={{ color: "#2563EB", fontWeight: 600, fontSize: 13.5 }}>
            Open Module &rarr;
          </div>
        </Link>

        <Link
          to="/admin/production/ppic/material-planning"
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: 24,
            textDecoration: "none",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
          }}
        >
          <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
            Material Planning
          </h3>
          <div style={{ color: "#2563EB", fontWeight: 600, fontSize: 13.5 }}>
            Open Module &rarr;
          </div>
        </Link>

        <Link
          to="/admin/production/ppic/job-order-planning"
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: 24,
            textDecoration: "none",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
          }}
        >
          <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
            Job Order Planning
          </h3>
          <div style={{ color: "#2563EB", fontWeight: 600, fontSize: 13.5 }}>
            Open Module &rarr;
          </div>
        </Link>

        <Link
          to="/admin/production/ppic/job-order"
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: 24,
            textDecoration: "none",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
          }}
        >
          <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 700, color: "#0F172A" }}>
            JOB Order
          </h3>
          <div style={{ color: "#2563EB", fontWeight: 600, fontSize: 13.5 }}>
            Open Module &rarr;
          </div>
        </Link>
      </div>
    </div>
  );
}
