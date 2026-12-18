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

  // Persist SKU changes to backend on blur
  const saveSkuFields = async (orderId: string, itemIndex: number) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) return;
    const rowKey = `${orderId}__${targetOrder.factoryItems?.[itemIndex]?.id || itemIndex}`;
    setSavingKey(rowKey);
    try {
      await orderInHandApi.update(orderId, {
        factoryItems: targetOrder.factoryItems || [],
      });
    } catch (err) {
      console.error("Failed to save SKU quantities:", err);
      alert("Failed to save quantity update");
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

  return (
    <div style={pageWrapper}>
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
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: 36, color: "#64748b" }}>
                    Loading order flow...
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: 40, color: "#64748b" }}>
                    No SKU items found.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ rowKey, order, item, itemIndex }, idx) => {
                  const isSaving = savingKey === rowKey;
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
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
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
