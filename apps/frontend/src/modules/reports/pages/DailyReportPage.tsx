import React, { useEffect, useMemo, useState } from "react";
import { dprApi, DprEntryRecord } from "../../dpr/api/dprApi";

type ReportMode = "daily" | "weekly" | "monthly";

function formatLocalYmd(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getLocalDateStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return formatLocalYmd(d);
}

function getWeekRange(anchorDateStr: string): { start: string; end: string } {
  const d = new Date(anchorDateStr + "T00:00:00");
  const day = d.getDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setDate(d.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return { start: formatLocalYmd(mon), end: formatLocalYmd(sun) };
}

function getMonthRange(yearMonth: string): { start: string; end: string } {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  return { start: formatLocalYmd(first), end: formatLocalYmd(last) };
}

function normalizeEntryDate(raw: string | Date): string {
  if (!raw) return "";
  if (typeof raw === "string") {
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const parsed = new Date(raw);
    return isNaN(parsed.getTime()) ? "" : formatLocalYmd(parsed);
  }
  return formatLocalYmd(raw);
}

interface DeptSummary {
  key: string;
  departmentName: string;
  uom: string;
  target: number;
  achievement: number;
  achievementPct: number | null;
  entryCount: number;
}

interface DeptGroup {
  groupName: string;
  order: number;
  rows: DeptSummary[];
  uom: string;
  target: number;
  achievement: number;
  achievementPct: number | null;
}

function getDepartmentGroup(deptName: string): { groupName: string; order: number } {
  const upper = deptName.trim().toUpperCase().replace(/\s+/g, " ");

  if (/\bWOOD\b/.test(upper)) return { groupName: "WOOD STORE", order: 10 };
  if (/\bMS\b/.test(upper) || upper.includes("MACHINE SHOP")) return { groupName: "MS", order: 20 };
  if (/\bIRON\b/.test(upper) || /\bMETAL\b/.test(upper)) return { groupName: "IRON / METAL", order: 30 };
  if (upper.includes("ASSEMBLY")) return { groupName: "ASSEMBLY", order: 40 };
  if (upper.includes("SANDING")) return { groupName: "SANDING", order: 50 };
  if (upper.includes("FINISHING")) return { groupName: "FINISHING", order: 60 };
  if (upper.includes("PACKING") || upper.includes("PACKAGING")) return { groupName: "PACKING", order: 70 };

  // Fallback: strip leading PRIMARY/SECONDARY and trailing numbers/floor names so future departments group automatically
  const cleaned = upper
    .replace(/^(PRIMARY|SECONDARY|TERTIARY)\s+/i, "")
    .replace(/\s*(GROUND|FIRST|SECOND|THIRD|\d+(ST|ND|RD|TH))\s*FLOOR$/i, "")
    .replace(/[\s\-_#]*\d+$/g, "")
    .trim();

  return { groupName: cleaned || upper, order: 100 };
}

export default function DailyReportPage() {
  const today = useMemo(() => getLocalDateStr(0), []);
  const yesterday = useMemo(() => getLocalDateStr(-1), []);
  const currentMonth = useMemo(() => today.slice(0, 7), [today]);

  const [mode, setMode] = useState<ReportMode>("daily");
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [weekFromDate, setWeekFromDate] = useState<string>(() => getWeekRange(today).start);
  const [weekToDate, setWeekToDate] = useState<string>(() => getWeekRange(today).end);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [entries, setEntries] = useState<DprEntryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const activeRange = useMemo(() => {
    if (mode === "daily") {
      return { start: selectedDate, end: selectedDate };
    }
    if (mode === "weekly") {
      const start = weekFromDate <= weekToDate ? weekFromDate : weekToDate;
      const end = weekFromDate <= weekToDate ? weekToDate : weekFromDate;
      return { start, end };
    }
    return getMonthRange(selectedMonth);
  }, [mode, selectedDate, weekFromDate, weekToDate, selectedMonth]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (mode === "daily") {
        const res = await dprApi.list({ entryDate: selectedDate });
        setEntries(res.items || []);
      } else {
        const res = await dprApi.list();
        const allItems = res.items || [];
        const filtered = allItems.filter((item) => {
          const d = normalizeEntryDate(item.entryDate);
          return d >= activeRange.start && d <= activeRange.end;
        });
        setEntries(filtered);
      }
    } catch (err: any) {
      console.error("Failed to load Production Report:", err);
      setError(err?.response?.data?.error?.message || "Failed to load Production Report data.");
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [mode, selectedDate, weekFromDate, weekToDate, selectedMonth]);

  // Group Detailed DPR entries by Department + UOM
  const departmentRows = useMemo<DeptSummary[]>(() => {
    const map = new Map<string, { departmentName: string; uom: string; target: number; achievement: number; entryCount: number }>();

    for (const entry of entries) {
      const deptName = (entry.departmentName || "Unknown Department").trim();
      const uom = (entry.uom || entry.items?.[0]?.uom || "Pcs").trim();
      const key = `${deptName.toLowerCase()}__${uom.toLowerCase()}`;

      const itemSum = Array.isArray(entry.items)
        ? entry.items.reduce((sum, it) => sum + (Number(it.qtyAsPerUom ?? it.okQty ?? 0) || 0), 0)
        : 0;
      const entryAchievement =
        Number(entry.totalAchievement || 0) > 0 ? Number(entry.totalAchievement) : itemSum;
      const entryTarget = Number(entry.totalTarget || 0);

      const existing = map.get(key);
      if (existing) {
        existing.target += entryTarget;
        existing.achievement += entryAchievement;
        existing.entryCount += 1;
      } else {
        map.set(key, {
          departmentName: deptName,
          uom,
          target: entryTarget,
          achievement: entryAchievement,
          entryCount: 1,
        });
      }
    }

    return Array.from(map.entries())
      .map(([key, v]) => ({
        key,
        ...v,
        achievementPct: v.target > 0 ? Number(((v.achievement / v.target) * 100).toFixed(1)) : null,
      }))
      .sort((a, b) =>
        a.departmentName.localeCompare(b.departmentName, undefined, { numeric: true, sensitivity: "base" })
      );
  }, [entries]);

  const departmentGroups = useMemo<DeptGroup[]>(() => {
    const groupMap = new Map<string, { groupName: string; order: number; rows: DeptSummary[] }>();

    for (const row of departmentRows) {
      const { groupName, order } = getDepartmentGroup(row.departmentName);
      const existing = groupMap.get(groupName);
      if (existing) {
        existing.rows.push(row);
      } else {
        groupMap.set(groupName, { groupName, order, rows: [row] });
      }
    }

    return Array.from(groupMap.values())
      .sort((a, b) => (a.order !== b.order ? a.order - b.order : a.groupName.localeCompare(b.groupName)))
      .map((g) => {
        const sortedRows = [...g.rows].sort((a, b) =>
          a.departmentName.localeCompare(b.departmentName, undefined, { numeric: true, sensitivity: "base" })
        );
        const target = sortedRows.reduce((s, r) => s + r.target, 0);
        const achievement = sortedRows.reduce((s, r) => s + r.achievement, 0);
        const achievementPct = target > 0 ? Number(((achievement / target) * 100).toFixed(1)) : null;
        const uniqueUoms = Array.from(new Set(sortedRows.map((r) => r.uom)));
        const uom = uniqueUoms.length === 1 ? uniqueUoms[0] : "Mixed";
        return {
          groupName: g.groupName,
          order: g.order,
          rows: sortedRows,
          uom,
          target,
          achievement,
          achievementPct,
        };
      });
  }, [departmentRows]);

  const totals = useMemo(() => {
    const totalTarget = departmentRows.reduce((s, r) => s + r.target, 0);
    const totalAchievement = departmentRows.reduce((s, r) => s + r.achievement, 0);
    const overallPct = totalTarget > 0 ? Number(((totalAchievement / totalTarget) * 100).toFixed(1)) : null;
    return { totalTarget, totalAchievement, overallPct };
  }, [departmentRows]);

  const formatNum = (n: number) =>
    Number.isInteger(n) ? n.toLocaleString() : Number(n.toFixed(2)).toLocaleString();

  const formatReadableDate = (ymd: string) =>
    new Date(ymd + "T00:00:00").toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const periodSubtitle = useMemo(() => {
    if (mode === "daily") {
      return new Date(selectedDate + "T00:00:00").toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
    if (mode === "weekly") {
      return `${formatReadableDate(activeRange.start)} – ${formatReadableDate(activeRange.end)}`;
    }
    const [y, m] = selectedMonth.split("-");
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  }, [mode, selectedDate, selectedMonth, activeRange]);

  const handlePrintReport = () => {
    const title =
      mode === "daily"
        ? "Daily Production Report"
        : mode === "weekly"
          ? "Weekly Production Report"
          : "Monthly Production Report";

    let serial = 0;
    const rowsHtml = departmentGroups
      .map((group) => {
        const groupItemRows = group.rows
          .map((r) => {
            serial += 1;
            return `
          <tr>
            <td style="text-align:center;">${serial}</td>
            <td style="font-weight:600;">${r.departmentName}</td>
            <td style="text-align:center;">${r.uom}</td>
            <td style="text-align:right;">${formatNum(r.target)}</td>
            <td style="text-align:right;font-weight:700;color:#047857;">${formatNum(r.achievement)}</td>
            <td style="text-align:right;font-weight:700;">${r.achievementPct !== null ? `${r.achievementPct}%` : "—"}</td>
          </tr>`;
          })
          .join("");

        const subtotalRow = `
          <tr style="background:#e0e7ff;font-weight:800;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
            <td></td>
            <td style="color:#1e1b4b;">${group.groupName} TOTAL</td>
            <td style="text-align:center;color:#312e81;">${group.uom}</td>
            <td style="text-align:right;color:#1e1b4b;">${formatNum(group.target)}</td>
            <td style="text-align:right;color:#047857;">${formatNum(group.achievement)}</td>
            <td style="text-align:right;color:#1e1b4b;">${group.achievementPct !== null ? `${group.achievementPct}%` : "—"}</td>
          </tr>`;

        return groupItemRows + subtotalRow;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title} - ${periodSubtitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; }
    .brand { font-size: 13px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 0.06em; }
    h1 { margin: 4px 0 0; font-size: 22px; }
    .meta { text-align: right; font-size: 12.5px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; }
    .kpi-label { font-size: 10.5px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .kpi-val { font-size: 18px; font-weight: 800; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 9px 12px; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; }
    tfoot td { background: #0f172a; color: #ffffff; font-weight: 800; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @media print { body { margin: 14px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">LII Performance Nexus</div>
      <h1>${title}</h1>
    </div>
    <div class="meta">
      <div><strong>Period:</strong> ${periodSubtitle}</div>
      <div>Printed: ${new Date().toLocaleString("en-IN")}</div>
    </div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Departments</div><div class="kpi-val">${departmentRows.length}</div></div>
    <div class="kpi"><div class="kpi-label">Total Target</div><div class="kpi-val">${formatNum(totals.totalTarget)}</div></div>
    <div class="kpi"><div class="kpi-label">Total Achievement</div><div class="kpi-val">${formatNum(totals.totalAchievement)}</div></div>
    <div class="kpi"><div class="kpi-label">Overall %</div><div class="kpi-val">${totals.overallPct !== null ? `${totals.overallPct}%` : "—"}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:48px;text-align:center;">#</th>
        <th>Department Name</th>
        <th style="width:90px;text-align:center;">UOM</th>
        <th style="width:120px;text-align:right;">Target</th>
        <th style="width:140px;text-align:right;">Total Achievement</th>
        <th style="width:120px;text-align:right;">Achievement %</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr>
        <td colspan="2">GRAND TOTAL</td>
        <td style="text-align:center;">—</td>
        <td style="text-align:right;">${formatNum(totals.totalTarget)}</td>
        <td style="text-align:right;">${formatNum(totals.totalAchievement)}</td>
        <td style="text-align:right;">${totals.overallPct !== null ? `${totals.overallPct}%` : "—"}</td>
      </tr>
    </tfoot>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const win = window.open("", "_blank", "width=960,height=720");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      window.print();
    }
  };

  const getPctStyle = (pct: number | null): React.CSSProperties => {
    if (pct === null) return { background: "#f1f5f9", color: "#64748b" };
    if (pct >= 90) return { background: "#dcfce7", color: "#166534" };
    if (pct >= 60) return { background: "#fef3c7", color: "#92400e" };
    return { background: "#fee2e2", color: "#991b1b" };
  };

  const shiftWeek = (deltaWeeks: number) => {
    const startObj = new Date(weekFromDate + "T00:00:00");
    startObj.setDate(startObj.getDate() + deltaWeeks * 7);
    const endObj = new Date(weekToDate + "T00:00:00");
    endObj.setDate(endObj.getDate() + deltaWeeks * 7);
    setWeekFromDate(formatLocalYmd(startObj));
    setWeekToDate(formatLocalYmd(endObj));
  };

  const shiftMonth = (deltaMonths: number) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + deltaMonths, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    setSelectedMonth(next > currentMonth ? currentMonth : next);
  };

  return (
    <div style={{ maxWidth: 1120, margin: "0 auto", padding: "20px 24px 48px" }}>
      {/* Header + Mode Switcher + Date Controls */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0f172a" }}>
            {mode === "daily"
              ? "Daily Production Report"
              : mode === "weekly"
                ? "Weekly Production Report"
                : "Monthly Production Report"}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#64748b" }}>
            Detailed DPR for <strong style={{ color: "#1e293b" }}>{periodSubtitle}</strong>
          </p>
        </div>

        {/* Daily / Weekly / Monthly Switcher */}
        <div
          style={{
            display: "inline-flex",
            background: "#f1f5f9",
            padding: 4,
            borderRadius: 10,
            border: "1px solid #e2e8f0",
            gap: 4,
          }}
        >
          {(
            [
              { id: "daily", label: "Daily Report" },
              { id: "weekly", label: "Weekly Report" },
              { id: "monthly", label: "Monthly Report" },
            ] as Array<{ id: ReportMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              style={{
                padding: "7px 14px",
                borderRadius: 7,
                border: "none",
                background: mode === tab.id ? "#ffffff" : "transparent",
                color: mode === tab.id ? "#1d4ed8" : "#475569",
                fontWeight: 700,
                fontSize: 13,
                cursor: "pointer",
                boxShadow: mode === tab.id ? "0 1px 3px rgba(15,23,42,0.1)" : "none",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Period Navigation & Export Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          marginBottom: 18,
        }}
      >
        {mode === "daily" && (
          <>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: selectedDate === today ? "1px solid #2563eb" : "1px solid #cbd5e1",
                background: selectedDate === today ? "#eff6ff" : "#ffffff",
                color: selectedDate === today ? "#1d4ed8" : "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterday)}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: selectedDate === yesterday ? "1px solid #2563eb" : "1px solid #cbd5e1",
                background: selectedDate === yesterday ? "#eff6ff" : "#ffffff",
                color: selectedDate === yesterday ? "#1d4ed8" : "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              Yesterday
            </button>
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              style={{
                padding: "7px 12px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: 13.5,
                fontWeight: 600,
                color: "#0f172a",
                cursor: "pointer",
              }}
              title="Select date to view past data"
            />
          </>
        )}

        {mode === "weekly" && (
          <>
            <button
              type="button"
              onClick={() => shiftWeek(-1)}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              ← Prev Week
            </button>
            <button
              type="button"
              onClick={() => {
                const thisWeek = getWeekRange(today);
                setWeekFromDate(thisWeek.start);
                setWeekToDate(thisWeek.end);
              }}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border:
                  activeRange.start === getWeekRange(today).start &&
                  activeRange.end === getWeekRange(today).end
                    ? "1px solid #2563eb"
                    : "1px solid #cbd5e1",
                background:
                  activeRange.start === getWeekRange(today).start &&
                  activeRange.end === getWeekRange(today).end
                    ? "#eff6ff"
                    : "#ffffff",
                color:
                  activeRange.start === getWeekRange(today).start &&
                  activeRange.end === getWeekRange(today).end
                    ? "#1d4ed8"
                    : "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              This Week
            </button>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "#ffffff",
                border: "1px solid #cbd5e1",
                borderRadius: 8,
                padding: "4px 10px",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: "#64748b" }}>From</span>
              <input
                type="date"
                value={weekFromDate}
                onChange={(e) => {
                  if (e.target.value) setWeekFromDate(e.target.value);
                }}
                style={{
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#0f172a",
                  cursor: "pointer",
                }}
                title="Start date"
              />
              <span style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8" }}>to</span>
              <input
                type="date"
                value={weekToDate}
                min={weekFromDate}
                onChange={(e) => {
                  if (e.target.value) setWeekToDate(e.target.value);
                }}
                style={{
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#0f172a",
                  cursor: "pointer",
                }}
                title="End date"
              />
            </div>
          </>
        )}

        {mode === "monthly" && (
          <>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                color: "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              ← Prev Month
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonth)}
              style={{
                padding: "8px 12px",
                borderRadius: 8,
                border: selectedMonth === currentMonth ? "1px solid #2563eb" : "1px solid #cbd5e1",
                background: selectedMonth === currentMonth ? "#eff6ff" : "#ffffff",
                color: selectedMonth === currentMonth ? "#1d4ed8" : "#334155",
                fontWeight: 600,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              This Month
            </button>
            <input
              type="month"
              value={selectedMonth}
              max={currentMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              style={{
                padding: "7px 12px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#ffffff",
                fontSize: 13.5,
                fontWeight: 600,
                color: "#0f172a",
                cursor: "pointer",
              }}
              title="Select month"
            />
          </>
        )}

        <button
          type="button"
          disabled={departmentRows.length === 0}
          onClick={handlePrintReport}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "none",
            background: departmentRows.length > 0 ? "#0f172a" : "#cbd5e1",
            color: "#ffffff",
            fontWeight: 700,
            fontSize: 13,
            cursor: departmentRows.length > 0 ? "pointer" : "not-allowed",
          }}
        >
          🖨️ Print Report
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14, marginBottom: 22 }}>
        <div style={{ background: "#ffffff", borderRadius: 12, border: "1px solid #e2e8f0", padding: "16px 20px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Departments Reported
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", marginTop: 4 }}>
            {departmentRows.length}
          </div>
        </div>
        <div style={{ background: "#ffffff", borderRadius: 12, border: "1px solid #e2e8f0", padding: "16px 20px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            {mode === "daily" ? "Total Day Target" : mode === "weekly" ? "Total Week Target" : "Total Month Target"}
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#1d4ed8", marginTop: 4 }}>
            {formatNum(totals.totalTarget)}
          </div>
        </div>
        <div style={{ background: "#ffffff", borderRadius: 12, border: "1px solid #e2e8f0", padding: "16px 20px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Total Achievement
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#059669", marginTop: 4 }}>
            {formatNum(totals.totalAchievement)}
          </div>
        </div>
        <div style={{ background: "#ffffff", borderRadius: 12, border: "1px solid #e2e8f0", padding: "16px 20px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Overall Achievement %
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", marginTop: 4 }}>
            {totals.overallPct !== null ? `${totals.overallPct}%` : "—"}
          </div>
        </div>
      </div>

      {error && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: 8,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            marginBottom: 16,
            fontSize: 13.5,
          }}
        >
          ⚠️ {error}
        </div>
      )}

      {/* Main Department Table */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: 14,
          border: "1px solid #e2e8f0",
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
          overflow: "hidden",
        }}
      >
        {loading ? (
          <div style={{ padding: "48px 20px", textAlign: "center", color: "#64748b", fontSize: 14 }}>
            Loading {mode === "daily" ? "Daily" : mode === "weekly" ? "Weekly" : "Monthly"} Report...
          </div>
        ) : departmentRows.length === 0 ? (
          <div style={{ padding: "52px 20px", textAlign: "center", color: "#64748b" }}>
            <div style={{ fontSize: 34, marginBottom: 8 }}>📊</div>
            <div style={{ fontWeight: 700, fontSize: 15, color: "#1e293b" }}>
              No DPR entries found for {periodSubtitle}
            </div>
            <div style={{ fontSize: 13, marginTop: 4 }}>
              Use the date or period controls above to view past data.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 14 }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0" }}>
                  <th style={{ padding: "14px 18px", fontWeight: 700, color: "#334155" }}>Department Name</th>
                  <th style={{ padding: "14px 18px", fontWeight: 700, color: "#334155", textAlign: "center" }}>UOM</th>
                  <th style={{ padding: "14px 18px", fontWeight: 700, color: "#334155", textAlign: "right" }}>Target</th>
                  <th style={{ padding: "14px 18px", fontWeight: 700, color: "#334155", textAlign: "right" }}>Total Achievement</th>
                  <th style={{ padding: "14px 18px", fontWeight: 700, color: "#334155", textAlign: "right" }}>Achievement %</th>
                </tr>
              </thead>
              <tbody>
                {departmentGroups.map((group) => (
                  <React.Fragment key={group.groupName}>
                    {group.rows.map((row) => (
                      <tr key={row.key} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "13px 18px", fontWeight: 600, color: "#0f172a" }}>
                          {row.departmentName}
                        </td>
                        <td style={{ padding: "13px 18px", textAlign: "center" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 10px",
                              borderRadius: 999,
                              background: "#f1f5f9",
                              color: "#334155",
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {row.uom}
                          </span>
                        </td>
                        <td style={{ padding: "13px 18px", textAlign: "right", fontWeight: 600, color: "#334155" }}>
                          {formatNum(row.target)}
                        </td>
                        <td style={{ padding: "13px 18px", textAlign: "right", fontWeight: 700, color: "#059669" }}>
                          {formatNum(row.achievement)}
                        </td>
                        <td style={{ padding: "13px 18px", textAlign: "right" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "4px 10px",
                              borderRadius: 999,
                              fontWeight: 700,
                              fontSize: 12.5,
                              ...getPctStyle(row.achievementPct),
                            }}
                          >
                            {row.achievementPct !== null ? `${row.achievementPct}%` : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}

                    {/* Category Subtotal Row */}
                    <tr
                      style={{
                        background: "#e0e7ff",
                        borderTop: "1.5px solid #a5b4fc",
                        borderBottom: "2px solid #818cf8",
                      }}
                    >
                      <td style={{ padding: "12px 18px", fontWeight: 800, color: "#1e1b4b", fontSize: 13.5 }}>
                        {group.groupName} TOTAL
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "center" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: "#c7d2fe",
                            color: "#312e81",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          {group.uom}
                        </span>
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "right", fontWeight: 800, color: "#1e1b4b" }}>
                        {formatNum(group.target)}
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "right", fontWeight: 800, color: "#047857" }}>
                        {formatNum(group.achievement)}
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "right" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: 999,
                            fontWeight: 700,
                            fontSize: 12.5,
                            ...getPctStyle(group.achievementPct),
                          }}
                        >
                          {group.achievementPct !== null ? `${group.achievementPct}%` : "—"}
                        </span>
                      </td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: "#0f172a", color: "#ffffff", fontWeight: 800 }}>
                  <td style={{ padding: "15px 18px", fontSize: 14.5 }}>
                    GRAND TOTAL
                  </td>
                  <td style={{ padding: "15px 18px", textAlign: "center", color: "#94a3b8" }}>—</td>
                  <td style={{ padding: "15px 18px", textAlign: "right", fontSize: 15 }}>
                    {formatNum(totals.totalTarget)}
                  </td>
                  <td style={{ padding: "15px 18px", textAlign: "right", fontSize: 15, color: "#6ee7b7" }}>
                    {formatNum(totals.totalAchievement)}
                  </td>
                  <td style={{ padding: "15px 18px", textAlign: "right", fontSize: 15 }}>
                    {totals.overallPct !== null ? `${totals.overallPct}%` : "—"}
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
