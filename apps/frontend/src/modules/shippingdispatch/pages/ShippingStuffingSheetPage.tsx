import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { Buyer, masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import DownloadMenuButton from "../components/DownloadMenuButton";

interface StuffingListBlock {
  containerNo: string;
  invoiceNo: string;
  poNo: string;
  aliasName: string;
  stuffingDate: string;
  stuffingBy: string;
  columnHeaders: string[]; // 7 columns (A..G)
  rows: string[][]; // each row has 7 cells (A..G)
}

interface SavedStuffingSummary {
  id: string;
  containerNo?: string | null;
  invoiceNo?: string | null;
  poNo?: string | null;
  aliasName?: string | null;
  stuffingDate?: string | null;
  stuffingBy?: string | null;
  createdBy?: string | null;
  updatedAt?: string;
}

interface ActiveSignatory {
  signatoryName: string;
  designation: string;
  companyLabel: string;
  fileUrl: string;
}

const COL_COUNT = 7;
const MAX_ROWS_LIST1 = 42;
const MAX_ROWS_LIST2 = 40;
const INITIAL_ROWS = 10;

const COMPANY_ADDRESS_LINES = [
  "PA-012-003, PA-012-004, Mahindra World City - SEZ,",
  "Handicraft Zone, Ajmer Road Jaipur (Raj.) 302037",
  "Mobile No.:- 9351700999, 9982513333",
  "Mail us at: - export@laxmiexport.com",
  "www.laxmiidealinteriors.com",
];

function createEmptyRows(count: number): string[][] {
  return Array.from({ length: count }, () => Array(COL_COUNT).fill(""));
}

function createEmptyBlock(initialRows = INITIAL_ROWS): StuffingListBlock {
  return {
    containerNo: "",
    invoiceNo: "",
    poNo: "",
    aliasName: "",
    stuffingDate: "",
    stuffingBy: "",
    columnHeaders: Array(COL_COUNT).fill(""),
    rows: createEmptyRows(initialRows),
  };
}

function normalizeBlock(raw: any, fallbackRows = INITIAL_ROWS): StuffingListBlock {
  const base = createEmptyBlock(fallbackRows);
  if (!raw || typeof raw !== "object") return base;
  const headers = Array.isArray(raw.columnHeaders)
    ? Array.from({ length: COL_COUNT }, (_, i) => String(raw.columnHeaders[i] ?? ""))
    : base.columnHeaders;
  const rows =
    Array.isArray(raw.rows) && raw.rows.length > 0
      ? raw.rows.map((r: any) => Array.from({ length: COL_COUNT }, (_, i) => String(r?.[i] ?? "")))
      : base.rows;
  return {
    containerNo: String(raw.containerNo ?? ""),
    invoiceNo: String(raw.invoiceNo ?? ""),
    poNo: String(raw.poNo ?? ""),
    aliasName: String(raw.aliasName ?? ""),
    stuffingDate: String(raw.stuffingDate ?? ""),
    stuffingBy: String(raw.stuffingBy ?? ""),
    columnHeaders: headers,
    rows,
  };
}

function hasBlockContent(b: StuffingListBlock): boolean {
  if (b.containerNo || b.invoiceNo || b.poNo || b.aliasName || b.stuffingDate || b.stuffingBy) return true;
  if (b.columnHeaders.some((h) => h.trim() !== "")) return true;
  return b.rows.some((r) => r.some((c) => c.trim() !== ""));
}

export default function ShippingStuffingSheetPage() {
  const navigate = useNavigate();

  const [list1, setList1] = useState<StuffingListBlock>(() => createEmptyBlock(INITIAL_ROWS));
  const [list2, setList2] = useState<StuffingListBlock>(() => createEmptyBlock(INITIAL_ROWS));
  const [activeTab, setActiveTab] = useState<"list1" | "list2">("list1");

  const [savedId, setSavedId] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [isReviewMode, setIsReviewMode] = useState<boolean>(false);
  const [showSavedDrawer, setShowSavedDrawer] = useState<boolean>(false);
  const [savedSheets, setSavedSheets] = useState<SavedStuffingSummary[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [activeSignatory, setActiveSignatory] = useState<ActiveSignatory | null>(null);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadSavedList = () => {
    axiosInstance
      .get("/catalogue/stuffing-sheets")
      .then((res) => setSavedSheets(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch(() => setSavedSheets([]));
  };

  useEffect(() => {
    loadSavedList();
    masterDataApi
      .getBuyers()
      .then((list) => setBuyers(Array.isArray(list) ? list : []))
      .catch(() => setBuyers([]));
    axiosInstance
      .get("/catalogue/authorized-signatories/active")
      .then((res) => {
        if (res.data?.data) setActiveSignatory(res.data.data);
      })
      .catch(() => {});
  }, []);

  const aliasOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: string[] = [];
    buyers.forEach((b) => {
      const a = String(b.alias_name || b.name || "").trim();
      if (!a || seen.has(a.toLowerCase())) return;
      seen.add(a.toLowerCase());
      opts.push(a);
    });
    return opts.sort((a, b) => a.localeCompare(b));
  }, [buyers]);

  const currentBlock = activeTab === "list1" ? list1 : list2;
  const setCurrentBlock = activeTab === "list1" ? setList1 : setList2;
  const maxRows = activeTab === "list1" ? MAX_ROWS_LIST1 : MAX_ROWS_LIST2;

  const updateField = (field: keyof Omit<StuffingListBlock, "columnHeaders" | "rows">, value: string) => {
    setCurrentBlock((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  const updateColumnHeader = (colIdx: number, value: string) => {
    setCurrentBlock((prev) => {
      const next = [...prev.columnHeaders];
      next[colIdx] = value;
      return { ...prev, columnHeaders: next };
    });
    setDirty(true);
  };

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setCurrentBlock((prev) => {
      const nextRows = prev.rows.map((r, i) => {
        if (i !== rowIdx) return r;
        const copy = [...r];
        copy[colIdx] = value;
        return copy;
      });
      return { ...prev, rows: nextRows };
    });
    setDirty(true);
  };

  const addRows = (count: number) => {
    setCurrentBlock((prev) => {
      const remaining = Math.max(0, maxRows - prev.rows.length);
      const toAdd = Math.min(count, remaining);
      if (toAdd <= 0) return prev;
      return { ...prev, rows: [...prev.rows, ...createEmptyRows(toAdd)] };
    });
    setDirty(true);
  };

  const removeRow = (rowIdx: number) => {
    setCurrentBlock((prev) => {
      if (prev.rows.length <= 1) {
        return { ...prev, rows: createEmptyRows(1) };
      }
      return { ...prev, rows: prev.rows.filter((_, i) => i !== rowIdx) };
    });
    setDirty(true);
  };

  const copyHeaderFromList1 = () => {
    setList2((prev) => ({
      ...prev,
      containerNo: list1.containerNo,
      invoiceNo: list1.invoiceNo,
      poNo: list1.poNo,
      aliasName: list1.aliasName,
      stuffingDate: list1.stuffingDate,
      stuffingBy: list1.stuffingBy,
      columnHeaders: [...list1.columnHeaders],
    }));
    setDirty(true);
    showToast("Header & column labels copied from Stuffing List 1");
  };

  const handleNewSheet = () => {
    if (dirty && !confirm("Discard unsaved changes and start a new Stuffing Sheet?")) return;
    setList1(createEmptyBlock(INITIAL_ROWS));
    setList2(createEmptyBlock(INITIAL_ROWS));
    setSavedId("");
    setActiveTab("list1");
    setIsReviewMode(false);
    setDirty(false);
  };

  const handleLoadSaved = async (id: string) => {
    try {
      const res = await axiosInstance.get(`/catalogue/stuffing-sheets/${encodeURIComponent(id)}`);
      const d = res.data?.data;
      if (!d) return;
      setList1(normalizeBlock(d.payload?.list1, INITIAL_ROWS));
      setList2(normalizeBlock(d.payload?.list2, INITIAL_ROWS));
      setSavedId(d.id);
      setDirty(false);
      setIsReviewMode(false);
      setShowSavedDrawer(false);
      showToast("Stuffing Sheet loaded");
    } catch {
      alert("Could not load stuffing sheet.");
    }
  };

  const handleDeleteSaved = async (id: string) => {
    if (!confirm("Delete this saved Stuffing Sheet?")) return;
    try {
      await axiosInstance.delete(`/catalogue/stuffing-sheets/${encodeURIComponent(id)}`);
      if (savedId === id) setSavedId("");
      loadSavedList();
      showToast("Stuffing Sheet deleted");
    } catch {
      alert("Could not delete stuffing sheet.");
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        containerNo: list1.containerNo,
        invoiceNo: list1.invoiceNo,
        poNo: list1.poNo,
        aliasName: list1.aliasName,
        stuffingDate: list1.stuffingDate,
        stuffingBy: list1.stuffingBy,
        payload: { list1, list2 },
      };
      if (savedId) {
        await axiosInstance.put(`/catalogue/stuffing-sheets/${encodeURIComponent(savedId)}`, body);
      } else {
        const res = await axiosInstance.post("/catalogue/stuffing-sheets", body);
        const newId = res.data?.data?.id;
        if (newId) setSavedId(newId);
      }
      setDirty(false);
      loadSavedList();
      showToast("Stuffing Sheet saved successfully");
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not save stuffing sheet.");
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadExcel = async () => {
    if (savedId && !dirty) {
      try {
        const res = await axiosInstance.get(`/catalogue/stuffing-sheets/${encodeURIComponent(savedId)}/export`, {
          responseType: "blob",
        });
        const blobUrl = URL.createObjectURL(res.data as Blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `Stuffing_Sheet_${(list1.containerNo || list1.invoiceNo || savedId).replace(/[^a-zA-Z0-9_-]+/g, "_")}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        return;
      } catch {
        // fallback to client-side xlsx export below
      }
    }
    const buildAoa = (title: string, b: StuffingListBlock) => [
      [title],
      ["CONTAINER NO.", b.containerNo, "", "", "", "ALIAS NAME", b.aliasName],
      ["INVOICE NO.", b.invoiceNo, "", "", "", "STUFFING DATE", b.stuffingDate],
      ["PO NO.", b.poNo, "", "", "", "Stuffing By:", b.stuffingBy],
      ...(b.columnHeaders.some((h) => h.trim() !== "") ? [b.columnHeaders] : []),
      ...b.rows.filter((r) => r.some((c) => c.trim() !== "")),
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildAoa("STUFFING LIST", list1)), "STUFFING LIST");
    if (hasBlockContent(list2)) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(buildAoa("STUFFING LIST-2", list2)), "STUFFING LIST-2");
    }
    const base = (list1.containerNo || list1.invoiceNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    XLSX.writeFile(wb, `Stuffing_Sheet_${base}.xlsx`);
  };

  const handleDownloadPdf = () => {
    setIsReviewMode(true);
    setTimeout(() => window.print(), 300);
  };

  const handleDownloadWord = () => {
    const esc = (s: string) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const blockHtml = (title: string, b: StuffingListBlock) => {
      const filled = b.rows.filter((r) => r.some((c) => c.trim() !== ""));
      const rows = (filled.length ? filled : b.rows.slice(0, 10))
        .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}&nbsp;</td>`).join("")}</tr>`)
        .join("");
      const hdr = b.columnHeaders.some((h) => h.trim() !== "")
        ? `<thead><tr>${b.columnHeaders.map((h) => `<th style="background:#f1f5f9;">${esc(h)}</th>`).join("")}</tr></thead>`
        : "";
      return `<div style="page-break-after:always;">
        <div style="text-align:right;font-size:10px;margin-bottom:8px;">${COMPANY_ADDRESS_LINES.map((l) => `<div>${esc(l)}</div>`).join("")}</div>
        <h2 style="text-align:center;margin:6px 0;">${esc(title)}</h2>
        <table>
          <tr><td><b>CONTAINER NO.</b></td><td>${esc(b.containerNo)}</td><td><b>ALIAS NAME</b></td><td>${esc(b.aliasName)}</td></tr>
          <tr><td><b>INVOICE NO.</b></td><td>${esc(b.invoiceNo)}</td><td><b>STUFFING DATE</b></td><td>${esc(b.stuffingDate)}</td></tr>
          <tr><td><b>PO NO.</b></td><td>${esc(b.poNo)}</td><td><b>Stuffing By:</b></td><td>${esc(b.stuffingBy)}</td></tr>
        </table>
        <table style="margin-top:6px;">${hdr}<tbody>${rows}</tbody></table>
        <div style="margin-top:24px;font-weight:bold;">SIGNATURE :</div>
      </div>`;
    };
    const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"/><style>body{font-family:Arial,sans-serif;font-size:11px;}table{width:100%;border-collapse:collapse;}th,td{border:1px solid #000;padding:5px 7px;text-align:left;}</style></head><body>${blockHtml("STUFFING LIST", list1)}${hasBlockContent(list2) ? blockHtml("STUFFING LIST-2", list2) : ""}</body></html>`;
    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = (list1.containerNo || list1.invoiceNo || "Draft").replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.download = `Stuffing_Sheet_${base}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    height: 40,
    padding: "0 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 13.5,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
  };

  /* ----------------------------- A4 Review View ----------------------------- */
  const renderReviewBlock = (title: string, block: StuffingListBlock, pageNum: number, totalPages: number) => {
    const filledRows = block.rows.filter((r) => r.some((c) => c.trim() !== ""));
    const displayRows = filledRows.length > 0 ? filledRows : block.rows.slice(0, 14);
    const hasHeaders = block.columnHeaders.some((h) => h.trim() !== "");

    return (
      <div
        key={title}
        className="stuffing-print-page"
        style={{
          width: "210mm",
          minHeight: "297mm",
          boxSizing: "border-box",
          background: "#FFFFFF",
          padding: "12mm 12mm",
          boxShadow: "0 10px 30px rgba(15,23,42,0.16)",
          border: "1px solid #CBD5E1",
          display: "flex",
          flexDirection: "column",
          color: "#0F172A",
          fontFamily: "'Inter', Arial, sans-serif",
        }}
      >
        {/* Letterhead matching Excel Odd Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingBottom: 10,
            borderBottom: "2px solid #0F172A",
            marginBottom: 12,
            gap: 16,
          }}
        >
          <img
            src={getAssetUrl("/uploads/stuffing_sheet_logo.jpeg")}
            alt="Laxmi Ideal Interiors"
            style={{ height: 54, maxWidth: 180, objectFit: "contain" }}
          />
          <div style={{ textAlign: "right", fontSize: 10, lineHeight: 1.45, color: "#1E293B" }}>
            {COMPANY_ADDRESS_LINES.map((line, i) => (
              <div key={i} style={{ fontWeight: i === 0 ? 700 : 500 }}>
                {line}
              </div>
            ))}
          </div>
        </div>

        {/* Title Banner */}
        <div
          style={{
            textAlign: "center",
            fontSize: 15,
            fontWeight: 800,
            letterSpacing: "0.06em",
            padding: "7px 10px",
            background: "#F1F5F9",
            border: "1px solid #0F172A",
            borderBottom: "none",
          }}
        >
          {title}
        </div>

        {/* 6 Header Fields Table (Exact A6:G8 Layout) */}
        <table
          data-no-enhance="true"
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginBottom: 0 }}
        >
          <tbody>
            <tr>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, width: "18%", background: "#F8FAFC" }}>
                CONTAINER NO.
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", width: "36%" }}>
                {block.containerNo || ""}
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, width: "20%", background: "#F8FAFC" }}>
                ALIAS NAME
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", width: "26%" }}>
                {block.aliasName || ""}
              </td>
            </tr>
            <tr>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, background: "#F8FAFC" }}>
                INVOICE NO.
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px" }}>{block.invoiceNo || ""}</td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, background: "#F8FAFC" }}>
                STUFFING DATE
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px" }}>{block.stuffingDate || ""}</td>
            </tr>
            <tr>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, background: "#F8FAFC" }}>
                PO NO.
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px" }}>{block.poNo || ""}</td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px", fontWeight: 700, background: "#F8FAFC" }}>
                Stuffing By:
              </td>
              <td style={{ border: "1px solid #0F172A", padding: "6px 8px" }}>{block.stuffingBy || ""}</td>
            </tr>
          </tbody>
        </table>

        {/* 7-Column Stuffing Grid */}
        <table
          data-no-enhance="true"
          style={{ width: "100%", borderCollapse: "collapse", fontSize: 11, marginTop: -1, flex: "0 0 auto" }}
        >
          {hasHeaders && (
            <thead>
              <tr style={{ background: "#F1F5F9" }}>
                {block.columnHeaders.map((h, i) => (
                  <th
                    key={i}
                    style={{
                      border: "1px solid #0F172A",
                      padding: "6px 6px",
                      fontWeight: 700,
                      textAlign: "left",
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {displayRows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((val, cIdx) => (
                  <td
                    key={cIdx}
                    style={{
                      border: "1px solid #64748B",
                      padding: "5px 6px",
                      height: 22,
                    }}
                  >
                    {val}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {/* Footer matching Excel Odd Footer */}
        <div
          style={{
            marginTop: "auto",
            paddingTop: 18,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <div style={{ fontSize: 11.5, fontWeight: 700 }}>
            SIGNATURE :
            {activeSignatory?.fileUrl && (
              <div style={{ marginTop: 6 }}>
                <img
                  src={getAssetUrl(activeSignatory.fileUrl)}
                  alt="Authorized Signatory"
                  style={{ maxHeight: 58, maxWidth: 180, objectFit: "contain", display: "block" }}
                />
                <div style={{ fontSize: 10, fontWeight: 600, color: "#475569", marginTop: 2 }}>
                  {activeSignatory.designation}
                </div>
              </div>
            )}
          </div>
          <div style={{ fontSize: 10.5, color: "#475569" }}>
            Page {pageNum} of {totalPages}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 64px",
        maxWidth: 1320,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1000,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.18)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Breadcrumb & Header (Hidden in Review Mode so Review opens directly at top) */}
      {!isReviewMode && (
        <>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 8 }}>
            Shipping &amp; Dispatch <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <Link to="/admin/shipping-dispatch/documentation" style={{ color: "#64748B", textDecoration: "none" }}>
              Documentation
            </Link>
            <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 500 }}>Stuffing Sheet</span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              marginBottom: 20,
            }}
          >
            <div>
              <h1 style={{ fontSize: 25, fontWeight: 800, margin: "0 0 4px", letterSpacing: "-0.02em" }}>
                Container Stuffing Sheet
              </h1>
              <div style={{ fontSize: 13.5, color: "#64748B" }}>
                {savedId ? `Editing saved sheet${list1.containerNo ? ` • Container ${list1.containerNo}` : ""}` : "Create a new container stuffing list"}
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setShowSavedDrawer((v) => !v)}
                style={{
                  height: 38,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  background: showSavedDrawer ? "#F1F5F9" : "#FFFFFF",
                  color: "#334155",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Saved Sheets ({savedSheets.length})
              </button>
              <button
                type="button"
                onClick={handleNewSheet}
                style={{
                  height: 38,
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
                + New
              </button>
              <button
                type="button"
                onClick={() => navigate("/admin/shipping-dispatch/documentation")}
                style={{
                  height: 38,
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
                Back
              </button>
              <DownloadMenuButton
                onDownloadExcel={handleDownloadExcel}
                onDownloadPdf={handleDownloadPdf}
                onDownloadWord={handleDownloadWord}
              />
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  height: 38,
                  padding: "0 20px",
                  borderRadius: 8,
                  border: "none",
                  background: "#0F766E",
                  color: "#FFFFFF",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: saving ? "wait" : "pointer",
                }}
              >
                {saving ? "Saving..." : dirty || !savedId ? "Save" : "Saved ✓"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsReviewMode(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                style={{
                  height: 38,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: "1px solid #99F6E4",
                  background: "#F0FDFA",
                  color: "#0F766E",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Review
              </button>
            </div>
          </div>
        </>
      )}

      {/* Collapsible Saved Sheets Panel */}
      {showSavedDrawer && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            marginBottom: 20,
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(15,23,42,0.06)",
          }}
        >
          <div
            style={{
              padding: "12px 18px",
              background: "#F8FAFC",
              borderBottom: "1px solid #E2E8F0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <strong style={{ fontSize: 14 }}>Saved Stuffing Sheets ({savedSheets.length})</strong>
            <button
              type="button"
              onClick={() => setShowSavedDrawer(false)}
              style={{ border: "none", background: "transparent", color: "#64748B", fontSize: 16, cursor: "pointer" }}
            >
              ×
            </button>
          </div>
          {savedSheets.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "#64748B", fontSize: 13.5 }}>
              No saved stuffing sheets yet.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC" }}>
                    {["Container No.", "Invoice No.", "PO No.", "Alias Name", "Stuffing Date", "Stuffing By", "Actions"].map(
                      (h) => (
                        <th
                          key={h}
                          style={{
                            padding: "10px 14px",
                            textAlign: h === "Actions" ? "right" : "left",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#475569",
                            borderBottom: "1px solid #E2E8F0",
                          }}
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {savedSheets.map((s) => (
                    <tr key={s.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 600 }}>{s.containerNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{s.invoiceNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{s.poNo || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{s.aliasName || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{s.stuffingDate || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{s.stuffingBy || "—"}</td>
                      <td style={{ padding: "10px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => handleLoadSaved(s.id)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #99F6E4",
                            background: "#F0FDFA",
                            color: "#0F766E",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                            marginRight: 6,
                          }}
                        >
                          Open / Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSaved(s.id)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {isReviewMode ? (
        <div>
          <style>{`
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            @media print {
              body * { visibility: hidden !important; }
              .stuffing-print-root, .stuffing-print-root * { visibility: visible !important; }
              .stuffing-print-root {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                background: #FFFFFF !important;
                padding: 0 !important;
              }
              .stuffing-no-print { display: none !important; }
              .stuffing-print-page {
                width: 100% !important;
                min-height: auto !important;
                box-shadow: none !important;
                border: none !important;
                padding: 0 !important;
                page-break-after: always;
                break-after: page;
              }
              .stuffing-print-page:last-child {
                page-break-after: auto;
                break-after: auto;
              }
            }
          `}</style>

          <div
            className="stuffing-no-print"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 12,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => setIsReviewMode(false)}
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
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <DownloadMenuButton
                onDownloadExcel={handleDownloadExcel}
                onDownloadPdf={() => window.print()}
                onDownloadWord={handleDownloadWord}
              />
              <button
                type="button"
                onClick={() => window.print()}
                style={{
                  height: 38,
                  padding: "0 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "#0F766E",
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

          <div
            className="stuffing-print-root"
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
            {(() => {
              const showList2 = hasBlockContent(list2);
              const totalPages = showList2 ? 2 : 1;
              return (
                <>
                  {renderReviewBlock("STUFFING LIST", list1, 1, totalPages)}
                  {showList2 && renderReviewBlock("STUFFING LIST-2", list2, 2, totalPages)}
                </>
              );
            })()}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Authentic Company Letterhead Banner */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              padding: "18px 24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20,
              flexWrap: "wrap",
              boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
            }}
          >
            <img
              src={getAssetUrl("/uploads/stuffing_sheet_logo.jpeg")}
              alt="Laxmi Ideal Interiors"
              style={{ height: 58, maxWidth: 210, objectFit: "contain" }}
            />
            <div style={{ textAlign: "right", fontSize: 12.5, lineHeight: 1.55, color: "#334155" }}>
              {COMPANY_ADDRESS_LINES.map((line, idx) => (
                <div key={idx} style={{ fontWeight: idx === 0 ? 700 : 500 }}>
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* Sheet Tabs: STUFFING LIST | STUFFING LIST-2 */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => setActiveTab("list1")}
                style={{
                  padding: "9px 18px",
                  borderRadius: 8,
                  border: activeTab === "list1" ? "1.5px solid #0F766E" : "1px solid #E2E8F0",
                  background: activeTab === "list1" ? "#F0FDFA" : "#FFFFFF",
                  color: activeTab === "list1" ? "#0F766E" : "#334155",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                STUFFING LIST
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("list2")}
                style={{
                  padding: "9px 18px",
                  borderRadius: 8,
                  border: activeTab === "list2" ? "1.5px solid #0F766E" : "1px solid #E2E8F0",
                  background: activeTab === "list2" ? "#F0FDFA" : "#FFFFFF",
                  color: activeTab === "list2" ? "#0F766E" : "#334155",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                STUFFING LIST-2
              </button>
            </div>

            {activeTab === "list2" && (
              <button
                type="button"
                onClick={copyHeaderFromList1}
                style={{
                  height: 34,
                  padding: "0 14px",
                  borderRadius: 8,
                  border: "1px solid #99F6E4",
                  background: "#F0FDFA",
                  color: "#0F766E",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Copy Header from Stuffing List 1
              </button>
            )}
          </div>

          {/* Header Details Card (Exact 6 fields from Stuffing Sheet Excel) */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
            }}
          >
            <div
              style={{
                padding: "12px 20px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>
                {activeTab === "list1" ? "STUFFING LIST — Container & Dispatch Details" : "STUFFING LIST-2 — Container & Dispatch Details"}
              </h3>
              <span style={{ fontSize: 12, color: "#64748B", fontWeight: 500 }}>6 fields</span>
            </div>

            <div
              style={{
                padding: "18px 20px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                gap: "16px 22px",
              }}
            >
              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  CONTAINER NO.
                </label>
                <input
                  type="text"
                  value={currentBlock.containerNo}
                  onChange={(e) => updateField("containerNo", e.target.value)}
                  placeholder="Enter container number"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  ALIAS NAME
                </label>
                <input
                  type="text"
                  list="stuffing-alias-list"
                  value={currentBlock.aliasName}
                  onChange={(e) => updateField("aliasName", e.target.value)}
                  placeholder="Select or enter buyer alias name"
                  style={inputStyle}
                />
                <datalist id="stuffing-alias-list">
                  {aliasOptions.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  INVOICE NO.
                </label>
                <input
                  type="text"
                  value={currentBlock.invoiceNo}
                  onChange={(e) => updateField("invoiceNo", e.target.value)}
                  placeholder="Enter invoice number"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  STUFFING DATE
                </label>
                <input
                  type="date"
                  value={currentBlock.stuffingDate}
                  onChange={(e) => updateField("stuffingDate", e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  PO NO.
                </label>
                <input
                  type="text"
                  value={currentBlock.poNo}
                  onChange={(e) => updateField("poNo", e.target.value)}
                  placeholder="Enter PO number"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Stuffing By:
                </label>
                <input
                  type="text"
                  value={currentBlock.stuffingBy}
                  onChange={(e) => updateField("stuffingBy", e.target.value)}
                  placeholder="Enter supervisor / staff name"
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* 7-Column Stuffing Details Table (Exact Columns A..G from Excel) */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              overflow: "hidden",
              boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
            }}
          >
            <div
              style={{
                padding: "12px 20px",
                background: "#F8FAFC",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: "#0F172A" }}>
                  Stuffing Entries ({currentBlock.rows.length} rows × 7 columns)
                </h3>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                  Enter column headings in the top row if needed and fill carton / item stuffing details below.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => addRows(1)}
                  disabled={currentBlock.rows.length >= maxRows}
                  style={{
                    height: 34,
                    padding: "0 13px",
                    borderRadius: 8,
                    border: "1px solid #99F6E4",
                    background: "#F0FDFA",
                    color: "#0F766E",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: currentBlock.rows.length >= maxRows ? "not-allowed" : "pointer",
                  }}
                >
                  + Add Row
                </button>
                <button
                  type="button"
                  onClick={() => addRows(5)}
                  disabled={currentBlock.rows.length >= maxRows}
                  style={{
                    height: 34,
                    padding: "0 13px",
                    borderRadius: 8,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#334155",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: currentBlock.rows.length >= maxRows ? "not-allowed" : "pointer",
                  }}
                >
                  + Add 5 Rows
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }}>
                <thead>
                  <tr style={{ background: "#F1F5F9" }}>
                    <th
                      style={{
                        width: 44,
                        padding: "8px 6px",
                        textAlign: "center",
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      #
                    </th>
                    {currentBlock.columnHeaders.map((hdr, cIdx) => (
                      <th
                        key={cIdx}
                        style={{
                          padding: "6px 6px",
                          borderBottom: "1px solid #CBD5E1",
                          borderRight: "1px solid #E2E8F0",
                          minWidth: cIdx === 0 || cIdx >= 5 ? 140 : 108,
                        }}
                      >
                        <input
                          type="text"
                          value={hdr}
                          onChange={(e) => updateColumnHeader(cIdx, e.target.value)}
                          placeholder={`Column ${cIdx + 1}`}
                          style={{
                            width: "100%",
                            boxSizing: "border-box",
                            height: 30,
                            padding: "0 8px",
                            border: "1px solid transparent",
                            borderRadius: 6,
                            background: "transparent",
                            fontSize: 12,
                            fontWeight: 700,
                            color: "#1E293B",
                            outline: "none",
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.background = "#FFFFFF";
                            e.currentTarget.style.borderColor = "#0F766E";
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.borderColor = "transparent";
                          }}
                        />
                      </th>
                    ))}
                    <th style={{ width: 42, borderBottom: "1px solid #CBD5E1" }} />
                  </tr>
                </thead>
                <tbody>
                  {currentBlock.rows.map((row, rIdx) => (
                    <tr key={rIdx} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td
                        style={{
                          padding: "5px 6px",
                          textAlign: "center",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#64748B",
                          background: "#FAFAFA",
                          borderRight: "1px solid #E2E8F0",
                        }}
                      >
                        {rIdx + 1}
                      </td>
                      {row.map((cellVal, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            padding: "4px 5px",
                            borderRight: "1px solid #E2E8F0",
                          }}
                        >
                          <input
                            type="text"
                            value={cellVal}
                            onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                            style={{
                              width: "100%",
                              boxSizing: "border-box",
                              height: 32,
                              padding: "0 8px",
                              border: "1px solid transparent",
                              borderRadius: 6,
                              fontSize: 13,
                              color: "#0F172A",
                              background: "transparent",
                              outline: "none",
                            }}
                            onFocus={(e) => {
                              e.currentTarget.style.borderColor = "#0F766E";
                              e.currentTarget.style.background = "#F8FAFC";
                            }}
                            onBlur={(e) => {
                              e.currentTarget.style.borderColor = "transparent";
                              e.currentTarget.style.background = "transparent";
                            }}
                          />
                        </td>
                      ))}
                      <td style={{ padding: "4px 5px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => removeRow(rIdx)}
                          title="Remove row"
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 6,
                            border: "1px solid #E2E8F0",
                            background: "#FFFFFF",
                            color: "#94A3B8",
                            fontSize: 14,
                            cursor: "pointer",
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Signature Footer Block */}
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: 12,
              padding: "16px 22px",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            <div style={{ textAlign: "center", minWidth: 200 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                {activeSignatory?.companyLabel || "SIGNATURE :"}
              </div>
              {activeSignatory?.fileUrl ? (
                <img
                  src={getAssetUrl(activeSignatory.fileUrl)}
                  alt="Authorized Signatory"
                  style={{ maxHeight: 68, maxWidth: 200, objectFit: "contain", display: "block", margin: "0 auto" }}
                />
              ) : (
                <div style={{ height: 42, borderBottom: "1px dashed #CBD5E1", marginBottom: 4 }} />
              )}
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#475569", marginTop: 4 }}>
                {activeSignatory?.designation || "Authorised Signatory"}
              </div>
            </div>
          </div>

          {/* Bottom Save & Review Bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 10,
              paddingTop: 12,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              style={{
                height: 40,
                padding: "0 24px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? "wait" : "pointer",
              }}
            >
              {saving ? "Saving..." : dirty || !savedId ? "Save" : "Saved ✓"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsReviewMode(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              style={{
                height: 40,
                padding: "0 24px",
                borderRadius: 8,
                border: "1px solid #99F6E4",
                background: "#F0FDFA",
                color: "#0F766E",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Review
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
