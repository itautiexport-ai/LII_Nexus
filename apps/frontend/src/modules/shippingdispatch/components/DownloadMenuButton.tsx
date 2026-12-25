import React, { useEffect, useRef, useState } from "react";

interface DownloadMenuButtonProps {
  onDownloadExcel: () => void;
  onDownloadPdf: () => void;
  onDownloadWord: () => void;
  onDownloadAll?: () => void;
  disabled?: boolean;
  excelNote?: string;
}

export default function DownloadMenuButton({
  onDownloadExcel,
  onDownloadPdf,
  onDownloadWord,
  onDownloadAll,
  disabled = false,
  excelNote,
}: DownloadMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const run = (fn?: () => void) => {
    setOpen(false);
    if (fn) fn();
  };

  const itemStyle: React.CSSProperties = {
    width: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "9px 13px",
    border: "none",
    background: "#FFFFFF",
    color: "#0F172A",
    fontSize: 13,
    fontWeight: 600,
    textAlign: "left",
    cursor: "pointer",
    borderRadius: 7,
  };

  return (
    <div ref={wrapRef} style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        style={{
          height: 38,
          padding: "0 14px",
          borderRadius: 8,
          border: "1px solid #86EFAC",
          background: "#F0FDF4",
          color: "#15803D",
          fontSize: 13.5,
          fontWeight: 600,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.55 : 1,
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          whiteSpace: "nowrap",
        }}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Download</span>
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 1200,
            minWidth: 230,
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 10,
            padding: 6,
            boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
          }}
        >
          <button
            type="button"
            onClick={() => run(onDownloadExcel)}
            style={itemStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
          >
            <div>
              <div>Download Excel</div>
              {excelNote && <div style={{ fontSize: 11, fontWeight: 500, color: "#64748B" }}>{excelNote}</div>}
            </div>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 6,
                background: "#DCFCE7",
                color: "#15803D",
              }}
            >
              XLSX
            </span>
          </button>

          <button
            type="button"
            onClick={() => run(onDownloadPdf)}
            style={itemStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
          >
            <span>Download PDF</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 6,
                background: "#FEE2E2",
                color: "#B91C1C",
              }}
            >
              PDF
            </span>
          </button>

          <button
            type="button"
            onClick={() => run(onDownloadWord)}
            style={itemStyle}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#F8FAFC")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
          >
            <span>Download Word</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 6,
                background: "#DBEAFE",
                color: "#1D4ED8",
              }}
            >
              DOC
            </span>
          </button>

          <div style={{ height: 1, background: "#F1F5F9", margin: "5px 4px" }} />

          <button
            type="button"
            onClick={() =>
              run(
                onDownloadAll ||
                  (() => {
                    onDownloadExcel();
                    setTimeout(() => onDownloadWord(), 350);
                    setTimeout(() => onDownloadPdf(), 700);
                  })
              )
            }
            style={{ ...itemStyle, color: "#4338CA" }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#EEF2FF")}
            onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
          >
            <span>Download All Formats</span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: 6,
                background: "#EEF2FF",
                color: "#4338CA",
              }}
            >
              ALL
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
