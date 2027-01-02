import React, { useEffect, useMemo, useState } from "react";
import { FactoryListItem, orderInHandApi, OrderInHandRecord } from "../api/orderInHandApi";

interface SkuFlowRow {
  rowKey: string;
  order: OrderInHandRecord;
  item: FactoryListItem;
  itemIndex: number;
}

export default function OrderFlowPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [orderFilter, setOrderFilter] = useState("");
  const [viewingRow, setViewingRow] = useState<SkuFlowRow | null>(null);

  useEffect(() => {
    loadOrders();
  }, []);

  async function loadOrders() {
    try {
      setLoading(true);
      const data = await orderInHandApi.getAll();
      setOrders(data);
    } catch (err) {
      console.error("Failed to load orders:", err);
      alert("Failed to load order flow");
    } finally {
      setLoading(false);
    }
  }

  // Flatten all orders into SKU-wise rows
  const skuRows = useMemo<SkuFlowRow[]>(() => {
    const rows: SkuFlowRow[] = [];
    for (const order of orders) {
      const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];
      items.forEach((item, idx) => {
        rows.push({
          rowKey: `${order.id}__${item.id || idx}`,
          order,
          item,
          itemIndex: idx,
        });
      });
    }
    return rows;
  }, [orders]);

  // Update local state immediately while typing
  const updateLocalSkuField = (
    orderId: string,
    itemIndex: number,
    patch: Partial<FactoryListItem>
  ) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextItems = (o.factoryItems || []).map((it, idx) =>
          idx === itemIndex ? { ...it, ...patch } : it
        );
        return { ...o, factoryItems: nextItems };
      })
    );
  };

  // Persist SKU changes to backend on blur (accepts optional override patch for instant save)
  const saveSkuFields = async (
    orderId: string,
    itemIndex: number,
    overridePatch?: Partial<FactoryListItem>
  ) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;
    const nextItems = (targetOrder.factoryItems || []).map((it, idx) =>
      idx === itemIndex && overridePatch ? { ...it, ...overridePatch } : it
    );
    const rowKey = `${orderId}__${nextItems?.[itemIndex]?.id || itemIndex}`;
    if (overridePatch) {
      updateLocalSkuField(orderId, itemIndex, overridePatch);
    }
    setSavingKey(rowKey);
    try {
      await orderInHandApi.update(orderId, {
        factoryItems: nextItems,
      });
    } catch (err) {
      console.error("Failed to save SKU quantities:", err);
      alert("Failed to save update");
    } finally {
      setSavingKey(null);
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skuRows.filter(({ order, item }) => {
      if (unitFilter && (order.unit || "").toUpperCase() !== unitFilter.toUpperCase()) return false;
      if (orderFilter && order.id !== orderFilter) return false;
      if (!q) return true;
      const haystack = [
        order.factoryList,
        order.orderId,
        order.poNumber,
        order.customerName,
        order.exFactoryDate,
        item.itemCode,
        item.description,
        item.groupRef,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [skuRows, search, unitFilter, orderFilter]);

  const totals = useMemo(() => {
    let qty = 0;
    let cbm = 0;
    let dispatchQty = 0;
    let shutOutQty = 0;
    for (const r of filteredRows) {
      const rowQty = Number(r.item.qty) || 0;
      const rowDispatch = Number(r.item.dispatchQty) || 0;
      const rowShutOut = rowQty - rowDispatch;
      qty += rowQty;
      cbm += Number(r.item.totalCbm) || 0;
      dispatchQty += rowDispatch;
      shutOutQty += rowShutOut;
    }
    return {
      qty,
      cbm: Number(cbm.toFixed(3)),
      dispatchQty,
      shutOutQty,
    };
  }, [filteredRows]);

  const ordersWithItems = useMemo(
    () => orders.filter((o) => Array.isArray(o.factoryItems) && o.factoryItems.length > 0),
    [orders]
  );

  const availablePoNumbers = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.poNumber && o.poNumber.trim()) set.add(o.poNumber.trim());
    });
    return Array.from(set).sort();
  }, [orders]);

  // Find upcoming/newer orders in Order Management containing the same SKU where Shut Out Qty can be shipped
  const getUpcomingShipmentsForRow = (current: SkuFlowRow): SkuFlowRow[] => {
    const curCode = String(current.item.itemCode || "").trim().toLowerCase();
    const curDesc = String(current.item.description || "").trim().toLowerCase();
    if (!curCode && !curDesc) return [];

    const parseDateMs = (d?: string | null) => {
      if (!d) return null;
      const ms = Date.parse(d);
      return Number.isFinite(ms) ? ms : null;
    };
    const curDateMs = parseDateMs(current.order.exFactoryDate);

    return skuRows
      .filter((cand) => {
        if (cand.order.id === current.order.id) return false;
        const candCode = String(cand.item.itemCode || "").trim().toLowerCase();
        const candDesc = String(cand.item.description || "").trim().toLowerCase();
        const skuMatch = curCode
          ? candCode === curCode
          : Boolean(curDesc && candDesc === curDesc);
        if (!skuMatch) return false;

        const candDateMs = parseDateMs(cand.order.exFactoryDate);
        if (curDateMs !== null && candDateMs !== null) {
          return candDateMs >= curDateMs;
        }
        return true;
      })
      .sort((a, b) => {
        const aMs = parseDateMs(a.order.exFactoryDate) ?? Number.MAX_SAFE_INTEGER;
        const bMs = parseDateMs(b.order.exFactoryDate) ?? Number.MAX_SAFE_INTEGER;
        return aMs - bMs;
      });
  };

  return (
    <div style={pageWrapper}>
      <datalist id="order-flow-po-list">
        {availablePoNumbers.map((po) => (
          <option key={po} value={po} />
        ))}
      </datalist>
      <style>{`
        .no-spinner::-webkit-outer-spin-button,
        .no-spinner::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        .no-spinner {
          -moz-appearance: textfield;
          appearance: textfield;
        }
      `}</style>

      {/* Top Bar */}
      <div style={topBar}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em" }}>
            Order Flow
          </h1>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={kpiPill}>
            <span style={kpiLabel}>SKUs</span>
            <strong style={kpiValue}>{filteredRows.length}</strong>
          </div>
          <div style={kpiPill}>
            <span style={kpiLabel}>Total Qty</span>
            <strong style={kpiValue}>{totals.qty}</strong>
          </div>
          <div style={{ ...kpiPill, background: "#eef2ff", borderColor: "#c7d2fe" }}>
            <span style={{ ...kpiLabel, color: "#4338ca" }}>Total CBM</span>
            <strong style={{ ...kpiValue, color: "#312e81" }}>{totals.cbm.toFixed(3)}</strong>
          </div>
          <div style={{ ...kpiPill, background: "#f0fdf4", borderColor: "#bbf7d0" }}>
            <span style={{ ...kpiLabel, color: "#15803d" }}>Dispatch Qty</span>
            <strong style={{ ...kpiValue, color: "#166534" }}>{totals.dispatchQty}</strong>
          </div>
          <div style={{ ...kpiPill, background: "#fef2f2", borderColor: "#fecaca" }}>
            <span style={{ ...kpiLabel, color: "#b91c1c" }}>Shut Out Qty</span>
            <strong style={{ ...kpiValue, color: "#991b1b" }}>{totals.shutOutQty}</strong>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div style={filterBar}>
        <input
          type="text"
          placeholder="Search Factory List No, Order No, Buyer Name, Item Name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={searchInput}
        />

        <select
          value={orderFilter}
          onChange={(e) => setOrderFilter(e.target.value)}
          style={filterSelect}
        >
          <option value="">All Factory Lists / Orders</option>
          {ordersWithItems.map((o) => (
            <option key={o.id} value={o.id}>
              {o.factoryList || o.orderId} {o.poNumber ? `(${o.poNumber})` : ""}
            </option>
          ))}
        </select>

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          style={filterSelect}
        >
          <option value="">All Units</option>
          <option value="LII">LII</option>
          <option value="LIE">LIE</option>
        </select>

        {(search || unitFilter || orderFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setUnitFilter("");
              setOrderFilter("");
            }}
            style={clearBtn}
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* SKU-Wise Order Flow Table */}
      <div style={cardStyle}>
        <div style={{ width: "100%", overflowX: "auto" }}>
          <table data-no-enhance="true" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Factory List Number</th>
                <th style={thStyle}>Order No</th>
                <th style={thStyle}>Buyer Name</th>
                <th style={thStyle}>Ex Factory Date</th>
                <th style={{ ...thStyle, minWidth: 220 }}>Item Name</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Quantity</th>
                <th style={{ ...thStyle, textAlign: "center" }}>CBM</th>
                <th style={{ ...thStyle, textAlign: "center", width: 140 }}>Dispatch Quantity</th>
                <th style={{ ...thStyle, textAlign: "center", width: 140 }}>Shut Out Quantity</th>
                <th style={{ ...thStyle, textAlign: "center", width: 130 }}>Next Shipment</th>
                <th style={{ ...thStyle, textAlign: "center", minWidth: 210 }}>Plan Shut Out (PO No)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: 36, color: "#64748b" }}>
                    Loading order flow...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: "center", padding: 40, color: "#64748b" }}>
                    No SKU items found.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const { rowKey, order, item, itemIndex } = row;
                  const isSaving = savingKey === rowKey;
                  const upcomingMatches = getUpcomingShipmentsForRow(row);
                  const itemName =
                    item.description && item.itemCode
                      ? `${item.itemCode} — ${item.description}`
                      : item.description || item.itemCode || "-";

                  return (
                    <tr
                      key={rowKey}
                      style={{
                        background: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        opacity: isSaving ? 0.65 : 1,
                      }}
                    >
                      <td style={tdStyle}>
                        <span style={flBadge}>{order.factoryList || order.orderId}</span>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 600, color: "#0f172a", whiteSpace: "nowrap" }}>
                        {order.poNumber || "-"}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 500, whiteSpace: "nowrap" }}>
                        {order.customerName || "-"}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                        {order.exFactoryDate || "-"}
                      </td>
                      <td style={{ ...tdStyle, whiteSpace: "pre-wrap", fontSize: 13 }}>
                        {itemName}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>
                        {item.qty ?? 0}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#312e81" }}>
                        {Number(item.totalCbm || 0).toFixed(3)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="no-spinner"
                          onWheel={(e) => e.currentTarget.blur()}
                          placeholder="0"
                          value={item.dispatchQty ?? ""}
                          onChange={(e) => {
                            const val = e.target.value === "" ? null : parseInt(e.target.value, 10);
                            const orderQty = Number(item.qty) || 0;
                            const calcShutOut = orderQty - (val ?? 0);
                            updateLocalSkuField(order.id, itemIndex, {
                              dispatchQty: val,
                              shutOutQty: calcShutOut,
                            });
                          }}
                          onBlur={() => saveSkuFields(order.id, itemIndex)}
                          style={{
                            ...qtyInput,
                            borderColor: "#86efac",
                            background: "#f0fdf4",
                            color: "#166534",
                          }}
                        />
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <div
                          title="Formula: Quantity - Dispatch Quantity"
                          style={{
                            display: "inline-block",
                            minWidth: 72,
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #fca5a5",
                            background: "#fef2f2",
                            color: "#991b1b",
                            fontSize: 13,
                            fontWeight: 700,
                          }}
                        >
                          {(Number(item.qty) || 0) - (Number(item.dispatchQty) || 0)}
                        </div>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => setViewingRow(row)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 7,
                            border: upcomingMatches.length > 0 ? "none" : "1px solid #cbd5e1",
                            background: upcomingMatches.length > 0 ? "#0f766e" : "#ffffff",
                            color: upcomingMatches.length > 0 ? "#ffffff" : "#334155",
                            fontSize: 12.5,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {upcomingMatches.length > 0 ? `View (${upcomingMatches.length})` : "View"}
                        </button>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <input
                          type="text"
                          list="order-flow-po-list"
                          placeholder="Enter PO No for Shut Out"
                          value={item.shutOutPlanPo ?? ""}
                          onChange={(e) =>
                            updateLocalSkuField(order.id, itemIndex, {
                              shutOutPlanPo: e.target.value,
                            })
                          }
                          onBlur={() => saveSkuFields(order.id, itemIndex)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.currentTarget.blur();
                            }
                          }}
                          style={{
                            width: "100%",
                            minWidth: 180,
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: item.shutOutPlanPo?.trim()
                              ? "1px solid #2563eb"
                              : "1px solid #cbd5e1",
                            background: item.shutOutPlanPo?.trim() ? "#eff6ff" : "#ffffff",
                            color: item.shutOutPlanPo?.trim() ? "#1d4ed8" : "#0f172a",
                            fontSize: 12.5,
                            fontWeight: item.shutOutPlanPo?.trim() ? 700 : 500,
                            outline: "none",
                            boxSizing: "border-box",
                          }}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot>
                <tr style={{ background: "#f1f5f9", borderTop: "2px solid #cbd5e1" }}>
                  <td colSpan={5} style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
                    TOTAL
                  </td>
                  <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>
                    {totals.qty}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#312e81" }}>
                    {totals.cbm.toFixed(3)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#166534" }}>
                    {totals.dispatchQty}
                  </td>
                  <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#991b1b" }}>
                    {totals.shutOutQty}
                  </td>
                  <td style={tdStyle} />
                  <td style={tdStyle} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Upcoming Shipments / Shut Out Transfer Modal */}
      {viewingRow && (() => {
        const upcoming = getUpcomingShipmentsForRow(viewingRow);
        const curQty = Number(viewingRow.item.qty) || 0;
        const curDisp = Number(viewingRow.item.dispatchQty) || 0;
        const curShutOut = curQty - curDisp;
        const skuLabel =
          viewingRow.item.itemCode && viewingRow.item.description
            ? `${viewingRow.item.itemCode} — ${viewingRow.item.description}`
            : viewingRow.item.itemCode || viewingRow.item.description || "-";

        return (
          <div
            onClick={() => setViewingRow(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(15, 23, 42, 0.55)",
              zIndex: 1300,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 20,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#ffffff",
                borderRadius: 14,
                width: "100%",
                maxWidth: 940,
                maxHeight: "88vh",
                overflowY: "auto",
                padding: "24px 28px",
                boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  gap: 12,
                  borderBottom: "1px solid #e2e8f0",
                  paddingBottom: 14,
                  marginBottom: 18,
                }}
              >
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: "#0f766e", textTransform: "uppercase" }}>
                    Next Shipment & Shut Out Planning
                  </div>
                  <h2 style={{ margin: "4px 0 0", fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
                    {skuLabel}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingRow(null)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>

              {/* Current Order & Shut Out Summary */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                  gap: 12,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  padding: "14px 16px",
                  marginBottom: 20,
                }}
              >
                <div>
                  <div style={kpiLabel}>Current Factory List</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#1d4ed8", marginTop: 3 }}>
                    {viewingRow.order.factoryList || viewingRow.order.orderId}
                  </div>
                </div>
                <div>
                  <div style={kpiLabel}>Current Order No</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a", marginTop: 3 }}>
                    {viewingRow.order.poNumber || "-"}
                  </div>
                </div>
                <div>
                  <div style={kpiLabel}>Buyer</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a", marginTop: 3 }}>
                    {viewingRow.order.customerName || "-"}
                  </div>
                </div>
                <div>
                  <div style={kpiLabel}>Current Ex-Factory</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a", marginTop: 3 }}>
                    {viewingRow.order.exFactoryDate || "-"}
                  </div>
                </div>
                <div>
                  <div style={kpiLabel}>Dispatched / Order</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: "#166534", marginTop: 3 }}>
                    {curDisp} / {curQty}
                  </div>
                </div>
                <div>
                  <div style={{ ...kpiLabel, color: "#b91c1c" }}>Shut Out Qty</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: "#b91c1c", marginTop: 2 }}>
                    {curShutOut}
                  </div>
                </div>
              </div>

              {/* Upcoming Matching Shipments */}
              <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 10 }}>
                Upcoming Orders for Same SKU ({upcoming.length})
              </div>

              {upcoming.length === 0 ? (
                <div
                  style={{
                    padding: "32px 20px",
                    textAlign: "center",
                    background: "#f8fafc",
                    border: "1px dashed #cbd5e1",
                    borderRadius: 10,
                    color: "#64748b",
                    fontSize: 13.5,
                  }}
                >
                  No newer order found in <strong>Order Management</strong> for SKU{" "}
                  <strong>{viewingRow.item.itemCode || viewingRow.item.description}</strong> after{" "}
                  <strong>{viewingRow.order.exFactoryDate || "this order"}</strong>.
                </div>
              ) : (
                <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: 10 }}>
                  <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                        <th style={thStyle}>Factory List No</th>
                        <th style={thStyle}>Order No</th>
                        <th style={thStyle}>Buyer Name</th>
                        <th style={thStyle}>Ex-Factory Date</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>Unit</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>Order Qty</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>CBM</th>
                        <th style={thStyle}>Shut Out Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcoming.map((u, uIdx) => (
                        <tr
                          key={u.rowKey}
                          style={{
                            borderBottom: "1px solid #f1f5f9",
                            background: uIdx === 0 ? "#f0fdf4" : "#ffffff",
                          }}
                        >
                          <td style={tdStyle}>
                            <span style={flBadge}>{u.order.factoryList || u.order.orderId}</span>
                          </td>
                          <td style={{ ...tdStyle, fontWeight: 700, color: "#0f172a" }}>
                            {u.order.poNumber || "-"}
                          </td>
                          <td style={tdStyle}>{u.order.customerName || "-"}</td>
                          <td style={{ ...tdStyle, fontWeight: 700, color: "#0f766e", whiteSpace: "nowrap" }}>
                            {u.order.exFactoryDate || "-"}
                          </td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>{u.order.unit || "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>
                            {u.item.qty ?? 0}
                          </td>
                          <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#312e81" }}>
                            {Number(u.item.totalCbm || 0).toFixed(3)}
                          </td>
                          <td style={tdStyle}>
                            {curShutOut > 0 ? (
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    display: "inline-block",
                                    padding: "4px 10px",
                                    borderRadius: 999,
                                    background: uIdx === 0 ? "#059669" : "#dcfce7",
                                    color: uIdx === 0 ? "#ffffff" : "#166534",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {uIdx === 0
                                    ? `✓ Next Shipment — Can carry ${curShutOut} Shut Out`
                                    : `Eligible for ${curShutOut} Shut Out`}
                                </span>
                                {u.order.poNumber && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await saveSkuFields(viewingRow.order.id, viewingRow.itemIndex, {
                                        shutOutPlanPo: u.order.poNumber || "",
                                      });
                                      setViewingRow(null);
                                    }}
                                    style={{
                                      padding: "4px 10px",
                                      borderRadius: 6,
                                      border: "none",
                                      background: "#2563eb",
                                      color: "#ffffff",
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    Send in PO {u.order.poNumber}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: 12, color: "#64748b" }}>No Shut Out Pending</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}

const pageWrapper: React.CSSProperties = {
  padding: "20px 24px",
  background: "#f8fafc",
  minHeight: "100vh",
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const topBar: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: "16px 20px",
  marginBottom: 16,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.05)",
};

const kpiPill: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "5px 12px",
  minWidth: 74,
};

const kpiLabel: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  textTransform: "uppercase",
  color: "#64748b",
  letterSpacing: "0.04em",
};

const kpiValue: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  color: "#0f172a",
};

const filterBar: React.CSSProperties = {
  display: "flex",
  gap: 12,
  flexWrap: "wrap",
  alignItems: "center",
  marginBottom: 16,
};

const searchInput: React.CSSProperties = {
  flex: "1 1 320px",
  maxWidth: 460,
  padding: "9px 14px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13.5,
  background: "#ffffff",
  color: "#0f172a",
  outline: "none",
};

const filterSelect: React.CSSProperties = {
  padding: "9px 14px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13.5,
  background: "#ffffff",
  color: "#0f172a",
};

const clearBtn: React.CSSProperties = {
  padding: "9px 14px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  background: "#ffffff",
  color: "#475569",
  cursor: "pointer",
};

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  overflow: "hidden",
};

const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 13,
};

const thStyle: React.CSSProperties = {
  background: "#0f172a",
  color: "#f8fafc",
  fontWeight: 600,
  fontSize: 11,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  padding: "11px 12px",
  textAlign: "left",
  whiteSpace: "nowrap",
  borderRight: "1px solid #1e293b",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 12px",
  verticalAlign: "middle",
  color: "#1e293b",
  borderRight: "1px solid #f1f5f9",
};

const flBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#eef2ff",
  color: "#3730a3",
  border: "1px solid #c7d2fe",
  padding: "3px 8px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 12,
  whiteSpace: "nowrap",
};

const qtyInput: React.CSSProperties = {
  width: 96,
  padding: "6px 8px",
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 700,
  textAlign: "center",
  boxSizing: "border-box",
};
