import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { orderInHandApi, OrderInHandRecord } from "../../ordermanagement/api/orderInHandApi";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CBM_PER_40HC = 68;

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

function parseOrderDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // Support dd.mm.yyyy or dd/mm/yyyy
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export default function ShippingDispatchDashboardPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    orderInHandApi
      .getAll()
      .then((list) => {
        if (!mounted) return;
        const rows = Array.isArray(list) ? list : [];
        setOrders(rows);
        // Default to latest year present in orders if current year has no orders
        const years = new Set<number>();
        rows.forEach((o) => {
          const d = parseOrderDate(o.orderDate || o.createdAt);
          if (d) years.add(d.getFullYear());
        });
        if (years.size > 0 && !years.has(currentYear)) {
          setSelectedYear(Math.max(...Array.from(years)));
        }
      })
      .catch(() => {
        if (mounted) setOrders([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [currentYear]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear]);
    orders.forEach((o) => {
      const d1 = parseOrderDate(o.orderDate || o.createdAt);
      if (d1) set.add(d1.getFullYear());
      const d2 = parseOrderDate(o.expectedDispatchDate);
      if (d2) set.add(d2.getFullYear());
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [orders, currentYear]);

  const summary = useMemo(() => {
    let totalContainers = 0;
    let dispatchedContainers = 0;
    let dispatchedOrders = 0;
    let totalCbm = 0;

    orders.forEach((o) => {
      const containers = getOrderContainers(o);
      totalContainers += containers;
      totalCbm += Number(o.totalCbm || 0);
      if (isOrderDispatched(o)) {
        dispatchedContainers += containers;
        dispatchedOrders += 1;
      }
    });

    return {
      totalOrders: orders.length,
      totalContainers,
      dispatchedOrders,
      dispatchedContainers,
      pendingContainers: Math.max(0, totalContainers - dispatchedContainers),
      totalCbm,
    };
  }, [orders]);

  const monthlyData = useMemo(() => {
    const buckets = MONTHS.map((month) => ({
      month,
      orderContainers: 0,
      dispatchContainers: 0,
      orderCount: 0,
      dispatchCount: 0,
    }));

    orders.forEach((o) => {
      const containers = getOrderContainers(o);
      const orderDt = parseOrderDate(o.orderDate || o.createdAt);
      if (orderDt && orderDt.getFullYear() === selectedYear) {
        const m = orderDt.getMonth();
        buckets[m].orderContainers += containers;
        buckets[m].orderCount += 1;
      }

      if (isOrderDispatched(o)) {
        const dispDt = parseOrderDate(o.expectedDispatchDate || o.updatedAt || o.orderDate || o.createdAt);
        if (dispDt && dispDt.getFullYear() === selectedYear) {
          const m = dispDt.getMonth();
          buckets[m].dispatchContainers += containers;
          buckets[m].dispatchCount += 1;
        }
      }
    });

    return buckets;
  }, [orders, selectedYear]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "28px 40px 60px",
        maxWidth: 1240,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#64748B", marginBottom: 6 }}>
          Shipping &amp; Dispatch <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
          <span style={{ color: "#0F172A", fontWeight: 500 }}>Dashboard</span>
        </div>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: "#0F172A", margin: "0 0 6px", letterSpacing: "-0.02em" }}>
          Shipping &amp; Dispatch
        </h1>
        <p style={{ color: "#64748B", fontSize: 14.5, margin: 0 }}>
          Overview of total container orders till date, dispatches, and month-wise performance.
        </p>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: 20,
          marginBottom: 26,
        }}
      >
        {/* Total Order Till Date (Containers) */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: "22px 24px",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Total Order Till Date
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
              <span style={{ fontSize: 38, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
                {loading ? "—" : summary.totalContainers}
              </span>
              <span style={{ fontSize: 15, fontWeight: 600, color: "#4338CA" }}>
                {summary.totalContainers === 1 ? "Container" : "Containers"}
              </span>
            </div>
            <div style={{ fontSize: 13, color: "#64748B", marginTop: 10 }}>
              {loading
                ? "Loading..."
                : `${summary.totalOrders} Total ${summary.totalOrders === 1 ? "Order" : "Orders"}${
                    summary.totalCbm > 0 ? ` • ${summary.totalCbm.toFixed(1)} CBM` : ""
                  }`}
            </div>
          </div>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: "#EEF2FF",
              color: "#4338CA",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="7" width="20" height="13" rx="1.5" />
              <line x1="7" y1="7" x2="7" y2="20" />
              <line x1="12" y1="7" x2="12" y2="20" />
              <line x1="17" y1="7" x2="17" y2="20" />
              <path d="M6 7V4h12v3" />
            </svg>
          </div>
        </div>

        {/* Total Dispatch */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: "22px 24px",
            boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Total Dispatch
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 10 }}>
              <span style={{ fontSize: 38, fontWeight: 800, color: "#0F172A", lineHeight: 1 }}>
                {loading ? "—" : summary.dispatchedContainers}
              </span>
              <span style={{ fontSize: 15, fontWeight: 600, color: "#059669" }}>
                {summary.dispatchedContainers === 1 ? "Container" : "Containers"}
              </span>
            </div>
            <div style={{ fontSize: 13, color: "#64748B", marginTop: 10 }}>
              {loading
                ? "Loading..."
                : `${summary.dispatchedOrders} Dispatched ${summary.dispatchedOrders === 1 ? "Order" : "Orders"} • ${summary.pendingContainers} In Process`}
            </div>
          </div>
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              background: "#ECFDF5",
              color: "#059669",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 20h20" />
              <path d="M4 16l2-6h12l2 6" />
              <path d="M12 4v6" />
              <path d="M9 7h6" />
            </svg>
          </div>
        </div>
      </div>

      {/* Month-Wise Graph */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "22px 24px",
          boxShadow: "0 2px 6px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 20,
          }}
        >
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 4px", color: "#0F172A" }}>
              Month-Wise Container Orders &amp; Dispatch
            </h2>
            <div style={{ fontSize: 13, color: "#64748B" }}>
              Monthly comparison of total ordered containers vs. dispatched containers ({selectedYear})
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="sd-year-select" style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
              Year:
            </label>
            <select
              id="sd-year-select"
              data-no-enhance="true"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              style={{
                height: 36,
                padding: "0 12px",
                border: "1px solid #CBD5E1",
                borderRadius: 8,
                background: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 600,
                color: "#0F172A",
                cursor: "pointer",
                outline: "none",
              }}
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ height: 340, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748B" }}>
            Loading chart data...
          </div>
        ) : (
          <div style={{ width: "100%", height: 350 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: "#475569", fontSize: 12.5 }} axisLine={{ stroke: "#CBD5E1" }} tickLine={false} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#475569", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "#F8FAFC" }}
                  contentStyle={{
                    background: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: 10,
                    boxShadow: "0 8px 20px rgba(15, 23, 42, 0.1)",
                    fontSize: 13,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 13, paddingTop: 10 }} />
                <Bar
                  dataKey="orderContainers"
                  name="Total Orders (Containers)"
                  fill="#4338CA"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="dispatchContainers"
                  name="Total Dispatch (Containers)"
                  fill="#059669"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
