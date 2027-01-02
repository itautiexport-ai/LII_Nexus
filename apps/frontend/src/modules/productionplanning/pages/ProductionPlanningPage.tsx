import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  orderInHandApi,
  OrderInHandRecord,
} from "../../ordermanagement/api/orderInHandApi";
import {
  downloadProductionFactoryListExcel,
  downloadProductionFactoryListPdf,
  formatPlanningMonthLabel,
  getOrderItemCount,
  SkuWiseOrderViewModal,
} from "./ProductionPlanningOrdersListPage";

export default function ProductionPlanningPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [unitFilter, setUnitFilter] = useState("");

  const [viewingOrder, setViewingOrder] = useState<OrderInHandRecord | null>(null);
  const [openDownloadMenuId, setOpenDownloadMenuId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    const closeMenu = () => setOpenDownloadMenuId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  async function loadOrders() {
    try {
      setLoading(true);
      const data = await orderInHandApi.getAll();
      setOrders(data);
    } catch (err) {
      console.error("Failed to load orders for production planning:", err);
    } finally {
      setLoading(false);
    }
  }

  // Only show orders that have been saved into Production Plan from List of Orders
  const plannedOrders = useMemo(
    () => orders.filter((o) => Boolean(o.planningMonth && o.planningMonth.trim())),
    [orders]
  );

  const availablePlannedMonths = useMemo(() => {
    const set = new Set<string>();
    plannedOrders.forEach((o) => {
      if (o.planningMonth?.trim()) set.add(o.planningMonth.trim());
    });
    return Array.from(set).sort();
  }, [plannedOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plannedOrders.filter((o) => {
      if (monthFilter && (o.planningMonth || "").trim() !== monthFilter) return false;
      if (unitFilter && (o.unit || "").toUpperCase() !== unitFilter.toUpperCase()) return false;
      if (!q) return true;
      const itemText = (o.factoryItems || [])
        .map((it) => `${it.itemCode || ""} ${it.description || ""} ${it.buyerCode || ""}`)
        .join(" ");
      const haystack = [
        o.planningMonth,
        formatPlanningMonthLabel(o.planningMonth),
        o.factoryList,
        o.orderId,
        o.poNumber,
        o.aliasName,
        o.country,
        o.unit,
        o.productionDate,
        o.merchantName,
        itemText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [plannedOrders, search, monthFilter, unitFilter]);

  const summary = useMemo(() => {
    let totalItems = 0;
    let totalQty = 0;
    let totalCbm = 0;
    for (const o of filteredOrders) {
      totalItems += getOrderItemCount(o);
      totalQty += Number(o.totalQty) || 0;
      totalCbm += Number(o.totalCbm) || 0;
    }
    return {
      orders: filteredOrders.length,
      totalItems,
      totalQty,
      totalCbm: Number(totalCbm.toFixed(3)),
    };
  }, [filteredOrders]);

  const handleMoveBackToList = async (order: OrderInHandRecord) => {
    const label = order.factoryList || order.orderId;
    if (
      !confirm(
        `Move "${label}" back to List of Orders (remove from ${formatPlanningMonthLabel(
          order.planningMonth
        )} plan)?`
      )
    ) {
      return;
    }
    try {
      await orderInHandApi.assignPlanningMonth([order.id], null);
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, planningMonth: null } : o))
      );
    } catch (err) {
      console.error("Failed to remove order from plan:", err);
      alert("Failed to remove order from plan.");
    }
  };

  return (
    <div data-no-enhance="true" style={pageWrapper}>
      {/* Top Executive Header Card */}
      <div style={topBar}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={headerIconBox}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#047857" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
              <path d="m9 16 2 2 4-4" />
            </svg>
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.015em" }}>
              Production Plan
            </h1>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
              Month-wise Planned Production Orders
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={kpiCard}>
            <span style={kpiLabel}>Planned Orders</span>
            <strong style={kpiValue}>{summary.orders}</strong>
          </div>
          <div style={kpiCard}>
            <span style={kpiLabel}>Items</span>
            <strong style={kpiValue}>{summary.totalItems}</strong>
          </div>
          <div style={kpiCard}>
            <span style={kpiLabel}>Total Qty</span>
            <strong style={kpiValue}>{summary.totalQty.toLocaleString()}</strong>
          </div>
          <div style={{ ...kpiCard, background: "#eef2ff", borderColor: "#c7d2fe" }}>
            <span style={{ ...kpiLabel, color: "#4338ca" }}>Total CBM</span>
            <strong style={{ ...kpiValue, color: "#312e81" }}>{summary.totalCbm.toFixed(3)}</strong>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div style={cardStyle}>
        {/* Toolbar with Search, Month Filter & Unit Filter */}
        <div style={toolbarBar}>
          <div style={searchBoxWrap}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="text"
              placeholder="Search Factory List No., Order/PO No., Month, Alias, Country, Merchant..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={searchInputField}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <select
              data-no-enhance="true"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              style={filterSelect}
            >
              <option value="">All Planning Months</option>
              {availablePlannedMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatPlanningMonthLabel(ym)}
                </option>
              ))}
            </select>

            <select
              data-no-enhance="true"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              style={filterSelect}
            >
              <option value="">All Units</option>
              <option value="LII">Unit: LII</option>
              <option value="LIE">Unit: LIE</option>
            </select>

            {(search || monthFilter || unitFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setMonthFilter("");
                  setUnitFilter("");
                }}
                style={clearBtn}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div style={{ width: "100%", overflowX: "auto", minHeight: 240 }}>
          <table className="sw-table" data-no-enhance="true">
            <thead>
              <tr>
                <th>Planning Month</th>
                <th>Factory List No.</th>
                <th>Order / PO No.</th>
                <th>Alias Name</th>
                <th>Country Name</th>
                <th style={{ textAlign: "center" }}>Unit</th>
                <th>Production Date</th>
                <th>Merchant</th>
                <th style={{ textAlign: "center" }}>Items</th>
                <th style={{ textAlign: "right" }}>Total Qty</th>
                <th style={{ textAlign: "right" }}>Total CBM</th>
                <th style={{ textAlign: "center" }}>Action</th>
                <th style={{ textAlign: "center", minWidth: 175 }}>Factory</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={13} style={{ textAlign: "center", padding: "44px 20px", color: "#64748b" }}>
                    Loading production plan...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ textAlign: "center", padding: "48px 20px", color: "#64748b" }}>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "#1e293b", marginBottom: 4 }}>
                      No orders scheduled in Production Plan yet
                    </div>
                    <div style={{ fontSize: 13 }}>
                      Select a month and check orders in{" "}
                      <Link to="/admin/production-planning/orders-list" style={{ color: "#4f46e5", fontWeight: 600 }}>
                        List of Orders
                      </Link>{" "}
                      to move them here.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const itemCount = getOrderItemCount(order);
                  const isMenuOpen = openDownloadMenuId === order.id;

                  return (
                    <tr key={order.id}>
                      <td>
                        <span style={monthBadge}>
                          {formatPlanningMonthLabel(order.planningMonth)}
                        </span>
                      </td>
                      <td>
                        <span style={flBadge}>{order.factoryList || order.orderId}</span>
                      </td>
                      <td style={{ fontWeight: 600, color: "#0f172a" }}>
                        {order.poNumber || "-"}
                      </td>
                      <td style={{ color: "#334155" }}>{order.aliasName || "-"}</td>
                      <td style={{ color: "#334155" }}>{order.country || "-"}</td>
                      <td style={{ textAlign: "center" }}>
                        {order.unit ? (
                          <span style={unitBadge}>{order.unit}</span>
                        ) : (
                          <span style={{ color: "#94a3b8" }}>-</span>
                        )}
                      </td>
                      <td style={{ color: "#334155", whiteSpace: "nowrap" }}>
                        {order.productionDate || "-"}
                      </td>
                      <td style={{ fontWeight: 500, color: "#1e293b" }}>
                        {order.merchantName || "-"}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => setViewingOrder(order)}
                          style={itemsPillBtn}
                          title="View SKU-wise order details"
                        >
                          {itemCount} {itemCount === 1 ? "SKU" : "SKUs"}
                        </button>
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: "#0f172a" }}>
                        {(order.totalQty ?? 0).toLocaleString()}
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 700, color: "#3730a3" }}>
                        {Number(order.totalCbm || 0).toFixed(3)}
                      </td>
                      <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                          {/* View SKU-wise Modal */}
                          <button
                            type="button"
                            onClick={() => setViewingOrder(order)}
                            style={viewActionBtn}
                            title="View SKU-wise order details"
                          >
                            <span>View</span>
                          </button>

                          {/* Factory List Download */}
                          <div
                            style={{ position: "relative" }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenDownloadMenuId(isMenuOpen ? null : order.id)
                              }
                              style={factoryListActionBtn}
                            >
                              <span>Factory List ▾</span>
                            </button>

                            {isMenuOpen && (
                              <div style={downloadDropdownMenu}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDownloadMenuId(null);
                                    downloadProductionFactoryListExcel(order);
                                  }}
                                  style={downloadDropdownItem}
                                >
                                  <span style={{ color: "#16a34a", fontWeight: 700 }}>XLS</span>
                                  <span>Download Excel (.xlsx)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDownloadMenuId(null);
                                    downloadProductionFactoryListPdf(order);
                                  }}
                                  style={{
                                    ...downloadDropdownItem,
                                    borderTop: "1px solid #f1f5f9",
                                  }}
                                >
                                  <span style={{ color: "#dc2626", fontWeight: 700 }}>PDF</span>
                                  <span>Download PDF / Print</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Optional Unplan / Return to List of Orders */}
                          <button
                            type="button"
                            onClick={() => handleMoveBackToList(order)}
                            style={unplanBtn}
                            title="Move back to List of Orders"
                          >
                            ↩
                          </button>
                        </div>
                      </td>
                      <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                        {order.productionFactory ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "4px 10px",
                              borderRadius: 6,
                              background: "#F0FDFA",
                              border: "1px solid #99F6E4",
                              color: "#0F766E",
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {order.productionFactory}
                          </span>
                        ) : (
                          <span style={{ color: "#94A3B8" }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View-Only SKU-Wise Modal */}
      {viewingOrder && (
        <SkuWiseOrderViewModal
          order={viewingOrder}
          onClose={() => setViewingOrder(null)}
          onPreviewImage={(url) => setPreviewImage(url)}
        />
      )}

      {/* Full Image Preview Lightbox */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              borderRadius: 12,
              padding: 12,
              position: "relative",
            }}
          >
            <img
              src={previewImage}
              alt="Preview"
              style={{
                maxWidth: "80vw",
                maxHeight: "80vh",
                objectFit: "contain",
                borderRadius: 8,
                display: "block",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Styles ── */
const pageWrapper: React.CSSProperties = {
  padding: "20px 24px 36px",
  background: "#f8fafc",
  minHeight: "100vh",
  fontFamily:
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const topBar: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 14,
  padding: "16px 22px",
  marginBottom: 16,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
};

const headerIconBox: React.CSSProperties = {
  width: 42,
  height: 42,
  borderRadius: 10,
  background: "#ecfdf5",
  border: "1px solid #a7f3d0",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const kpiCard: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  padding: "7px 14px",
  minWidth: 86,
};

const kpiLabel: React.CSSProperties = {
  fontSize: 10.5,
  fontWeight: 600,
  textTransform: "uppercase",
  color: "#64748b",
  letterSpacing: "0.05em",
};

const kpiValue: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 700,
  color: "#0f172a",
  marginTop: 2,
};

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 14,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
  overflow: "visible",
};

const toolbarBar: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  flexWrap: "wrap",
  padding: "14px 18px",
  borderBottom: "1px solid #f1f5f9",
};

const searchBoxWrap: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  flex: "1 1 300px",
  maxWidth: 460,
  height: 38,
  padding: "0 13px",
  background: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: 9,
};

const searchInputField: React.CSSProperties = {
  flex: 1,
  width: "100%",
  border: "none",
  outline: "none",
  background: "transparent",
  fontSize: 13.5,
  color: "#0f172a",
};

const filterSelect: React.CSSProperties = {
  height: 38,
  padding: "0 14px",
  border: "1px solid #e2e8f0",
  borderRadius: 9,
  fontSize: 13.5,
  fontWeight: 500,
  background: "#ffffff",
  color: "#0f172a",
  cursor: "pointer",
  outline: "none",
};

const clearBtn: React.CSSProperties = {
  height: 38,
  padding: "0 14px",
  border: "1px solid #e2e8f0",
  borderRadius: 9,
  fontSize: 13,
  fontWeight: 600,
  background: "#f8fafc",
  color: "#475569",
  cursor: "pointer",
};

const monthBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#ecfdf5",
  color: "#047857",
  border: "1px solid #a7f3d0",
  padding: "4px 10px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 12,
  whiteSpace: "nowrap",
};

const flBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#eef2ff",
  color: "#3730a3",
  border: "1px solid #c7d2fe",
  padding: "4px 10px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 12,
  whiteSpace: "nowrap",
};

const unitBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#f1f5f9",
  color: "#0f172a",
  border: "1px solid #cbd5e1",
  padding: "3px 9px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 11.5,
};

const itemsPillBtn: React.CSSProperties = {
  background: "#eff6ff",
  color: "#1d4ed8",
  border: "1px solid #bfdbfe",
  borderRadius: 999,
  padding: "3px 11px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const viewActionBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  height: 32,
  padding: "0 12px",
  background: "#4f46e5",
  color: "#ffffff",
  border: "1px solid #4338ca",
  borderRadius: 7,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
};

const factoryListActionBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  height: 32,
  padding: "0 12px",
  background: "#ffffff",
  color: "#047857",
  border: "1px solid #a7f3d0",
  borderRadius: 7,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
};

const unplanBtn: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 32,
  height: 32,
  background: "#ffffff",
  color: "#64748b",
  border: "1px solid #e2e8f0",
  borderRadius: 7,
  fontSize: 13.5,
  cursor: "pointer",
};

const downloadDropdownMenu: React.CSSProperties = {
  position: "absolute",
  right: 0,
  top: "calc(100% + 6px)",
  minWidth: 205,
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  boxShadow: "0 12px 28px rgba(15, 23, 42, 0.14)",
  zIndex: 60,
  overflow: "hidden",
};

const downloadDropdownItem: React.CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 14px",
  background: "#ffffff",
  border: "none",
  fontSize: 12.5,
  fontWeight: 600,
  color: "#0f172a",
  textAlign: "left",
  cursor: "pointer",
};
