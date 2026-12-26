import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface ParsedUploadRow {
  departmentName: string;
  salaryAmount: number;
  otHours: number;
  otAmount: number;
}

function getSundayToSaturday(dateStr: string) {
  const parts = dateStr.split("-").map(Number);
  const d =
    parts.length === 3 && !isNaN(parts[0])
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const day = d.getDay();
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;

  return { start: fmt(start), end: fmt(end) };
}

function formatWeekLabel(start: string, end: string): string {
  if (!start || !end) return "";
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return `${start} - ${end}`;
  return `${s.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })} - ${e.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}`;
}

function parseNumeric(val: any): number {
  if (typeof val === "number") return isNaN(val) ? 0 : val;
  const cleaned = String(val ?? "")
    .replace(/[₹$,\s]/g, "")
    .replace(/hrs?$/i, "")
    .trim();
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function parseSpreadsheetRows(buf: ArrayBuffer): ParsedUploadRow[] {
  const wb = XLSX.read(buf, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const ws = wb.Sheets[sheetName];
  const rawRows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  if (!rawRows || rawRows.length === 0) return [];

  let headerRowIdx = -1;
  let deptCol = -1;
  let salCol = -1;
  let otHrsCol = -1;
  let otAmtCol = -1;

  for (let r = 0; r < Math.min(rawRows.length, 15); r++) {
    const row = rawRows[r].map((c) => String(c ?? "").trim().toLowerCase());
    const dIdx = row.findIndex(
      (h) => h.includes("department") || h === "dept" || h === "dept name"
    );
    const sIdx = row.findIndex(
      (h) =>
        (h.includes("salary") || h.includes("gross amt") || h === "gross" || h.includes("wages")) &&
        !h.includes("ot")
    );
    const ohIdx = row.findIndex(
      (h) => h.includes("ot hour") || h.includes("ot hr") || h === "ot_hours" || h === "ot"
    );
    const oaIdx = row.findIndex(
      (h) => h.includes("ot amount") || h.includes("ot amt") || h === "ot_amount"
    );

    if (dIdx !== -1 && (sIdx !== -1 || ohIdx !== -1 || oaIdx !== -1)) {
      headerRowIdx = r;
      deptCol = dIdx;
      salCol = sIdx;
      otHrsCol = ohIdx;
      otAmtCol = oaIdx;
      break;
    }
  }

  if (headerRowIdx === -1) {
    headerRowIdx = 0;
    deptCol = 0;
    salCol = 1;
    otHrsCol = 2;
    otAmtCol = 3;
  }

  const out: ParsedUploadRow[] = [];
  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.every((c) => String(c ?? "").trim() === "")) continue;
    const dept = String(row[deptCol] ?? "").trim();
    if (!dept || /^total$|^grand total$/i.test(dept)) continue;
    out.push({
      departmentName: dept,
      salaryAmount: salCol >= 0 ? parseNumeric(row[salCol]) : 0,
      otHours: otHrsCol >= 0 ? parseNumeric(row[otHrsCol]) : 0,
      otAmount: otAmtCol >= 0 ? parseNumeric(row[otAmtCol]) : 0,
    });
  }
  return out;
}

export default function WeeklyPayrollPage() {
  const navigate = useNavigate();
  const today = new Date().toISOString().split("T")[0];
  const initialWeek = getSundayToSaturday(today);

  const [fromDate, setFromDate] = useState(initialWeek.start);
  const [toDate, setToDate] = useState(initialWeek.end);
  const dateRangeDisplay = useMemo(() => formatWeekLabel(fromDate, toDate), [fromDate, toDate]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [lastSavedInfo, setLastSavedInfo] = useState<{ count: number; week: string; file: string } | null>(null);

  const handleUploadDocument = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!fromDate || !toDate) {
      alert("Please select From Date and To Date first.");
      e.target.value = "";
      return;
    }
    if (toDate < fromDate) {
      alert("To Date cannot be earlier than From Date.");
      e.target.value = "";
      return;
    }

    setUploading(true);
    setUploadedFileName(file.name);
    setLastSavedInfo(null);
    try {
      const lowerName = file.name.toLowerCase();
      let extracted: ParsedUploadRow[] = [];

      if (lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || lowerName.endsWith(".csv")) {
        const buf = await file.arrayBuffer();
        extracted = parseSpreadsheetRows(buf);
      } else {
        const fd = new FormData();
        fd.append("file", file);
        const res = await axiosInstance.post("/upload", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        const parsed = res.data?.data?.parsedData;
        if (Array.isArray(parsed) && parsed.length > 0) {
          extracted = parsed
            .map((r: any) => ({
              departmentName: String(r.departmentName || "").trim(),
              salaryAmount: parseNumeric(r.grossAmt ?? r.gross ?? r.salary ?? 0),
              otHours: parseNumeric(r.otHrs ?? r.otHours ?? 0),
              otAmount: parseNumeric(r.otAmt ?? r.otAmount ?? 0),
            }))
            .filter((r) => r.departmentName);
        }
      }

      if (extracted.length === 0) {
        alert("No valid rows (Department Name, Salary, OT Hours, OT Amount) found in this document.");
      } else {
        await axiosInstance.post("/hr/weekly-salaries/bulk", {
          weekStartDate: fromDate,
          weekEndDate: toDate,
          rows: extracted,
        });
        setLastSavedInfo({
          count: extracted.length,
          week: dateRangeDisplay,
          file: file.name,
        });
      }
    } catch (err: any) {
      console.error(err);
      alert(err?.response?.data?.error?.message || "Failed to read or save uploaded document.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 56px",
        maxWidth: 1100,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 24,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>
            HR <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            Salaries <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 600 }}>Weekly Payroll</span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0F172A", margin: 0 }}>
            Weekly Payroll
          </h1>
        </div>
      </div>

      {/* Main Card: Week Selection + Upload Document */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "24px 26px",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        {/* Select Week (From Date - To Date) */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 16,
            flexWrap: "wrap",
            paddingBottom: 22,
            borderBottom: "1px solid #F1F5F9",
          }}
        >
          <div>
            <label style={labelStyle}>From Date *</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                const nextFrom = e.target.value;
                setFromDate(nextFrom);
                if (toDate && nextFrom > toDate) setToDate(nextFrom);
              }}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>To Date *</label>
            <input
              type="date"
              min={fromDate || undefined}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div
            style={{
              height: 40,
              display: "inline-flex",
              alignItems: "center",
              padding: "0 14px",
              borderRadius: 8,
              background: "#F0FDFA",
              border: "1px solid #99F6E4",
              color: "#0F766E",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            Selected Week: {dateRangeDisplay}
          </div>
        </div>

        {/* Upload Document Box */}
        <div style={{ marginTop: 22 }}>
          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            accept=".xlsx,.xls,.csv,.pdf"
            onChange={handleUploadDocument}
          />
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            style={{
              border: "2px dashed #99F6E4",
              background: "#F0FDFA",
              borderRadius: 12,
              padding: "36px 20px",
              textAlign: "center",
              cursor: uploading ? "wait" : "pointer",
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, color: "#0F766E" }}>
              {uploading ? `Reading & Saving "${uploadedFileName}"...` : "📤 Upload Document"}
            </div>
          </div>
        </div>

        {/* Clean Success Confirmation with Direct Link to Salary Records Page */}
        {lastSavedInfo && (
          <div
            style={{
              marginTop: 20,
              padding: "14px 18px",
              borderRadius: 10,
              background: "#ECFDF5",
              border: "1px solid #A7F3D0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "#065F46" }}>
              ✓ Saved <strong>{lastSavedInfo.count}</strong> department rows from{" "}
              <strong>{lastSavedInfo.file}</strong> for <strong>{lastSavedInfo.week}</strong>.
            </div>
            <button
              type="button"
              onClick={() => navigate("/admin/hr/salary-records")}
              style={{
                padding: "7px 14px",
                borderRadius: 7,
                border: "none",
                background: "#047857",
                color: "#FFFFFF",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Open Salary Records →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 6,
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const inputStyle: React.CSSProperties = {
  height: 40,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 14,
  color: "#0F172A",
  boxSizing: "border-box",
  outline: "none",
};
