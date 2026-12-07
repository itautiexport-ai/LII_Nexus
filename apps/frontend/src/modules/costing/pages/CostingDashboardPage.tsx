import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { costingApi, CostEstimation } from "../api/costingApi";

type Dashboard = Awaited<ReturnType<typeof costingApi.getDashboardMetrics>>;
type StatusFilter = "ALL" | CostEstimation["status"];

export default function CostingDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try { setData(await costingApi.getDashboardMetrics()); }
    catch { setError("Unable to load costing sheets. Please retry."); }
    finally { setLoading(false); }
  };
  useEffect(() => { loadDashboard(); }, []);

  const sheets = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data?.costing_sheets || []).filter(sheet =>
      (status === "ALL" || sheet.status === status) &&
      (!term || [sheet.estimation_number, sheet.product_name, sheet.title,
        sheet.product_code, sheet.client_name, sheet.merchant_name, sheet.bunch_code]
        .some(value => value?.toLowerCase().includes(term)))
    );
  }, [data, status, search]);
  const pages = Math.max(1, Math.ceil(sheets.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = sheets.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const metrics = data?.sheet_metrics;
  const cards: Array<{ label: string; count: number; filter: StatusFilter; color: string }> = [
    { label: "Total Costing Sheets", count: metrics?.total || 0, filter: "ALL", color: "#0f172a" },
    { label: "Draft", count: metrics?.draft || 0, filter: "Draft", color: "#475569" },
    { label: "Pending Approval", count: metrics?.in_review || 0, filter: "In Review", color: "#b45309" },
    { label: "Approved", count: metrics?.approved || 0, filter: "Approved", color: "#15803d" },
    { label: "Rejected", count: metrics?.rejected || 0, filter: "Rejected", color: "#b91c1c" },
  ];
  const selectStatus = (value: StatusFilter) => { setStatus(value); setPage(1); };
  const cell: React.CSSProperties = { padding: "12px 14px", textAlign: "left", borderBottom: "1px solid #e2e8f0" };

  return (
    <div style={{ padding: "24px clamp(12px, 3vw, 32px)", maxWidth: 1600, margin: "0 auto", color: "#1f2937" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", marginBottom: 20 }}>
        <h1 style={{ fontSize: 24, margin: 0 }}>Costing & Estimation Dashboard</h1>
        <button type="button" disabled={loading} onClick={loadDashboard}>Refresh</button>
      </div>
      {error && <div role="alert" style={{ color: "#b91c1c", marginBottom: 16 }}>{error}</div>}
      {loading && <p role="status">Loading costing sheets…</p>}
      {data && <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 12 }}>
          {cards.map(card => <button type="button" key={card.label} onClick={() => selectStatus(card.filter)} aria-pressed={status === card.filter}
            style={{ textAlign: "left", background: "white", border: `1px solid ${status === card.filter ? "#2563eb" : "#e2e8f0"}`, borderRadius: 8, padding: 18, color: card.color, cursor: "pointer" }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 600 }}>{card.label}</span>
            <strong style={{ display: "block", fontSize: 32, marginTop: 8 }}>{card.count}</strong>
          </button>)}
        </div>
        <p style={{ color: "#64748b", fontSize: 13, marginBottom: 20 }}>
          {metrics?.standalone || 0} standalone sheets · {metrics?.linked || 0} request-linked sheets.
          Each saved sheet is counted once, including older sheets.
        </p>
        <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", padding: 14, borderRadius: 8, marginBottom: 20 }}>
          <strong>Product requests: {data.metrics.total_requests}</strong>
          <span> · {data.metrics.total_bunches} request bunches · {data.requests_without_sheet.length} requests without a saved sheet</span>
          <button type="button" style={{ marginLeft: 12 }} onClick={() => navigate("/admin/costing/requests/products")}>View product requests</button>
        </div>
        <section aria-label="All saved costing sheets" style={{ background: "white", border: "1px solid #e2e8f0", borderRadius: 8, padding: 16 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
            <h2 style={{ fontSize: 18, margin: 0 }}>Saved Costing Sheets</h2>
            <input aria-label="Search costing sheets" placeholder="Search sheet, product, code, buyer or merchant…" value={search}
              onChange={event => { setSearch(event.target.value); setPage(1); }} style={{ flex: "1 1 250px", minWidth: 0, padding: 8 }} />
            <select aria-label="Filter costing status" value={status} onChange={event => selectStatus(event.target.value as StatusFilter)}>
              <option value="ALL">All statuses</option>
              {["Draft", "In Review", "Approved", "Rejected"].map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 850 }}>
              <thead><tr style={{ background: "#f1f5f9" }}>{["Costing Sheet", "Product", "Product Code", "Buyer / Client", "Merchant", "Source", "Status", "Action"].map(label => <th key={label} style={cell}>{label}</th>)}</tr></thead>
              <tbody>{visible.map(sheet => <tr key={sheet.id}>
                <td style={cell}>{sheet.estimation_number}</td>
                <td style={cell}>{sheet.product_name || sheet.title}</td>
                <td style={cell}>{sheet.product_code || "—"}</td>
                <td style={cell}>{sheet.client_name || "—"}</td>
                <td style={cell}>{sheet.merchant_name || "—"}</td>
                <td style={cell}>{sheet.request_item_id ? "Request-linked" : "Standalone"}</td>
                <td style={cell}>{sheet.status}</td>
                <td style={cell}><button type="button" onClick={() => navigate(`/admin/costing/detail/${sheet.id}`)}>View</button></td>
              </tr>)}</tbody>
            </table>
          </div>
          {!sheets.length && <p>No costing sheets match these filters.</p>}
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", marginTop: 16 }}>
            <span>{sheets.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, sheets.length)}` : "0"} of {sheets.length} sheets</span>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
              <span>Page {currentPage} of {pages}</span>
              <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button>
            </div>
          </div>
        </section>
      </>}
    </div>
  );
}
