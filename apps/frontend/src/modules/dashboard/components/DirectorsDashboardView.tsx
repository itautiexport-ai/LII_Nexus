import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dprApi, DprEntryRecord } from "../../dpr/api/dprApi";
import { orderInHandApi, OrderInHandRecord } from "../../ordermanagement/api/orderInHandApi";
import { axiosInstance } from "../../../services/api/axiosInstance";
import type { ManpowerLogRecord } from "../../hr/pages/ManpowerDetailsPage";

const CBM_PER_40HC = 68;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeDateYmd(raw?: string | null): string {
  if (!raw) return "";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? "" : toYmd(d);
}

function parseOrderDate(raw?: string | null): Date | null {
  const ymd = normalizeDateYmd(raw);
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatReadableDate(ymd: string): string {
  if (!ymd) return "—";
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getOrderContainers(order: OrderInHandRecord): number {
  const cbm = Number(order.totalCbm || 0);
  if (cbm > 0) return Math.max(1, Math.ceil(cbm / CBM_PER_40HC));
  return 1;
}

function isOrderDispatched(order: OrderInHandRecord): boolean {
  return (
    String(order.overallStatus || "").toLowerCase() === "dispatched" ||
    String(order.dispatchStatus || "").toLowerCase() === "dispatched"
  );
}

export default function DirectorsDashboardView() {
  const [dprEntries, setDprEntries] = useState<DprEntryRecord[]>([]);
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [manpowerLogs, setManpowerLogs] = useState<ManpowerLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      dprApi.list().then((r) => r.items || []).catch(() => [] as DprEntryRecord[]),
      orderInHandApi.getAll().catch(() => [] as OrderInHandRecord[]),
      axiosInstance
        .get("/catalogue/manpower-logs")
        .then((res) => (Array.isArray(res.data?.data) ? (res.data.data as ManpowerLogRecord[]) : []))
        .catch(() => [] as ManpowerLogRecord[]),
    ])
      .then(([dprs, ords, mpLogs]) => {
        if (!mounted) return;
        setDprEntries(Array.isArray(dprs) ? dprs : []);
        setOrders(Array.isArray(ords) ? ords : []);
        setManpowerLogs(Array.isArray(mpLogs) ? mpLogs : []);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const today = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => toYmd(today), [today]);
  const yesterdayYmd = useMemo(() => {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    return toYmd(y);
  }, [today]);

  /* ----------------------------- 1. Last Day Productivity ----------------------------- */
  const productivityStats = useMemo(() => {
    const byDate = new Map<string, DprEntryRecord[]>();
    dprEntries.forEach((e) => {
      const ymd = normalizeDateYmd(e.entryDate);
      if (!ymd) return;
      const arr = byDate.get(ymd) || [];
      arr.push(e);
      byDate.set(ymd, arr);
    });

    const sortedDates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
    // Prefer yesterday; if no DPR logged yesterday, use most recent date before today (or latest available)
    let targetDate = yesterdayYmd;
    if (!byDate.has(yesterdayYmd)) {
      const prevDay = sortedDates.find((d) => d < todayYmd);
      targetDate = prevDay || sortedDates[0] || yesterdayYmd;
    }

    const dayEntries = byDate.get(targetDate) || [];
    let totalTarget = 0;
    let totalAchievement = 0;
    let totalRework = 0;

    const deptMap = new Map<string, { dept: string; target: number; achieved: number; pct: number }>();
    dayEntries.forEach((e) => {
      const t = Number(e.totalTarget || 0);
      const itemSum = Array.isArray(e.items)
        ? e.items.reduce((sum, it) => sum + (Number(it.qtyAsPerUom ?? it.okQty ?? 0) || 0), 0)
        : 0;
      const a = Number(e.totalAchievement || 0) > 0 ? Number(e.totalAchievement) : itemSum;
      const rw = Number(e.totalRework || 0);
      totalTarget += t;
      totalAchievement += a;
      totalRework += rw;

      const dName = e.departmentName || "General";
      const prev = deptMap.get(dName) || { dept: dName, target: 0, achieved: 0, pct: 0 };
      prev.target = Number((prev.target + t).toFixed(2));
      prev.achieved = Number((prev.achieved + a).toFixed(2));
      prev.pct = prev.target > 0 ? Math.round((prev.achieved / prev.target) * 100) : 0;
      deptMap.set(dName, prev);
    });

    totalTarget = Number(totalTarget.toFixed(2));
    totalAchievement = Number(totalAchievement.toFixed(2));
    const overallPct = totalTarget > 0 ? Math.round((totalAchievement / totalTarget) * 100) : 0;

    // 7-day productivity trend
    const trendDates = sortedDates.slice(0, 7).reverse();
    const trend = trendDates.map((d) => {
      const list = byDate.get(d) || [];
      const t = list.reduce((s, x) => s + Number(x.totalTarget || 0), 0);
      const a = list.reduce((s, x) => s + Number(x.totalAchievement || 0), 0);
      return {
        date: d.slice(5),
        productivity: t > 0 ? Math.round((a / t) * 100) : 0,
        achieved: a,
        target: t,
      };
    });

    return {
      dateLabel: formatReadableDate(targetDate),
      isYesterday: targetDate === yesterdayYmd,
      overallPct,
      totalTarget,
      totalAchievement,
      totalRework,
      deptBreakdown: Array.from(deptMap.values()),
      trend,
    };
  }, [dprEntries, todayYmd, yesterdayYmd]);

  /* ----------------------------- 2. Containers: Last Month & Current Month ----------------------------- */
  const containerStats = useMemo(() => {
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();
    const lastMonthDate = new Date(curYear, curMonth - 1, 1);
    const prevYear = lastMonthDate.getFullYear();
    const prevMonth = lastMonthDate.getMonth();

    let lastMonthContainers = 0;
    let lastMonthOrders = 0;
    let currentMonthContainers = 0;
    let currentMonthOrders = 0;

    // Build last 6 months chart buckets
    const sixMonths: Array<{
      key: string;
      label: string;
      year: number;
      month: number;
      dispatched: number;
      ordered: number;
      isCurrent: boolean;
      isLast: boolean;
    }> = [];
    for (let offset = 5; offset >= 0; offset--) {
      const dt = new Date(curYear, curMonth - offset, 1);
      sixMonths.push({
        key: `${dt.getFullYear()}-${dt.getMonth()}`,
        label: `${MONTH_SHORT[dt.getMonth()]} ${String(dt.getFullYear()).slice(2)}`,
        year: dt.getFullYear(),
        month: dt.getMonth(),
        dispatched: 0,
        ordered: 0,
        isCurrent: offset === 0,
        isLast: offset === 1,
      });
    }
    const bucketMap = new Map(sixMonths.map((b) => [b.key, b]));

    orders.forEach((o) => {
      const c = getOrderContainers(o);
      const ordDt = parseOrderDate(o.orderDate || o.createdAt);
      if (ordDt) {
        const b = bucketMap.get(`${ordDt.getFullYear()}-${ordDt.getMonth()}`);
        if (b) b.ordered += c;
      }

      if (isOrderDispatched(o)) {
        const dispDt = parseOrderDate(o.expectedDispatchDate || o.updatedAt || o.orderDate || o.createdAt);
        if (dispDt) {
          const y = dispDt.getFullYear();
          const m = dispDt.getMonth();
          if (y === prevYear && m === prevMonth) {
            lastMonthContainers += c;
            lastMonthOrders += 1;
          } else if (y === curYear && m === curMonth) {
            currentMonthContainers += c;
            currentMonthOrders += 1;
          }
          const b = bucketMap.get(`${y}-${m}`);
          if (b) b.dispatched += c;
        }
      }
    });

    return {
      lastMonthLabel: `${MONTH_SHORT[prevMonth]} ${prevYear}`,
      currentMonthLabel: `${MONTH_SHORT[curMonth]} ${curYear}`,
      lastMonthContainers,
      lastMonthOrders,
      currentMonthContainers,
      currentMonthOrders,
      sixMonths,
    };
  }, [orders, today]);

  /* ----------------------------- 3. Manpower: Strictly from HR -> Manpower Details ----------------------------- */
  const manpowerStats = useMemo(() => {
    let operators = 0;
    let helpers = 0;
    let contractors = 0;
    let totalEmployees = 0;
    let labourDate = todayYmd;

    const unitEmpMap = new Map<string, number>();

    if (manpowerLogs.length > 0) {
      const todayMp = manpowerLogs.filter((l) => l.logDate === todayYmd);
      labourDate = todayMp.length > 0 ? todayYmd : manpowerLogs[0].logDate;
      const targetLogs = manpowerLogs.filter((l) => l.logDate === labourDate);
      targetLogs.forEach((l) => {
        operators += Number(l.operators || 0);
        helpers += Number(l.helpers || 0);
        contractors += Number(l.contractors || 0);
        const empCnt = Number(l.employees || 0);
        totalEmployees += empCnt;
        const unitKey = `${l.factoryName || "All Units"}${l.shiftName && l.shiftName !== "General" ? ` (${l.shiftName})` : ""}`;
        unitEmpMap.set(unitKey, (unitEmpMap.get(unitKey) || 0) + empCnt);
      });
    }
    const totalLabour = operators + helpers + contractors;
    const empByDept = Array.from(unitEmpMap.entries())
      .map(([dept, count]) => ({ dept, count }))
      .sort((a, b) => b.count - a.count);

    const totalPresent = totalLabour + totalEmployees;
    const labourPct = totalPresent > 0 ? Math.round((totalLabour / totalPresent) * 100) : 0;
    const empPct = totalPresent > 0 ? 100 - labourPct : 0;

    return {
      labourDateLabel: manpowerLogs.length > 0 ? formatReadableDate(labourDate) : "No entry yet",
      isTodayLabour: labourDate === todayYmd,
      operators,
      helpers,
      contractors,
      totalLabour,
      totalEmployees,
      totalPresent,
      labourPct,
      empPct,
      splitPie: [
        { name: "Labour", value: totalLabour, color: "#EA580C" },
        { name: "Employees", value: totalEmployees, color: "#4338CA" },
      ],
      labourChart: [
        { role: "Operators", count: operators, color: "#EA580C" },
        { role: "Helpers", count: helpers, color: "#F59E0B" },
        { role: "Contractors", count: contractors, color: "#D97706" },
      ],
      empByDept,
    };
  }, [manpowerLogs, todayYmd]);

  const cardBase: React.CSSProperties = {
    background: "#FFFFFF",
    border: "1px solid #E2E8F0",
    borderRadius: 16,
    boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "26px 34px 60px",
        maxWidth: 1420,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Clean Executive Header (No "System Administrator") */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 14,
              background: "linear-gradient(135deg, #312E81 0%, #4338CA 100%)",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 6px 16px rgba(67, 56, 202, 0.28)",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 21h18" />
              <path d="M5 21V7l7-4 7 4v14" />
              <path d="M9 21v-6h6v6" />
            </svg>
          </div>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0, letterSpacing: "-0.025em", color: "#0F172A" }}>
              Directors Dashboard
            </h1>
            <div style={{ fontSize: 13.5, color: "#64748B", marginTop: 2 }}>
              Live Factory Productivity, Container Dispatches &amp; Present Manpower Overview
            </div>
          </div>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 14px",
            borderRadius: 10,
            background: "#F8FAFC",
            border: "1px solid #E2E8F0",
            fontSize: 13,
            fontWeight: 600,
            color: "#334155",
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 99, background: "#10B981", display: "inline-block" }} />
          <span>{today.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</span>
        </div>
      </div>

      {/* Top 4 Executive KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 18,
          marginBottom: 24,
        }}
      >
        {/* 1. Last Day Productivity (Total CBM from Daily Reports) */}
        <div style={{ ...cardBase, padding: "20px 22px", borderTop: "4px solid #4338CA" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Last Day Productivity
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: "#EEF2FF", color: "#4338CA" }}>
              {productivityStats.dateLabel}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 36, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
              {loading ? "—" : productivityStats.totalAchievement.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </span>
            <span style={{ fontSize: 14.5, fontWeight: 700, color: "#4338CA" }}>
              Total CBM
            </span>
          </div>
          <div style={{ height: 7, background: "#F1F5F9", borderRadius: 99, overflow: "hidden", marginTop: 12 }}>
            <div
              style={{
                width: `${Math.min(100, productivityStats.overallPct)}%`,
                height: "100%",
                background: "linear-gradient(90deg, #4338CA 0%, #6366F1 100%)",
                borderRadius: 99,
              }}
            />
          </div>
          <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 8 }}>
            Target: <strong style={{ color: "#0F172A" }}>{productivityStats.totalTarget.toLocaleString("en-IN", { maximumFractionDigits: 2 })} CBM</strong> •{" "}
            <strong style={{ color: productivityStats.overallPct >= 80 ? "#059669" : "#D97706" }}>{productivityStats.overallPct}%</strong>
          </div>
        </div>

        {/* 2. Last Month Containers Dispatched */}
        <div style={{ ...cardBase, padding: "20px 22px", borderTop: "4px solid #0284C7" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Last Month Containers
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: "#E0F2FE", color: "#0369A1" }}>
              {containerStats.lastMonthLabel}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 36, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
              {loading ? "—" : containerStats.lastMonthContainers}
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#0284C7" }}>
              {containerStats.lastMonthContainers === 1 ? "Container" : "Containers"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 14 }}>
            Dispatched across <strong style={{ color: "#0F172A" }}>{containerStats.lastMonthOrders}</strong>{" "}
            {containerStats.lastMonthOrders === 1 ? "order" : "orders"}
          </div>
        </div>

        {/* 3. Current Month Containers Dispatched */}
        <div style={{ ...cardBase, padding: "20px 22px", borderTop: "4px solid #059669" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Current Month Containers
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: "#ECFDF5", color: "#047857" }}>
              {containerStats.currentMonthLabel}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 36, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
              {loading ? "—" : containerStats.currentMonthContainers}
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#059669" }}>
              {containerStats.currentMonthContainers === 1 ? "Container" : "Containers"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 14 }}>
            Dispatched so far • <strong style={{ color: "#0F172A" }}>{containerStats.currentMonthOrders}</strong>{" "}
            {containerStats.currentMonthOrders === 1 ? "order" : "orders"}
          </div>
        </div>

        {/* 4. Today's Total Manpower */}
        <div style={{ ...cardBase, padding: "20px 22px", borderTop: "4px solid #EA580C" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Today&apos;s Manpower
            </span>
            <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: "#FFF7ED", color: "#C2410C" }}>
              Present
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 12 }}>
            <span style={{ fontSize: 36, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
              {loading ? "—" : manpowerStats.totalPresent}
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "#EA580C" }}>Total Staff</span>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 6, background: "#FFF7ED", color: "#C2410C" }}>
              Labour: {manpowerStats.totalLabour}
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 9px", borderRadius: 6, background: "#EEF2FF", color: "#3730A3" }}>
              Employees: {manpowerStats.totalEmployees}
            </span>
          </div>
        </div>
      </div>

      {/* Row 1: Graphical Productivity & Monthly Container Dispatches */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(460px, 1fr))",
          gap: 20,
          marginBottom: 24,
        }}
      >
        {/* Productivity Trend / Last Day Department Productivity */}
        <div style={{ ...cardBase, padding: "20px 22px" }}>
          <div style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 3px", color: "#0F172A" }}>
              Productivity Overview
            </h2>
            <div style={{ fontSize: 12.5, color: "#64748B" }}>
              {productivityStats.deptBreakdown.length > 0
                ? `Department-wise Target vs Achieved (${productivityStats.dateLabel})`
                : "Recent daily productivity percentage (%)"}
            </div>
          </div>

          <div style={{ width: "100%", height: 270 }}>
            {productivityStats.deptBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productivityStats.deptBreakdown} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="dept" tick={{ fill: "#475569", fontSize: 11.5 }} axisLine={{ stroke: "#CBD5E1" }} tickLine={false} />
                  <YAxis tick={{ fill: "#475569", fontSize: 11.5 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12.5 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="target" name="Target" fill="#CBD5E1" radius={[5, 5, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="achieved" name="Achieved" fill="#4338CA" radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : productivityStats.trend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={productivityStats.trend} margin={{ top: 8, right: 12, left: -10, bottom: 4 }}>
                  <defs>
                    <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4338CA" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#4338CA" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "#475569", fontSize: 11.5 }} />
                  <YAxis unit="%" tick={{ fill: "#475569", fontSize: 11.5 }} />
                  <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12.5 }} />
                  <Area type="monotone" dataKey="productivity" name="Productivity %" stroke="#4338CA" strokeWidth={2.5} fill="url(#prodGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#94A3B8", fontSize: 13.5 }}>
                No DPR productivity entries recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Container Dispatches — Last 6 Months */}
        <div style={{ ...cardBase, padding: "20px 22px" }}>
          <div style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 3px", color: "#0F172A" }}>
              Container Dispatches (Last 6 Months)
            </h2>
            <div style={{ fontSize: 12.5, color: "#64748B" }}>
              Monthly containers ordered vs. dispatched — highlighting {containerStats.lastMonthLabel} &amp; {containerStats.currentMonthLabel}
            </div>
          </div>

          <div style={{ width: "100%", height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={containerStats.sixMonths} margin={{ top: 8, right: 12, left: -10, bottom: 4 }} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#475569", fontSize: 12 }} axisLine={{ stroke: "#CBD5E1" }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "#475569", fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E2E8F0", fontSize: 12.5 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="ordered" name="Ordered Containers" fill="#93C5FD" radius={[5, 5, 0, 0]} maxBarSize={26} />
                <Bar dataKey="dispatched" name="Dispatched Containers" fill="#059669" radius={[5, 5, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Factory Present Manpower — Divided into Labour & Employees */}
      <div style={{ ...cardBase, padding: "22px 24px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
            paddingBottom: 14,
            borderBottom: "1px solid #F1F5F9",
          }}
        >
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 800, margin: "0 0 3px", color: "#0F172A" }}>
              Factory Manpower at Present — Labour &amp; Employees
            </h2>
            <div style={{ fontSize: 13, color: "#64748B" }}>
              Live split from <strong>HR → Manpower Details</strong> ({manpowerStats.labourDateLabel})
            </div>
          </div>

          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ padding: "6px 14px", borderRadius: 10, background: "#FFF7ED", border: "1px solid #FED7AA" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#9A3412" }}>Labour: </span>
              <strong style={{ fontSize: 15, color: "#EA580C" }}>{manpowerStats.totalLabour}</strong>
              <span style={{ fontSize: 11.5, color: "#C2410C", marginLeft: 4 }}>({manpowerStats.labourPct}%)</span>
            </div>
            <div style={{ padding: "6px 14px", borderRadius: 10, background: "#EEF2FF", border: "1px solid #C7D2FE" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: "#3730A3" }}>Employees: </span>
              <strong style={{ fontSize: 15, color: "#4338CA" }}>{manpowerStats.totalEmployees}</strong>
              <span style={{ fontSize: 11.5, color: "#4338CA", marginLeft: 4 }}>({manpowerStats.empPct}%)</span>
            </div>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 22,
            alignItems: "center",
          }}
        >
          {/* Donut Chart: Labour vs Employees */}
          <div style={{ background: "#F8FAFC", borderRadius: 12, padding: "16px 14px", border: "1px solid #E2E8F0" }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#1E293B", marginBottom: 4, textAlign: "center" }}>
              Workforce Split (Total: {manpowerStats.totalPresent})
            </div>
            <div style={{ width: "100%", height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={manpowerStats.splitPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={84}
                    paddingAngle={4}
                  >
                    {manpowerStats.splitPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #E2E8F0", fontSize: 12.5 }} />
                  <Legend wrapperStyle={{ fontSize: 12.5 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Part 1: Labour Breakdown Table with Exact Figures */}
          <div style={{ background: "#FFFBF5", borderRadius: 12, padding: "16px 18px", border: "1px solid #FED7AA" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: "#9A3412" }}>Part 1: Labour</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: "#EA580C" }}>{manpowerStats.totalLabour}</span>
            </div>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1.5px solid #FDBA74" }}>
                  <th style={{ padding: "7px 8px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#9A3412" }}>
                    Category
                  </th>
                  <th style={{ padding: "7px 8px", textAlign: "right", fontSize: 11.5, fontWeight: 700, color: "#9A3412" }}>
                    Count
                  </th>
                  <th style={{ padding: "7px 8px", textAlign: "right", fontSize: 11.5, fontWeight: 700, color: "#9A3412", width: 64 }}>
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {manpowerStats.labourChart.map((row) => {
                  const pct = manpowerStats.totalLabour > 0 ? Math.round((row.count / manpowerStats.totalLabour) * 100) : 0;
                  return (
                    <tr key={row.role} style={{ borderBottom: "1px solid #FFEDD5" }}>
                      <td style={{ padding: "9px 8px", fontWeight: 600, color: "#7C2D12" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ width: 9, height: 9, borderRadius: 99, background: row.color, flexShrink: 0 }} />
                          <span>{row.role}</span>
                        </div>
                        <div style={{ height: 5, background: "#FFEDD5", borderRadius: 99, overflow: "hidden", marginTop: 5 }}>
                          <div style={{ width: `${pct}%`, height: "100%", background: row.color, borderRadius: 99 }} />
                        </div>
                      </td>
                      <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 800, fontSize: 15, color: "#0F172A" }}>
                        {row.count}
                      </td>
                      <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 600, fontSize: 12, color: "#9A3412" }}>
                        {pct}%
                      </td>
                    </tr>
                  );
                })}
                <tr style={{ background: "#FFEDD5" }}>
                  <td style={{ padding: "9px 8px", fontWeight: 800, color: "#7C2D12" }}>Total Labour</td>
                  <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 800, fontSize: 15, color: "#EA580C" }}>
                    {manpowerStats.totalLabour}
                  </td>
                  <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 700, fontSize: 12, color: "#9A3412" }}>
                    100%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Part 2: Employees Breakdown Table with Exact Figures */}
          <div style={{ background: "#F8FAFF", borderRadius: 12, padding: "16px 18px", border: "1px solid #C7D2FE" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: "#312E81" }}>Part 2: Employees</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: "#4338CA" }}>{manpowerStats.totalEmployees}</span>
            </div>
            {manpowerStats.empByDept.length > 0 ? (
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1.5px solid #A5B4FC" }}>
                    <th style={{ padding: "7px 8px", textAlign: "left", fontSize: 11.5, fontWeight: 700, color: "#3730A3" }}>
                      Unit / Shift
                    </th>
                    <th style={{ padding: "7px 8px", textAlign: "right", fontSize: 11.5, fontWeight: 700, color: "#3730A3" }}>
                      Count
                    </th>
                    <th style={{ padding: "7px 8px", textAlign: "right", fontSize: 11.5, fontWeight: 700, color: "#3730A3", width: 64 }}>
                      Share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {manpowerStats.empByDept.map((row) => {
                    const pct = manpowerStats.totalEmployees > 0 ? Math.round((row.count / manpowerStats.totalEmployees) * 100) : 0;
                    return (
                      <tr key={row.dept} style={{ borderBottom: "1px solid #E0E7FF" }}>
                        <td style={{ padding: "9px 8px", fontWeight: 600, color: "#1E1B4B" }}>
                          <div>{row.dept}</div>
                          <div style={{ height: 5, background: "#E0E7FF", borderRadius: 99, overflow: "hidden", marginTop: 5 }}>
                            <div style={{ width: `${pct}%`, height: "100%", background: "#4338CA", borderRadius: 99 }} />
                          </div>
                        </td>
                        <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 800, fontSize: 15, color: "#0F172A" }}>
                          {row.count}
                        </td>
                        <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 600, fontSize: 12, color: "#3730A3" }}>
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: "#E0E7FF" }}>
                    <td style={{ padding: "9px 8px", fontWeight: 800, color: "#1E1B4B" }}>Total Employees</td>
                    <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 800, fontSize: 15, color: "#4338CA" }}>
                      {manpowerStats.totalEmployees}
                    </td>
                    <td style={{ padding: "9px 8px", textAlign: "right", fontWeight: 700, fontSize: 12, color: "#3730A3" }}>
                      100%
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <div style={{ padding: "36px 12px", textAlign: "center", color: "#64748B", fontSize: 13 }}>
                No HR Manpower entry logged yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
