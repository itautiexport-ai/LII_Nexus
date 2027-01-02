import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  FactoryListItem,
  orderInHandApi,
  OrderInHandRecord,
} from "../../ordermanagement/api/orderInHandApi";

interface BomChiefRow {
  chiefMaterial?: string;
  materialName?: string;
  partName?: string;
  qty?: string | number;
  matReq?: string | number;
  rate?: string | number;
  amount?: string | number;
  finish?: string;
}

interface BomProcessMatRow {
  chiefMaterial?: string;
  materialSubgroup?: string;
  process?: string;
  group?: string;
  name?: string;
  unit?: string;
  sizes?: string;
  qty?: string | number;
  rate?: string | number;
  amount?: string | number;
}

interface BomPackingRow {
  materialSubgroup?: string;
  name?: string;
  size?: string;
  qty?: string | number;
  rate?: string | number;
  amount?: string | number;
}

interface SavedBom {
  id: string;
  productCode: string;
  aliasCode: string;
  category: string;
  pShape: string;
  productName: string;
  buyerSku: string;
  chiefMaterials: BomChiefRow[];
  processes: any[];
  processMaterials: BomProcessMatRow[];
  packingDetails: BomPackingRow[];
}

interface MaterialPlanRow {
  rowKey: string;
  factoryListNo: string;
  orderNo: string;
  buyerName: string;
  planningMonth: string;
  skuCode: string;
  productName: string;
  orderQty: number;
  hasBom: boolean;
  category: "Chief Material" | "Process Material" | "Packing Material" | "No BOM";
  materialName: string;
  spec: string;
  requiredQty: number;
  unit: string;
  estCost: number;
}

interface TotalMaterialSummaryRow {
  key: string;
  category: "Chief Material" | "Process Material" | "Packing Material";
  materialName: string;
  unit: string;
  totalRequiredQty: number;
  totalCost: number;
  orders: string[];
}

function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function norm(v: any): string {
  return String(v || "").trim().toLowerCase();
}

function findMatchingBom(item: FactoryListItem, boms: SavedBom[]): SavedBom | null {
  const itemCode = norm(item.itemCode);
  const buyerCode = norm(item.buyerCode);
  const desc = norm(item.description);

  for (const b of boms) {
    const pCode = norm(b.productCode);
    const aCode = norm(b.aliasCode);
    const bSku = norm(b.buyerSku);
    const pName = norm(b.productName);

    if (itemCode && (itemCode === pCode || itemCode === aCode || itemCode === bSku)) {
      return b;
    }
    if (buyerCode && (buyerCode === bSku || buyerCode === pCode || buyerCode === aCode)) {
      return b;
    }
    if (desc && pName && desc === pName) {
      return b;
    }
  }
  return null;
}

export default function PpicMaterialPlanningPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [boms, setBoms] = useState<SavedBom[]>([]);
  const [loading, setLoading] = useState(true);

  const [monthFilter, setMonthFilter] = useState("");
  const [orderFilter, setOrderFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<
    "All" | "Chief Material" | "Process Material" | "Packing Material"
  >("All");
  const [search, setSearch] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordersData, bomsRes] = await Promise.all([
        orderInHandApi.getAll().catch(() => []),
        axiosInstance.get("/purchase/boms").catch(() => ({ data: { data: [] } })),
      ]);
      setOrders(Array.isArray(ordersData) ? ordersData : []);
      setBoms(Array.isArray(bomsRes.data?.data) ? bomsRes.data.data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Strictly ONLY orders planned in Production Planning
  const plannedOrders = useMemo(
    () => orders.filter((o) => Boolean(o.planningMonth && o.planningMonth.trim())),
    [orders]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    plannedOrders.forEach((o) => {
      if (o.planningMonth?.trim()) set.add(o.planningMonth.trim());
    });
    return Array.from(set).sort();
  }, [plannedOrders]);

  // Single flat list: Planned Order No + Buyer Name + SKU + Required Materials from BOM
  const planRows = useMemo<MaterialPlanRow[]>(() => {
    const q = search.trim().toLowerCase();
    const out: MaterialPlanRow[] = [];

    for (const order of plannedOrders) {
      if (monthFilter && (order.planningMonth || "").trim() !== monthFilter) continue;
      if (orderFilter && order.id !== orderFilter) continue;

      const factoryListNo = order.factoryList || order.orderId;
      const orderNo = order.poNumber || "—";
      const buyerName = order.customerName || "—";
      const planningMonth = (order.planningMonth || "").trim();
      const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];

      items.forEach((item, itemIdx) => {
        const orderQty = num(item.qty);
        const skuCode = item.itemCode || "—";
        const productName = item.description || "—";
        const matchedBom = findMatchingBom(item, boms);

        const pushIfMatches = (row: MaterialPlanRow) => {
          if (categoryFilter !== "All" && row.category !== categoryFilter) return;
          if (q) {
            const hay = [
              row.factoryListNo,
              row.orderNo,
              row.buyerName,
              row.planningMonth,
              row.skuCode,
              row.productName,
              row.materialName,
              row.spec,
            ]
              .join(" ")
              .toLowerCase();
            if (!hay.includes(q)) return;
          }
          out.push(row);
        };

        if (!matchedBom) {
          pushIfMatches({
            rowKey: `${order.id}-${itemIdx}-nobom`,
            factoryListNo,
            orderNo,
            buyerName,
            planningMonth,
            skuCode,
            productName,
            orderQty,
            hasBom: false,
            category: "No BOM",
            materialName: "",
            spec: "",
            requiredQty: 0,
            unit: "—",
            estCost: 0,
          });
          return;
        }

        let addedAny = false;

        (matchedBom.chiefMaterials || []).forEach((r, idx) => {
          const matName = String(r.materialName || "").trim();
          if (!matName) return;
          addedAny = true;
          const perUnit = num(r.matReq) > 0 ? num(r.matReq) : num(r.qty);
          const reqQty = perUnit * orderQty;
          const rate = num(r.rate);
          const cost = rate > 0 ? reqQty * rate : num(r.amount) * orderQty;
          pushIfMatches({
            rowKey: `${order.id}-${itemIdx}-chief-${idx}`,
            factoryListNo,
            orderNo,
            buyerName,
            planningMonth,
            skuCode,
            productName,
            orderQty,
            hasBom: true,
            category: "Chief Material",
            materialName: matName,
            spec: [r.chiefMaterial, r.partName, r.finish].filter(Boolean).join(" • "),
            requiredQty: reqQty,
            unit: num(r.matReq) > 0 ? "CFT/Unit" : "Pcs",
            estCost: cost,
          });
        });

        (matchedBom.processMaterials || []).forEach((r, idx) => {
          const matName = String(r.name || "").trim();
          if (!matName) return;
          addedAny = true;
          const reqQty = num(r.qty) * orderQty;
          const rate = num(r.rate);
          const cost = rate > 0 ? reqQty * rate : num(r.amount) * orderQty;
          pushIfMatches({
            rowKey: `${order.id}-${itemIdx}-proc-${idx}`,
            factoryListNo,
            orderNo,
            buyerName,
            planningMonth,
            skuCode,
            productName,
            orderQty,
            hasBom: true,
            category: "Process Material",
            materialName: matName,
            spec: [r.group || r.materialSubgroup, r.process, r.sizes].filter(Boolean).join(" • "),
            requiredQty: reqQty,
            unit: String(r.unit || "Pcs").trim(),
            estCost: cost,
          });
        });

        (matchedBom.packingDetails || []).forEach((r, idx) => {
          const matName = String(r.name || "").trim();
          if (!matName) return;
          addedAny = true;
          const reqQty = num(r.qty) * orderQty;
          const rate = num(r.rate);
          const cost = rate > 0 ? reqQty * rate : num(r.amount) * orderQty;
          pushIfMatches({
            rowKey: `${order.id}-${itemIdx}-pack-${idx}`,
            factoryListNo,
            orderNo,
            buyerName,
            planningMonth,
            skuCode,
            productName,
            orderQty,
            hasBom: true,
            category: "Packing Material",
            materialName: matName,
            spec: [r.materialSubgroup, r.size].filter(Boolean).join(" • "),
            requiredQty: reqQty,
            unit: "Pcs",
            estCost: cost,
          });
        });

        if (!addedAny) {
          pushIfMatches({
            rowKey: `${order.id}-${itemIdx}-emptybom`,
            factoryListNo,
            orderNo,
            buyerName,
            planningMonth,
            skuCode,
            productName,
            orderQty,
            hasBom: true,
            category: "No BOM",
            materialName: "",
            spec: "",
            requiredQty: 0,
            unit: "—",
            estCost: 0,
          });
        }
      });
    }

    return out;
  }, [plannedOrders, boms, monthFilter, orderFilter, categoryFilter, search]);

  // Consolidated Total Required Material across all filtered planned orders
  const totalMaterialSummary = useMemo<TotalMaterialSummaryRow[]>(() => {
    const map = new Map<string, TotalMaterialSummaryRow>();
    for (const r of planRows) {
      if (r.category === "No BOM" || !r.materialName) continue;
      const key = `${r.category}|${norm(r.materialName)}|${norm(r.unit)}`;
      const orderTag = r.orderNo !== "—" ? `${r.orderNo} (${r.buyerName})` : r.factoryListNo;
      const existing = map.get(key);
      if (existing) {
        existing.totalRequiredQty += r.requiredQty;
        existing.totalCost += r.estCost;
        if (!existing.orders.includes(orderTag)) existing.orders.push(orderTag);
      } else {
        map.set(key, {
          key,
          category: r.category,
          materialName: r.materialName,
          unit: r.unit,
          totalRequiredQty: r.requiredQty,
          totalCost: r.estCost,
          orders: [orderTag],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.category.localeCompare(b.category) || a.materialName.localeCompare(b.materialName)
    );
  }, [planRows]);

  const grandTotalCost = useMemo(
    () => totalMaterialSummary.reduce((s, r) => s + r.totalCost, 0),
    [totalMaterialSummary]
  );

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const orderWiseData = planRows.map((r) => ({
      "Factory List No": r.factoryListNo,
      "Order No": r.orderNo,
      "Buyer Name": r.buyerName,
      "Planning Month": r.planningMonth,
      "SKU Code": r.skuCode,
      "Product Name": r.productName,
      "Order Qty": r.orderQty,
      "Material Category": r.category,
      "Material Name": r.materialName || "BOM Not Created",
      Specification: r.spec,
      "Required Qty": Number(r.requiredQty.toFixed(4)),
      Unit: r.unit,
      "Est. Cost (INR)": Number(r.estCost.toFixed(2)),
    }));
    const summaryData = totalMaterialSummary.map((m) => ({
      Category: m.category,
      "Material Name": m.materialName,
      "Total Required Qty": Number(m.totalRequiredQty.toFixed(4)),
      Unit: m.unit,
      "Total Est. Cost (INR)": Number(m.totalCost.toFixed(2)),
      "Orders Included": m.orders.join(", "),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderWiseData), "Order_Wise_Material_Plan");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryData), "Total_Material_Required");
    XLSX.writeFile(wb, `Material_Planning_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1500,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Production / PPIC / Material Planning
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
            Material Planning
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={handleExportExcel}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "none",
              background: "#10B981",
              color: "#FFFFFF",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ↓ Export Excel
          </button>
          <button
            type="button"
            onClick={loadData}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "12px 16px",
          marginBottom: 18,
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Order No, Buyer, SKU, Material..."
          style={{
            height: 36,
            flex: "1 1 240px",
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            outline: "none",
          }}
        />

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          style={filterSelectStyle}
        >
          <option value="">All Planned Months</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <select
          value={orderFilter}
          onChange={(e) => setOrderFilter(e.target.value)}
          style={filterSelectStyle}
        >
          <option value="">All Planned Orders ({plannedOrders.length})</option>
          {plannedOrders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.poNumber || o.factoryList || o.orderId} — {o.customerName}
            </option>
          ))}
        </select>

        <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
          {(["All", "Chief Material", "Process Material", "Packing Material"] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "#0F766E" : "#CBD5E1"}`,
                  background: active ? "#0F766E" : "#FFFFFF",
                  color: active ? "#FFFFFF" : "#334155",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Order-Wise Material Requirement Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          overflow: "hidden",
          marginBottom: 22,
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1180, fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={thStyle}>Order No</th>
                <th style={thStyle}>Factory List</th>
                <th style={thStyle}>Buyer Name</th>
                <th style={thStyle}>SKU / Product</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Order Qty</th>
                <th style={thStyle}>Category</th>
                <th style={thStyle}>Material Required</th>
                <th style={thStyle}>Spec / Part</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Required Qty</th>
                <th style={thStyle}>Unit</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Est. Cost (₹)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    Loading material plan...
                  </td>
                </tr>
              ) : planRows.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    No planned orders found from Production Planning.
                  </td>
                </tr>
              ) : (
                planRows.map((r) => (
                  <tr key={r.rowKey} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                      {r.orderNo}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                      <span
                        style={{
                          background: "#EFF6FF",
                          color: "#1D4ED8",
                          padding: "3px 8px",
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 700,
                        }}
                      >
                        {r.factoryListNo}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{r.buyerName}</td>
                    <td style={tdStyle}>
                      <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#0F766E" }}>
                        {r.skuCode}
                      </span>{" "}
                      — {r.productName}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 800 }}>{r.orderQty}</td>
                    <td style={tdStyle}>
                      {r.category === "No BOM" ? (
                        <span
                          style={{
                            background: "#FEF2F2",
                            color: "#B91C1C",
                            border: "1px solid #FECACA",
                            padding: "3px 9px",
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                          }}
                        >
                          BOM Pending
                        </span>
                      ) : (
                        <span
                          style={{
                            padding: "3px 8px",
                            borderRadius: 6,
                            fontSize: 11.5,
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                            background:
                              r.category === "Chief Material"
                                ? "#EFF6FF"
                                : r.category === "Process Material"
                                  ? "#FFFBEB"
                                  : "#F5F3FF",
                            color:
                              r.category === "Chief Material"
                                ? "#1D4ED8"
                                : r.category === "Process Material"
                                  ? "#B45309"
                                  : "#6D28D9",
                          }}
                        >
                          {r.category}
                        </span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>
                      {r.materialName || (
                        <span style={{ color: "#B91C1C", fontWeight: 600, fontSize: 12.5 }}>
                          Material planning pending — BOM not created yet
                        </span>
                      )}
                    </td>
                    <td style={{ ...tdStyle, color: "#475569", fontSize: 12.5 }}>{r.spec || "—"}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                      {r.hasBom && r.materialName ? r.requiredQty.toFixed(4) : "—"}
                    </td>
                    <td style={tdStyle}>{r.unit}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
                      {r.hasBom && r.materialName
                        ? `₹${r.estCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Total Consolidated Material Required to Fulfill Production Plan */}
      {totalMaterialSummary.length > 0 && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div
            style={{
              padding: "13px 18px",
              borderBottom: "1px solid #E2E8F0",
              background: "#F0FDFA",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <span style={{ fontSize: 14.5, fontWeight: 800, color: "#0F766E" }}>
              Total Material Required ({totalMaterialSummary.length})
            </span>
            <span style={{ fontSize: 14, fontWeight: 800, color: "#0F172A" }}>
              Grand Total Est. Cost: ₹{grandTotalCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Category</th>
                  <th style={thStyle}>Material Name</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Total Required Qty</th>
                  <th style={thStyle}>Unit</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Total Cost (₹)</th>
                  <th style={thStyle}>Planned Orders & Buyers</th>
                </tr>
              </thead>
              <tbody>
                {totalMaterialSummary.map((m) => (
                  <tr key={m.key} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>{m.category}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>{m.materialName}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#0F766E" }}>
                      {m.totalRequiredQty.toFixed(4)}
                    </td>
                    <td style={tdStyle}>{m.unit}</td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
                      ₹{m.totalCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td style={{ ...tdStyle, fontSize: 12, color: "#475569" }}>
                      {m.orders.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const filterSelectStyle: React.CSSProperties = {
  height: 36,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  background: "#FFFFFF",
  color: "#0F172A",
  outline: "none",
};

const thStyle: React.CSSProperties = {
  padding: "11px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "middle",
};
