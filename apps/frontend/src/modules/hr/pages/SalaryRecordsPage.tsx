import { loadPagedRecords } from "../../../shared/utils/loadPagedRecords";
import { useCanDelete } from "../../auth/hooks/usePermissions";
import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface WeeklySalaryEntry {
  id: string;
  weekStartDate: string;
  weekEndDate: string;
  departmentId: string | null;
  departmentName: string;
  salaryAmount: number;
  otHours: number;
  otAmount: number;
}

function formatWeekLabel(start: string, end: string): string {
  if (!start || !end) return "";
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return `${start} - ${end}`;
  return `${s.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })} - ${e.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}`;
}

function getMonthKey(dateStr: string): string {
  if (!dateStr || dateStr.length < 7) return "";
  return dateStr.slice(0, 7);
}

function formatMonthLabel(monthKey: string): string {
  if (!monthKey || monthKey.length < 7) return monthKey;
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  if (isNaN(d.getTime())) return monthKey;
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export default function SalaryRecordsPage() {
  const canDelete = useCanDelete();
  const [allEntries, setAllEntries] = useState<WeeklySalaryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError] = useState("");
  const [salaryView, setSalaryView] = useState<"weekly" | "monthly">("weekly");
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>("all");
  const [selectedMonth, setSelectedMonth] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadEntries = async () => {
    setLoading(true);setLoadError("");
    try {
      const list = await loadPagedRecords<any>(async page => {
        const response = await axiosInstance.get("/hr/weekly-salaries",{params:{page,pageSize:500}});
        const items = Array.isArray(response.data?.data) ? response.data.data : [];
        return {items,totalItems:Number(response.data?.meta?.totalItems ?? items.length)};
      });
      setAllEntries(
        list.map((r: any) => ({
          id: String(r.id),
          weekStartDate: String(r.weekStartDate || ""),
          weekEndDate: String(r.weekEndDate || ""),
          departmentId: r.departmentId ? String(r.departmentId) : null,
          departmentName: String(r.departmentName || ""),
          salaryAmount: Number(r.salaryAmount || 0),
          otHours: Number(r.otHours || 0),
          otAmount: Number(r.otAmount || 0),
        }))
      );
    } catch {
      setLoadError("Salary records could not be fully loaded. Retry before using these totals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEntries();
  }, []);

  const handleDeleteRow = async (row: WeeklySalaryEntry) => {
    if (!canDelete) return;
    if (
      !window.confirm(
        `Delete salary record for "${row.departmentName}" (${formatWeekLabel(row.weekStartDate, row.weekEndDate)})?`
      )
    ) {
      return;
    }
    try {
      await axiosInstance.delete(`/hr/weekly-salaries/${encodeURIComponent(row.id)}`);
      showToast(`Deleted ${row.departmentName}`);
      await loadEntries();
    } catch {
      alert("Failed to delete record.");
    }
  };

  const availableWeeks = useMemo(() => {
    const map = new Map<string, { start: string; end: string }>();
    allEntries.forEach((r) => {
      const k = `${r.weekStartDate}__${r.weekEndDate}`;
      if (r.weekStartDate && !map.has(k)) {
        map.set(k, { start: r.weekStartDate, end: r.weekEndDate });
      }
    });
    return Array.from(map.entries()).sort((a, b) => b[1].start.localeCompare(a[1].start));
  }, [allEntries]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    allEntries.forEach((r) => {
      const mk = getMonthKey(r.weekStartDate);
      if (mk) set.add(mk);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [allEntries]);

  const weeklyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((r) => {
      if (selectedWeekKey !== "all" && `${r.weekStartDate}__${r.weekEndDate}` !== selectedWeekKey) {
        return false;
      }
      if (q && !r.departmentName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allEntries, selectedWeekKey, search]);

  const monthlyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<
      string,
      {
        monthKey: string;
        departmentName: string;
        weeksSet: Set<string>;
        salaryAmount: number;
        otHours: number;
        otAmount: number;
      }
    >();

    for (const r of allEntries) {
      const mk = getMonthKey(r.weekStartDate);
      if (!mk) continue;
      if (selectedMonth !== "all" && mk !== selectedMonth) continue;
      if (q && !r.departmentName.toLowerCase().includes(q)) continue;

      const deptNorm = r.departmentName.trim().toUpperCase();
      const key = `${mk}__${deptNorm}`;
      const existing = map.get(key);
      if (existing) {
        existing.weeksSet.add(`${r.weekStartDate}_${r.weekEndDate}`);
        existing.salaryAmount += Number(r.salaryAmount || 0);
        existing.otHours += Number(r.otHours || 0);
        existing.otAmount += Number(r.otAmount || 0);
      } else {
        map.set(key, {
          monthKey: mk,
          departmentName: r.departmentName.trim(),
          weeksSet: new Set([`${r.weekStartDate}_${r.weekEndDate}`]),
          salaryAmount: Number(r.salaryAmount || 0),
          otHours: Number(r.otHours || 0),
          otAmount: Number(r.otAmount || 0),
        });
      }
    }

    return Array.from(map.values())
      .map((item) => ({
        monthKey: item.monthKey,
        departmentName: item.departmentName,
        weekCount: item.weeksSet.size,
        salaryAmount: item.salaryAmount,
        otHours: item.otHours,
        otAmount: item.otAmount,
      }))
      .sort((a, b) => {
        if (b.monthKey !== a.monthKey) return b.monthKey.localeCompare(a.monthKey);
        return a.departmentName.localeCompare(b.departmentName);
      });
  }, [allEntries, selectedMonth, search]);

  const activeTotals = useMemo(() => {
    const src = salaryView === "weekly" ? weeklyRows : monthlyRows;
    return src.reduce(
      (acc, r) => ({
        salary: acc.salary + (Number(r.salaryAmount) || 0),
        otHours: acc.otHours + (Number(r.otHours) || 0),
        otAmount: acc.otAmount + (Number(r.otAmount) || 0),
      }),
      { salary: 0, otHours: 0, otAmount: 0 }
    );
  }, [salaryView, weeklyRows, monthlyRows]);

  const fmtInr = (n: number) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 56px",
        maxWidth: 1320,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {loadError && <p role="alert">{loadError}</p>}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1200,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.2)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Top Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>
            HR <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            Salaries <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 600 }}>Salary Records</span>
          </div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0F172A", margin: 0 }}>
            Salary Records
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {/* Weekly / Monthly Toggle */}
          <div
            style={{
              display: "inline-flex",
              background: "#F1F5F9",
              padding: 4,
              borderRadius: 10,
              border: "1px solid #E2E8F0",
              gap: 4,
            }}
          >
            <button
              type="button"
              onClick={() => setSalaryView("weekly")}
              style={{
                padding: "9px 20px",
                borderRadius: 8,
                border: "none",
                background: salaryView === "weekly" ? "#0F766E" : "transparent",
                color: salaryView === "weekly" ? "#FFFFFF" : "#334155",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Weekly Salary
            </button>
            <button
              type="button"
              onClick={() => setSalaryView("monthly")}
              style={{
                padding: "9px 20px",
                borderRadius: 8,
                border: "none",
                background: salaryView === "monthly" ? "#0F766E" : "transparent",
                color: salaryView === "monthly" ? "#FFFFFF" : "#334155",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Monthly Salary
            </button>
          </div>
        </div>
      </div>

      {/* 4 Executive Summary KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 22,
        }}
      >
        <div style={kpiCard("#FFFFFF", "#E2E8F0")}>
          <div style={kpiLabel}>Total {salaryView === "weekly" ? "Weekly" : "Monthly"} Salary</div>
          <div style={{ ...kpiVal, color: "#0F172A" }}>{fmtInr(activeTotals.salary)}</div>
        </div>
        <div style={kpiCard("#FFFFFF", "#E2E8F0")}>
          <div style={kpiLabel}>Total OT Hours</div>
          <div style={{ ...kpiVal, color: "#1D4ED8" }}>
            {activeTotals.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
          </div>
        </div>
        <div style={kpiCard("#FFFFFF", "#E2E8F0")}>
          <div style={kpiLabel}>Total OT Amount</div>
          <div style={{ ...kpiVal, color: "#B45309" }}>{fmtInr(activeTotals.otAmount)}</div>
        </div>
        <div style={kpiCard("#F0FDFA", "#99F6E4")}>
          <div style={{ ...kpiLabel, color: "#0F766E" }}>Grand Total Payout</div>
          <div style={{ ...kpiVal, color: "#0F766E" }}>
            {fmtInr(activeTotals.salary + activeTotals.otAmount)}
          </div>
        </div>
      </div>

      {/* Table Card */}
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
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 700, color: "#0F172A" }}>
            {salaryView === "weekly"
              ? `Weekly Salary Records (${weeklyRows.length})`
              : `Monthly Salary Summary (${monthlyRows.length})`}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search department..."
              style={{
                height: 36,
                width: 210,
                padding: "0 12px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: 13,
                outline: "none",
              }}
            />

            {salaryView === "weekly" ? (
              <select
                value={selectedWeekKey}
                onChange={(e) => setSelectedWeekKey(e.target.value)}
                style={selectStyle}
              >
                <option value="all">All Weeks</option>
                {availableWeeks.map(([k, w]) => (
                  <option key={k} value={k}>
                    {formatWeekLabel(w.start, w.end)}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                style={selectStyle}
              >
                <option value="all">All Months</option>
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading salary records...
          </div>
        ) : salaryView === "weekly" ? (
          weeklyRows.length === 0 ? (
            <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
              No weekly salary records found.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                    <th style={thStyle}>Week</th>
                    <th style={thStyle}>Department Name</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Salary (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>OT Hours</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>OT Amount (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Total Payout (₹)</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {weeklyRows.map((row) => {
                    const rowTotal = (Number(row.salaryAmount) || 0) + (Number(row.otAmount) || 0);
                    return (
                      <tr key={row.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={tdStyle}>{formatWeekLabel(row.weekStartDate, row.weekEndDate)}</td>
                        <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>
                          {row.departmentName}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>
                          {fmtInr(row.salaryAmount)}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>
                          {Number(row.otHours || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>
                          {fmtInr(row.otAmount)}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700, color: "#0F766E" }}>
                          {fmtInr(rowTotal)}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right" }}>
                          <button
                            type="button"
                            disabled={!canDelete}
                            onClick={() => handleDeleteRow(row)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #FECACA",
                              background: "#FEF2F2",
                              color: "#DC2626",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ background: "#F0FDFA", borderTop: "2px solid #99F6E4" }}>
                    <td colSpan={2} style={{ ...tdStyle, fontWeight: 800 }}>
                      Total
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {fmtInr(activeTotals.salary)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {activeTotals.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                      {fmtInr(activeTotals.otAmount)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                      {fmtInr(activeTotals.salary + activeTotals.otAmount)}
                    </td>
                    <td style={tdStyle} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )
        ) : monthlyRows.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No monthly salary records available yet.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Month</th>
                  <th style={thStyle}>Department Name</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Weeks</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Monthly Salary (₹)</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Monthly OT Hours</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Monthly OT Amount (₹)</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Monthly Total Payout (₹)</th>
                </tr>
              </thead>
              <tbody>
                {monthlyRows.map((row) => (
                  <tr
                    key={`${row.monthKey}-${row.departmentName}`}
                    style={{ borderBottom: "1px solid #F1F5F9" }}
                  >
                    <td style={{ ...tdStyle, fontWeight: 600, color: "#334155" }}>
                      {formatMonthLabel(row.monthKey)}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>
                      {row.departmentName}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "center" }}>
                      <span
                        style={{
                          padding: "3px 10px",
                          borderRadius: 999,
                          background: "#EFF6FF",
                          color: "#1D4ED8",
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {row.weekCount} {row.weekCount === 1 ? "Week" : "Weeks"}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>
                      {fmtInr(row.salaryAmount)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right" }}>
                      {row.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 600 }}>
                      {fmtInr(row.otAmount)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700, color: "#0F766E" }}>
                      {fmtInr(row.salaryAmount + row.otAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: "#F0FDFA", borderTop: "2px solid #99F6E4" }}>
                  <td colSpan={3} style={{ ...tdStyle, fontWeight: 800 }}>
                    Grand Monthly Total
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                    {fmtInr(activeTotals.salary)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                    {activeTotals.otHours.toLocaleString("en-IN", { maximumFractionDigits: 2 })} hrs
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                    {fmtInr(activeTotals.otAmount)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                    {fmtInr(activeTotals.salary + activeTotals.otAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const kpiCard = (bg: string, border: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  borderRadius: 12,
  padding: "16px 20px",
  boxShadow: "0 1px 4px rgba(15, 23, 42, 0.03)",
});

const kpiLabel: React.CSSProperties = {
  fontSize: 12,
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

const selectStyle: React.CSSProperties = {
  height: 36,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  background: "#FFFFFF",
  fontSize: 13,
  fontWeight: 600,
  color: "#0F172A",
};

const thStyle: React.CSSProperties = {
  padding: "12px 16px",
  textAlign: "left",
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const tdStyle: React.CSSProperties = {
  padding: "13px 16px",
  verticalAlign: "middle",
};
