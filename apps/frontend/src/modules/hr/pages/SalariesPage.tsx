import React from "react";
import { useNavigate } from "react-router-dom";

export default function SalariesPage() {
  const navigate = useNavigate();

  const cards = [
    {
      title: "Weekly Payroll",
      description: "Select week range and upload weekly department salary documents.",
      to: "/admin/hr/weekly-payroll",
      badge: "Upload",
    },
    {
      title: "View Salary",
      description: "View saved Weekly & auto-converted Monthly department salary reports.",
      to: "/admin/hr/salary-records",
      badge: "Weekly / Monthly",
    },
  ];

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 56px",
        maxWidth: 1280,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#64748B", marginBottom: 6 }}>
          HR <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
          <span style={{ color: "#0F172A", fontWeight: 600 }}>Salaries</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
          Salaries
        </h1>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
          gap: 20,
        }}
      >
        {cards.map((card) => (
          <div
            key={card.to}
            onClick={() => navigate(card.to)}
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 14,
              padding: "22px 24px",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
              transition: "transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: 14,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-2px)";
              e.currentTarget.style.boxShadow = "0 10px 24px rgba(15, 23, 42, 0.08)";
              e.currentTarget.style.borderColor = "#99F6E4";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 2px 8px rgba(15, 23, 42, 0.04)";
              e.currentTarget.style.borderColor = "#E2E8F0";
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#0F172A" }}>
                  {card.title}
                </h2>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: "#0F766E",
                    background: "#F0FDFA",
                    border: "1px solid #99F6E4",
                    padding: "3px 10px",
                    borderRadius: 999,
                  }}
                >
                  {card.badge}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: "#64748B", lineHeight: 1.55 }}>
                {card.description}
              </p>
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0F766E" }}>
              Open →
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
