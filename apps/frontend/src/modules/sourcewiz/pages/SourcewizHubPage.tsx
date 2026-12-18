import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function SourcewizHubPage() {
  const navigate = useNavigate();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const cards = [
    {
      title: "All Products",
      description: "You can add new products and edit or delete existing products",
      to: "/admin/sourcewiz/products",
      iconBg: "#dcf5f2",
      icon: (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect x="3" y="6" width="13" height="15" rx="2.5" fill="#14b8a6" opacity="0.4" />
          <rect x="7" y="3" width="14" height="15" rx="2.5" fill="#0d9488" />
          <path d="M11 7h6M11 10h4" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      title: "Create Catalogue for a Buyer",
      description: "You can select products and create catalogues in multiple formats",
      to: "/admin/sourcewiz/create-catalogue",
      iconBg: "#ffeedd",
      icon: (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" fill="#f59e0b" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" fill="#f59e0b" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" fill="#f59e0b" />
          <path d="M17 14v6M14 17h6" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      title: "All Catalogues",
      description: "You can see all the catalogues, both active and draft, that you have created",
      to: "/admin/sourcewiz/catalogue-history",
      iconBg: "#ecfccb",
      icon: (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <polyline
            points="3 17 8.5 11.5 13 15.5 21 7.5"
            stroke="#65a30d"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="8.5" cy="11.5" r="1.5" fill="#65a30d" />
          <circle cx="13" cy="15.5" r="1.5" fill="#65a30d" />
          <circle cx="21" cy="7.5" r="2" fill="#65a30d" />
          <path d="M18 3.5v2M19 4.5h-2" stroke="#65a30d" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M5.5 8v1.5M6.25 8.75h-1.5" stroke="#65a30d" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      title: "Invoices & Quotations",
      description: "You can maintain all your buyer vendors documents at one place",
      to: "/admin/sourcewiz/quotations",
      iconBg: "#ede9fe",
      icon: (
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
          <path
            d="M7 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"
            fill="#8b5cf6"
          />
          <path
            d="M5 6H4a1 1 0 0 0-1 1v11a2 2 0 0 0 2 2"
            stroke="#a78bfa"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M9 8h7M9 12h7M9 16h4"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
  ];

  return (
    <div
      style={{
        padding: "44px 48px",
        maxWidth: 1020,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* ── Product Catalogue 2.0 Main Dashboard Cards (2x2 Grid) ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
          gap: 28,
        }}
      >
        {cards.map((card, idx) => {
          const isHovered = hoveredIndex === idx;
          return (
            <div
              key={card.title}
              onClick={() => navigate(card.to)}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
              style={{
                background: "#ffffff",
                border: isHovered ? "1px solid #e2e8f0" : "1px solid #f1f5f9",
                borderRadius: 16,
                padding: "32px 28px",
                minHeight: 205,
                cursor: "pointer",
                boxShadow: isHovered
                  ? "0 14px 28px -6px rgba(15, 23, 42, 0.08), 0 4px 10px -2px rgba(15, 23, 42, 0.04)"
                  : "0 4px 16px -2px rgba(15, 23, 42, 0.05), 0 1px 4px -1px rgba(15, 23, 42, 0.03)",
                transform: isHovered ? "translateY(-3px)" : "translateY(0)",
                transition: "all 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-start",
              }}
            >
              {/* Icon Badge */}
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 12,
                  backgroundColor: card.iconBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 22,
                  transition: "transform 0.2s ease",
                  transform: isHovered ? "scale(1.04)" : "scale(1)",
                }}
              >
                {card.icon}
              </div>

              {/* Title */}
              <h2
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: "#0f172a",
                  margin: "0 0 10px 0",
                  letterSpacing: "-0.015em",
                }}
              >
                {card.title}
              </h2>

              {/* Description */}
              <p
                style={{
                  fontSize: 13.5,
                  color: "#64748b",
                  lineHeight: 1.55,
                  margin: 0,
                }}
              >
                {card.description}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
