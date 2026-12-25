import React, { useState } from "react";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import DownloadMenuButton from "./DownloadMenuButton";

export interface ActiveSignatoryInfo {
  id: string;
  signatoryName: string;
  designation: string;
  companyLabel: string;
  fileUrl: string;
}

export interface ReviewCell {
  v: string;
  ov: string;
  f?: boolean;
}

export interface ReviewSheet {
  name: string;
  hidden?: boolean;
  cells: Record<string, ReviewCell>;
}

export interface ReviewFormField {
  id: string;
  label: string;
  row: number;
  col: number;
  cellKey: string;
  isFormula?: boolean;
  isMultiline?: boolean;
  unit?: string;
}

export interface ReviewFormTableColumn {
  key: string;
  col: number;
  label: string;
  shortLabel: string;
  groupLabel?: string;
  isFormula?: boolean;
  isNumeric?: boolean;
}

export interface ReviewFormTableRow {
  row: number;
  isTotal?: boolean;
  totalLabel?: string;
  isEmptyTemplate?: boolean;
}

export interface ReviewFormTable {
  id: string;
  title: string;
  headerRows: number[];
  startRow: number;
  endRow: number;
  minCol: number;
  maxCol: number;
  columns: ReviewFormTableColumn[];
  rows: ReviewFormTableRow[];
}

export interface ReviewFormBlock {
  type: "section" | "table";
  id: string;
  title: string;
  orderRow: number;
  fields?: ReviewFormField[];
  table?: ReviewFormTable;
}

export interface ReviewSheetSchema {
  sheetName: string;
  title?: string;
  logoSrc?: string;
  blocks: ReviewFormBlock[];
}

interface InvoiceA4LandscapeReviewProps {
  meta: {
    invoiceNo: string;
    invoiceDate: string;
    buyerName: string;
    formatName: string;
  };
  sheets: ReviewSheet[];
  formSchemas: ReviewSheetSchema[];
  activeSignatory?: ActiveSignatoryInfo | null;
  onBackToEdit: () => void;
  onDownloadExcel: () => void;
  onDownloadWord?: () => void;
  canDownloadExcel: boolean;
}

export default function InvoiceA4LandscapeReview({
  meta,
  sheets,
  formSchemas,
  activeSignatory,
  onBackToEdit,
  onDownloadExcel,
  onDownloadWord,
  canDownloadExcel,
}: InvoiceA4LandscapeReviewProps) {
  const visibleSchemas = formSchemas.filter((sc) => sheets.some((s) => s.name === sc.sheetName && !s.hidden));
  const [selectedTab, setSelectedTab] = useState<string>("ALL");

  const schemasToRender =
    selectedTab === "ALL" ? visibleSchemas : visibleSchemas.filter((sc) => sc.sheetName === selectedTab);

  const handlePrint = () => {
    window.print();
  };

  const renderReviewTable = (table: ReviewFormTable, sheet: ReviewSheet) => {
    const rowHasValue = (rowNum: number) =>
      table.columns.some((col) => {
        const c = sheet.cells[`${rowNum},${col.col}`];
        return c && c.v.trim() !== "";
      });

    const visibleRows = table.rows.filter((r) => r.isTotal || !r.isEmptyTemplate || rowHasValue(r.row));
    const dense = table.columns.length > 12;
    const hasGroupHeaders = table.columns.some((c) => !!c.groupLabel);

    const headerGroups: Array<{ label: string; span: number; col?: ReviewFormTableColumn }> = [];
    if (hasGroupHeaders) {
      let i = 0;
      while (i < table.columns.length) {
        const col = table.columns[i];
        if (!col.groupLabel) {
          headerGroups.push({ label: col.shortLabel, span: 1, col });
          i++;
        } else {
          let span = 1;
          while (i + span < table.columns.length && table.columns[i + span].groupLabel === col.groupLabel) {
            span++;
          }
          headerGroups.push({ label: col.groupLabel, span });
          i += span;
        }
      }
    }

    const thBase: React.CSSProperties = {
      border: "1px solid #94A3B8",
      padding: dense ? "4px 4px" : "6px 8px",
      fontSize: dense ? 9 : 11,
      fontWeight: 700,
      color: "#0F172A",
      background: "#F1F5F9",
      lineHeight: 1.2,
    };

    const tdBase: React.CSSProperties = {
      border: "1px solid #CBD5E1",
      padding: dense ? "3.5px 4px" : "5px 8px",
      fontSize: dense ? 9 : 11,
      color: "#0F172A",
      lineHeight: 1.25,
    };

    return (
      <div key={table.id} style={{ marginTop: 10, marginBottom: 10 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: "#1E293B",
            textTransform: "uppercase",
            letterSpacing: "0.03em",
            marginBottom: 4,
          }}
        >
          {table.title}
        </div>
        <table
          data-no-enhance="true"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: dense ? "auto" : "auto",
          }}
        >
          <thead>
            {hasGroupHeaders ? (
              <>
                <tr>
                  {headerGroups.map((g, idx) =>
                    g.col ? (
                      <th
                        key={idx}
                        rowSpan={2}
                        style={{ ...thBase, textAlign: g.col.isNumeric ? "right" : "left" }}
                      >
                        {g.label}
                      </th>
                    ) : (
                      <th key={idx} colSpan={g.span} style={{ ...thBase, textAlign: "center", background: "#E2E8F0" }}>
                        {g.label}
                      </th>
                    )
                  )}
                </tr>
                <tr>
                  {table.columns
                    .filter((c) => !!c.groupLabel)
                    .map((col) => (
                      <th
                        key={col.key}
                        style={{ ...thBase, textAlign: col.isNumeric ? "right" : "left", background: "#F8FAFC" }}
                      >
                        {col.shortLabel}
                      </th>
                    ))}
                </tr>
              </>
            ) : (
              <tr>
                {table.columns.map((col) => (
                  <th key={col.key} style={{ ...thBase, textAlign: col.isNumeric ? "right" : "left" }}>
                    {col.label}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {visibleRows.map((tr) => (
              <tr
                key={tr.row}
                style={{
                  background: tr.isTotal ? "#F1F5F9" : "#FFFFFF",
                  fontWeight: tr.isTotal ? 700 : 400,
                }}
              >
                {table.columns.map((col, cIdx) => {
                  const cell = sheet.cells[`${tr.row},${col.col}`];
                  const val = cell?.v ?? (tr.isTotal && cIdx === 0 ? tr.totalLabel || "Total" : "");
                  const isNum = col.isNumeric || (tr.isTotal && cIdx > 0 && /^-?[\d,.]+$/.test(val));
                  return (
                    <td
                      key={col.key}
                      style={{
                        ...tdBase,
                        textAlign: isNum ? "right" : "left",
                        whiteSpace: dense && !col.label.toLowerCase().includes("desc") ? "nowrap" : "normal",
                      }}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderSectionCard = (block: ReviewFormBlock, sheet: ReviewSheet) => {
    const fields = block.fields || [];
    if (fields.length === 0) return null;
    const isFullWidth = fields.some((f) => f.isMultiline) || fields.length >= 9;

    return (
      <div
        key={block.id}
        style={{
          gridColumn: isFullWidth ? "1 / -1" : undefined,
          border: "1px solid #CBD5E1",
          borderRadius: 6,
          overflow: "hidden",
          background: "#FFFFFF",
          breakInside: "avoid",
        }}
      >
        <div
          style={{
            padding: "5px 10px",
            background: "#F1F5F9",
            borderBottom: "1px solid #CBD5E1",
            fontSize: 10.5,
            fontWeight: 700,
            color: "#1E293B",
            textTransform: "uppercase",
            letterSpacing: "0.03em",
          }}
        >
          {block.title}
        </div>
        <div
          style={{
            padding: "7px 10px",
            display: "grid",
            gridTemplateColumns: isFullWidth ? "repeat(3, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))",
            gap: "5px 14px",
          }}
        >
          {fields.map((f) => {
            const val = sheet.cells[f.cellKey]?.v ?? "";
            return (
              <div
                key={f.id}
                style={{
                  gridColumn: f.isMultiline ? "1 / -1" : undefined,
                  display: "flex",
                  flexDirection: "column",
                  gap: 1,
                }}
              >
                <span style={{ fontSize: 9.5, fontWeight: 600, color: "#64748B" }}>{f.label}</span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 500,
                    color: val ? "#0F172A" : "#94A3B8",
                    whiteSpace: f.isMultiline ? "pre-wrap" : "normal",
                    lineHeight: 1.35,
                  }}
                >
                  {val ? `${val}${f.unit ? ` ${f.unit}` : ""}` : "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Group contiguous section blocks into 2-column grids separated by full-width tables
  const groupBlocksForA4 = (blocks: ReviewFormBlock[]) => {
    const groups: Array<{ kind: "sections"; items: ReviewFormBlock[] } | { kind: "table"; item: ReviewFormBlock }> = [];
    for (const b of blocks) {
      if (b.type === "table") {
        groups.push({ kind: "table", item: b });
      } else {
        const last = groups[groups.length - 1];
        if (last && last.kind === "sections") {
          last.items.push(b);
        } else {
          groups.push({ kind: "sections", items: [b] });
        }
      }
    }
    return groups;
  };

  return (
    <div>
      {/* Print Stylesheet for Exact A4 Landscape */}
      <style>{`
        @page {
          size: A4 landscape;
          margin: 8mm;
        }
        @media print {
          body * {
            visibility: hidden !important;
          }
          .a4-review-print-root,
          .a4-review-print-root * {
            visibility: visible !important;
          }
          .a4-review-print-root {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: #FFFFFF !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .a4-review-no-print {
            display: none !important;
          }
          .a4-landscape-sheet {
            width: 100% !important;
            min-height: auto !important;
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            padding: 0 !important;
            page-break-after: always;
            break-after: page;
          }
          .a4-landscape-sheet:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* Slim Single-Row Review Action Bar (Hidden on Print) */}
      <div
        className="a4-review-no-print"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={onBackToEdit}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ← Back to Edit
          </button>

          {visibleSchemas.length > 1 && (
            <div style={{ display: "inline-flex", gap: 6 }}>
              <button
                type="button"
                onClick={() => setSelectedTab("ALL")}
                style={{
                  padding: "6px 12px",
                  borderRadius: 7,
                  border: selectedTab === "ALL" ? "1.5px solid #4338CA" : "1px solid #CBD5E1",
                  background: selectedTab === "ALL" ? "#EEF2FF" : "#FFFFFF",
                  color: selectedTab === "ALL" ? "#3730A3" : "#475569",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                All ({visibleSchemas.length})
              </button>
              {visibleSchemas.map((sc) => (
                <button
                  key={sc.sheetName}
                  type="button"
                  onClick={() => setSelectedTab(sc.sheetName)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 7,
                    border: selectedTab === sc.sheetName ? "1.5px solid #4338CA" : "1px solid #CBD5E1",
                    background: selectedTab === sc.sheetName ? "#EEF2FF" : "#FFFFFF",
                    color: selectedTab === sc.sheetName ? "#3730A3" : "#475569",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {sc.sheetName}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <DownloadMenuButton
            onDownloadExcel={onDownloadExcel}
            onDownloadPdf={handlePrint}
            onDownloadWord={onDownloadWord || handlePrint}
            excelNote={!canDownloadExcel ? "Save first for Excel" : undefined}
          />
          <button
            type="button"
            onClick={handlePrint}
            style={{
              height: 38,
              padding: "0 16px",
              borderRadius: 8,
              border: "none",
              background: "#4338CA",
              color: "#FFFFFF",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* A4 Landscape Paper Container */}
      <div
        className="a4-review-print-root"
        style={{
          background: "#E2E8F0",
          borderRadius: 12,
          padding: "24px 20px",
          overflowX: "auto",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 28,
        }}
      >
        {schemasToRender.map((schema, pageIdx) => {
          const sheet = sheets.find((s) => s.name === schema.sheetName);
          if (!sheet) return null;
          const groups = groupBlocksForA4(schema.blocks);

          return (
            <div
              key={schema.sheetName}
              className="a4-landscape-sheet"
              style={{
                width: "297mm",
                minHeight: "210mm",
                boxSizing: "border-box",
                background: "#FFFFFF",
                padding: "12mm 14mm",
                boxShadow: "0 10px 30px rgba(15,23,42,0.16)",
                border: "1px solid #CBD5E1",
                color: "#0F172A",
                fontFamily: "'Inter', Arial, sans-serif",
              }}
            >
              {/* A4 Page Header */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderBottom: "2px solid #0F172A",
                  paddingBottom: 10,
                  marginBottom: 12,
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.01em", color: "#0F172A" }}>
                    {schema.title || schema.sheetName}
                  </div>
                  <div style={{ fontSize: 11, color: "#475569", marginTop: 2 }}>
                    {meta.buyerName ? `Buyer: ${meta.buyerName}` : ""}
                    {meta.formatName ? ` • ${meta.formatName}` : ""}
                  </div>
                </div>

                <div style={{ textAlign: "right", fontSize: 11, lineHeight: 1.5 }}>
                  <div>
                    <span style={{ color: "#64748B", fontWeight: 600 }}>Invoice No.: </span>
                    <strong style={{ color: "#0F172A" }}>{meta.invoiceNo || "—"}</strong>
                  </div>
                  <div>
                    <span style={{ color: "#64748B", fontWeight: 600 }}>Date: </span>
                    <strong style={{ color: "#0F172A" }}>{meta.invoiceDate || "—"}</strong>
                  </div>
                  <div style={{ fontSize: 10, color: "#64748B" }}>
                    A4 Landscape • Sheet {pageIdx + 1} of {schemasToRender.length} ({schema.sheetName})
                  </div>
                </div>
              </div>

              {/* A4 Page Body */}
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {groups.map((grp, gIdx) =>
                  grp.kind === "table" && grp.item.table ? (
                    <React.Fragment key={grp.item.id}>{renderReviewTable(grp.item.table, sheet)}</React.Fragment>
                  ) : (
                    <div
                      key={`secgrp_${gIdx}`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: 10,
                      }}
                    >
                      {(grp.kind === "sections" ? grp.items : []).map((sec) => renderSectionCard(sec, sheet))}
                    </div>
                  )
                )}
              </div>
              {/* A4 Page Footer: Authorized Signatory at Bottom Right */}
              {(activeSignatory?.fileUrl || schema.logoSrc) && (
                <div
                  style={{
                    marginTop: 18,
                    paddingTop: 12,
                    borderTop: "1px solid #E2E8F0",
                    display: "flex",
                    justifyContent: "flex-end",
                    breakInside: "avoid",
                  }}
                >
                  <div style={{ textAlign: "center", minWidth: 210 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#0F172A", marginBottom: 6 }}>
                      {activeSignatory?.companyLabel || "FOR LAXMI IDEAL INTERIORS"}
                    </div>
                    <img
                      src={activeSignatory?.fileUrl ? getAssetUrl(activeSignatory.fileUrl) : schema.logoSrc}
                      alt="Authorized Signatory"
                      style={{ maxHeight: 68, maxWidth: 200, objectFit: "contain", display: "block", margin: "0 auto" }}
                    />
                    <div
                      style={{
                        marginTop: 6,
                        paddingTop: 4,
                        borderTop: "1px solid #94A3B8",
                        fontSize: 10.5,
                        fontWeight: 600,
                        color: "#334155",
                      }}
                    >
                      {activeSignatory?.designation || "Authorised Signatory"}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
