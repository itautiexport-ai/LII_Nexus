import { loadPagedRecords } from "../../../shared/utils/loadPagedRecords";
import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { dprApi, DprEntryRecord } from "../../dpr/api/dprApi";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface WeeklySalaryEntry {
  id: string;
  weekStartDate: string;
  weekEndDate: string;
  departmentName: string;
  salaryAmount: number;
  otHours: number;
  otAmount: number;
}

interface MergedDepartmentRow {
  department: string;
  mergedSubDepts: string[];
  achievementCbm: number;
  operators: number;
  helpers: number;
  contractors: number;
  totalManpower: number;
  salaryAmount: number;
  otHours: number;
  otAmount: number;
  totalPayout: number;
}

function getCurrentWeekRange() {
  const now = new Date();
  const day = now.getDay();
  const start = new Date(now);
  start.setDate(now.getDate() - day);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
  return { from: fmt(start), to: fmt(end) };
}

/**
 * Merges sub-departments into canonical EM Report departments:
 * - PRIMARY MS, SECONDARY MS, MACHINE SHOP -> MACHINE SHOP
 * - ASSEMBLY01, ASSEMBLY02, ASSEMBLY 1/2/3 -> ASSEMBLY
 * - SANDING 1/2 -> SANDING
 * - FINISHING 1/2 -> FINISHING
 * - PACKING / PACKAGING -> PACKING
 * - WOOD STORE -> WOOD STORE
 */
function normalizeEmDepartmentGroup(rawName?: string | null): string {
  const upper = String(rawName || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  if (!upper) return "OTHER";

  if (
    upper.includes("MACHINE SHOP") ||
    upper.includes("PRIMARY MS") ||
    upper.includes("SECONDARY MS") ||
    /^MS[\s\-0-9]*$/.test(upper) ||
    upper.endsWith(" MS")
  ) {
    return "MACHINE SHOP";
  }
  if (upper.includes("ASSEMBLY") || upper.includes("ASSEMBLING")) {
    return "ASSEMBLY";
  }
  if (upper.includes("SANDING")) {
    return "SANDING";
  }
  if (upper.includes("FINISHING") || upper.includes("POLISH")) {
    return "FINISHING";
  }
  if (upper.includes("PACKING") || upper.includes("PACKAGING")) {
    return "PACKING";
  }
  if (upper.includes("WOOD STORE") || upper.includes("WOODSTORE")) {
    return "WOOD STORE";
  }
  if (upper.includes("CARVING") || upper.includes("CNC")) {
    return upper.includes("CNC") ? "CNC" : "CARVING";
  }

  // Strip trailing unit numbers like " 01", "02", " - 1"
  return upper.replace(/[\s\-_]*0?\d+$/, "").trim() || upper;
}

function extractEntryCbm(entry: DprEntryRecord): number {
  const items = Array.isArray(entry.items) ? entry.items : [];
  const cbmItems = items.filter(
    (it) => String(it.uom || entry.uom || "").trim().toUpperCase() === "CBM"
  );
  if (cbmItems.length > 0) {
    return cbmItems.reduce((sum, it) => {
      const val =
        it.qtyAsPerUom !== null && it.qtyAsPerUom !== undefined
          ? Number(it.qtyAsPerUom)
          : Number(it.okQty);
      return sum + (isNaN(val) ? 0 : val);
    }, 0);
  }
  if (String(entry.uom || "").trim().toUpperCase() === "CBM") {
    return Number(entry.totalAchievement) || 0;
  }
  return 0;
}

export default function EmProductionReportPage() {
  const initWeek = useMemo(() => getCurrentWeekRange(), []);
  const [dateFrom, setDateFrom] = useState(initWeek.from);
  const [dateTo, setDateTo] = useState(initWeek.to);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error,setError] = useState("");

  const [dprEntries, setDprEntries] = useState<DprEntryRecord[]>([]);
  const [salaryEntries, setSalaryEntries] = useState<WeeklySalaryEntry[]>([]);

  const loadReport = async () => {
    setLoading(true);setError("");
    try {
      const [dprRes, salRes] = await Promise.all([
        loadPagedRecords(page=>dprApi.list({page,pageSize:1000})),
        loadPagedRecords<any>(async page=>{
          const response=await axiosInstance.get("/hr/weekly-salaries",{params:{page,pageSize:500}});
          const items=Array.isArray(response.data?.data)?response.data.data:[];
          return {items,totalItems:Number(response.data?.meta?.totalItems ?? items.length)};
        }),
      ]);
      setDprEntries(dprRes);
      setSalaryEntries(
        salRes.map((r: any) => ({
          id: String(r.id),
          weekStartDate: String(r.weekStartDate || ""),
          weekEndDate: String(r.weekEndDate || ""),
          departmentName: String(r.departmentName || ""),
          salaryAmount: Number(r.salaryAmount || 0),
          otHours: Number(r.otHours || 0),
          otAmount: Number(r.otAmount || 0),
        }))
      );
    } catch (err) {
      setError("Report data could not be fully loaded. Retry before using these totals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  const mergedRows: MergedDepartmentRow[] = useMemo(() => {
    const map = new Map<
      string,
      {
        department: string;
        subDeptSet: Set<string>;
        achievementCbm: number;
        operators: number;
        helpers: number;
        contractors: number;
        salaryAmount: number;
        otHours: number;
        otAmount: number;
      }
    >();

    const getOrCreate = (groupName: string) => {
      let existing = map.get(groupName);
      if (!existing) {
        existing = {
          department: groupName,
          subDeptSet: new Set<string>(),
          achievementCbm: 0,
          operators: 0,
          helpers: 0,
          contractors: 0,
          salaryAmount: 0,
          otHours: 0,
          otAmount: 0,
        };
        map.set(groupName, existing);
      }
      return existing;
    };

    // 1. Aggregate DPR entries inside [dateFrom, dateTo]
    for (const entry of dprEntries) {
      const eDate = String(entry.entryDate || "").slice(0, 10);
      if (dateFrom && eDate < dateFrom) continue;
      if (dateTo && eDate > dateTo) continue;

      const rawDept = String(entry.departmentName || "").trim();
      const group = normalizeEmDepartmentGroup(rawDept);
      const bucket = getOrCreate(group);
      if (rawDept) bucket.subDeptSet.add(rawDept.toUpperCase());

      bucket.achievementCbm += extractEntryCbm(entry);
      bucket.operators += Number(entry.totalOperator) || 0;
      bucket.helpers += Number(entry.totalHelper) || 0;
      bucket.contractors += Number(entry.totalContractor) || 0;
    }

    // 2. Aggregate HR Weekly Salaries overlapping [dateFrom, dateTo]
    for (const sal of salaryEntries) {
      const ws = String(sal.weekStartDate || "").slice(0, 10);
      const we = String(sal.weekEndDate || "").slice(0, 10);
      if (dateFrom && we && we < dateFrom) continue;
      if (dateTo && ws && ws > dateTo) continue;

      const rawDept = String(sal.departmentName || "").trim();
      const group = normalizeEmDepartmentGroup(rawDept);
      const bucket = getOrCreate(group);
      if (rawDept) bucket.subDeptSet.add(rawDept.toUpperCase());

      bucket.salaryAmount += Number(sal.salaryAmount) || 0;
      bucket.otHours += Number(sal.otHours) || 0;
      bucket.otAmount += Number(sal.otAmount) || 0;
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .map((b) => ({
        department: b.department,
        mergedSubDepts: Array.from(b.subDeptSet).sort(),
        achievementCbm: Number(b.achievementCbm.toFixed(3)),
        operators: b.operators,
        helpers: b.helpers,
        contractors: b.contractors,
        totalManpower: b.operators + b.helpers + b.contractors,
        salaryAmount: b.salaryAmount,
        otHours: b.otHours,
        otAmount: b.otAmount,
        totalPayout: b.salaryAmount + b.otAmount,
      }))
      .filter((row) => {
        if (!q) return true;
        return (
          row.department.toLowerCase().includes(q) ||
          row.mergedSubDepts.some((sd) => sd.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.department.localeCompare(b.department));
  }, [dprEntries, salaryEntries, dateFrom, dateTo, search]);

  const totals = useMemo(() => {
    return mergedRows.reduce(
      (acc, r) => ({
        cbm: acc.cbm + r.achievementCbm,
        operators: acc.operators + r.operators,
        helpers: acc.helpers + r.helpers,
        contractors: acc.contractors + r.contractors,
        manpower: acc.manpower + r.totalManpower,
        salary: acc.salary + r.salaryAmount,
        otHours: acc.otHours + r.otHours,
        otAmount: acc.otAmount + r.otAmount,
        payout: acc.payout + r.totalPayout,
      }),
      {
        cbm: 0,
        operators: 0,
        helpers: 0,
        contractors: 0,
        manpower: 0,
        salary: 0,
        otHours: 0,
        otAmount: 0,
        payout: 0,
      }
    );
  }, [mergedRows]);

  const fmtInr = (n: number) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleExportExcel = () => {
    const exportRows = mergedRows.map((r) => ({
      Department: r.department,
      "Merged Units": r.mergedSubDepts.join(", "),
      "Achievement (CBM)": Number(r.achievementCbm.toFixed(3)),
      Operators: r.operators,
      Helpers: r.helpers,
      Contractors: r.contractors,
      "Total Manpower": r.totalManpower,
      "Weekly Salary (INR)": Number(r.salaryAmount.toFixed(2)),
      "OT Hours": Number(r.otHours.toFixed(2)),
      "OT Amount (INR)": Number(r.otAmount.toFixed(2)),
      "Total Payout (INR)": Number(r.totalPayout.toFixed(2)),
    }));
    exportRows.push({
      Department: "GRAND TOTAL",
      "Merged Units": "",
      "Achievement (CBM)": Number(totals.cbm.toFixed(3)),
      Operators: totals.operators,
      Helpers: totals.helpers,
      Contractors: totals.contractors,
      "Total Manpower": totals.manpower,
      "Weekly Salary (INR)": Number(totals.salary.toFixed(2)),
      "OT Hours": Number(totals.otHours.toFixed(2)),
      "OT Amount (INR)": Number(totals.otAmount.toFixed(2)),
      "Total Payout (INR)": Number(totals.payout.toFixed(2)),
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "EM_Report");
    XLSX.writeFile(wb, `EM_Report_${dateFrom}_to_${dateTo}.xlsx`);
  };

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .em-print-area, .em-print-area * { visibility: visible; }
          .em-print-area { position: absolute; left: 0; top: 0; width: 100%; padding: 0 !important; }
          .no-print { display: none !important; }
        }
      `}</style>
      {error && <p role="alert">{error}</p>}
      <div
        className="em-print-area"
        data-no-enhance="true"
        style={{
          padding: "24px 30px 56px",
          maxWidth: 1420,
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
            marginBottom: 22,
          }}
        >
          <div>
            <div style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>
              Reports <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
              Production <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
              <span style={{ color: "#0F172A", fontWeight: 600 }}>EM Report</span>
            </div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0F172A", margin: 0 }}>
              EM Report
            </h1>
          </div>

          <div className="no-print" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              style={inputStyle}
            />
            <span style={{ fontSize: 13, color: "#64748B", fontWeight: 600 }}>to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              style={inputStyle}
            />
            <button
              type="button"
              onClick={loadReport}
              disabled={loading}
              style={{
                height: 38,
                padding: "0 16px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {loading ? "Loading..." : "Run Report"}
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={mergedRows.length === 0}
              style={{
                height: 38,
                padding: "0 14px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              ⬇ Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              style={{
                height: 38,
                padding: "0 14px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#0F172A",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              🖨 Print
            </button>
          </div>
        </div>

        {/* Department-Wise Merged EM Report Table */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div
            className="no-print"
            style={{
              padding: "12px 20px",
              borderBottom: "1px solid #E2E8F0",
              background: "#F8FAFC",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search department..."
              style={{ ...inputStyle, width: 220, height: 34 }}
            />
          </div>

          {loading ? (
            <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
              Loading EM Report...
            </div>
          ) : mergedRows.length === 0 ? (
            <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
              No DPR achievements or HR weekly salaries found between <strong>{dateFrom}</strong> and{" "}
              <strong>{dateTo}</strong>.
            </div>
          ) : (
            <div style={{ overflow: "auto", maxHeight: "68vh" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                    <th style={thStyle}>Department</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Achievement (CBM)</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Operators</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Helpers</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Contractors</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Total Manpower</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Salary (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>OT Hours</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>OT Amount (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Total Payout (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {mergedRows.map((row) => (
                    <tr key={row.department} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 800, color: "#0F172A" }}>{row.department}</div>
                        {row.mergedSubDepts.length > 1 && (
                          <div style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>
                            Merged: {row.mergedSubDepts.join(" + ")}
                          </div>
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                        {row.achievementCbm.toFixed(3)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>{row.operators}</td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>{row.helpers}</td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>{row.contractors}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: "#EFF6FF",
                            color: "#1D4ED8",
                            fontWeight: 800,
                            fontSize: 12.5,
                          }}
                        >
                          {row.totalManpower}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>
                        {fmtInr(row.salaryAmount)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>
                        {row.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600, color: "#B45309" }}>
                        {fmtInr(row.otAmount)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F172A" }}>
                        {fmtInr(row.totalPayout)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#F0FDFA", borderTop: "2px solid #99F6E4" }}>
                    <td style={{ ...tdStyle, fontWeight: 800 }}>GRAND TOTAL</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                      {totals.cbm.toFixed(3)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 800 }}>{totals.operators}</td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 800 }}>{totals.helpers}</td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 800 }}>{totals.contractors}</td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 800, color: "#1D4ED8" }}>
                      {totals.manpower}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>{fmtInr(totals.salary)}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {totals.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#B45309" }}>
                      {fmtInr(totals.otAmount)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                      {fmtInr(totals.payout)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

const inputStyle: React.CSSProperties = {
  height: 38,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13.5,
  color: "#0F172A",
  background: "#FFFFFF",
  boxSizing: "border-box",
  outline: "none",
};

const kpiCard = (bg: string, border: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  borderRadius: 12,
  padding: "16px 18px",
  boxShadow: "0 1px 4px rgba(15, 23, 42, 0.03)",
});

const kpiLabel: React.CSSProperties = {
  fontSize: 11.5,
  fontWeight: 700,
  color: "#64748B",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const kpiVal: React.CSSProperties = {
  fontSize: 22,
  fontWeight: 800,
  marginTop: 6,
};

const thStyle: React.CSSProperties = {
  padding: "12px 14px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
  whiteSpace: "nowrap",
  position: "sticky",
  top: 0,
  zIndex: 6,
  background: "#F8FAFC",
  boxShadow: "inset 0 -1px 0 #CBD5E1",
};

const tdStyle: React.CSSProperties = {
  padding: "13px 14px",
  verticalAlign: "middle",
};
