import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  buildImsLedger,
  computeMonthlyRollingDays,
  DailyStockSnapshot,
  fetchAllImsRawData,
  formatImsQty,
  getZoneStyle,
  ImsLedgerItem,
  ImsStockZone,
} from "../utils/imsEngine";

function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function InventoryStockListPage() {
  const [rawData, setRawData] = useState<{
    purchaseItems: any[];
    inwards: any[];
    issues: any[];
    purchaseOrders: any[];
  }>({ purchaseItems: [], inwards: [], issues: [], purchaseOrders: [] });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [subGroupFilter, setSubGroupFilter] = useState("");
  const [storeFilter, setStoreFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState<"" | ImsStockZone>("");
  const [viewMode, setViewMode] = useState<"ims" | "daily" | "grouped">("ims");
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());

  // Modals
  const [historyItem, setHistoryItem] = useState<ImsLedgerItem | null>(null);
  const [dayDrill, setDayDrill] = useState<{
    item: ImsLedgerItem;
    day: DailyStockSnapshot;
  } | null>(null);
  const [editingImsItem, setEditingImsItem] = useState<ImsLedgerItem | null>(null);
  const [imsForm, setImsForm] = useState({
    openingStock: "0",
    avgDailyConsumption: "0",
    leadTimeDays: "7",
    safetyFactor: "1",
    bookedQty: "0",
    standardOrderQty: "",
  });
  const [savingIms, setSavingIms] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const fetched = await fetchAllImsRawData();
      setRawData(fetched);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const stockItems = useMemo(() => buildImsLedger(rawData), [rawData]);

  const groupOptions = useMemo(() => {
    const set = new Set<string>();
    stockItems.forEach((s) => set.add(s.groupName));
    return Array.from(set).sort();
  }, [stockItems]);

  const subGroupOptions = useMemo(() => {
    const set = new Set<string>();
    stockItems
      .filter((s) => !groupFilter || s.groupName === groupFilter)
      .forEach((s) => set.add(s.subGroupName));
    return Array.from(set).sort();
  }, [stockItems, groupFilter]);

  const storeOptions = useMemo(() => {
    const set = new Set<string>();
    stockItems.forEach((s) => {
      if (s.storeLocation) set.add(s.storeLocation);
    });
    return Array.from(set).sort();
  }, [stockItems]);

  const zoneCounts = useMemo(() => {
    const counts = { red: 0, yellow: 0, green: 0, purple: 0, forIndent: 0 };
    for (const it of stockItems) {
      counts[it.zone] += 1;
      if (it.maxLevel > 0 && it.availableBaseQty < it.maxLevel) {
        counts.forIndent += 1;
      }
    }
    return counts;
  }, [stockItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockItems.filter((it) => {
      if (groupFilter && it.groupName !== groupFilter) return false;
      if (subGroupFilter && it.subGroupName !== subGroupFilter) return false;
      if (storeFilter && it.storeLocation !== storeFilter) return false;
      if (zoneFilter && it.zone !== zoneFilter) return false;
      if (!q) return true;
      return [
        it.itemCode,
        it.materialName,
        it.description,
        it.groupName,
        it.subGroupName,
        it.storeLocation,
        it.rackAlmirah,
        it.baseUnit,
      ]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [stockItems, search, groupFilter, subGroupFilter, storeFilter, zoneFilter]);

  const groupedTree = useMemo(() => {
    const tree: Record<string, Record<string, ImsLedgerItem[]>> = {};
    for (const it of filtered) {
      if (!tree[it.groupName]) tree[it.groupName] = {};
      if (!tree[it.groupName][it.subGroupName]) tree[it.groupName][it.subGroupName] = [];
      tree[it.groupName][it.subGroupName].push(it);
    }
    return tree;
  }, [filtered]);

  const monthlyMatrix = useMemo(() => {
    if (viewMode !== "daily") return [];
    return filtered.map((item) => ({
      item,
      ...computeMonthlyRollingDays(item, selectedMonth),
    }));
  }, [filtered, selectedMonth, viewMode]);

  const daysHeader = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split("-");
    const count = new Date(Number(yStr) || 2027, Number(mStr) || 1, 0).getDate();
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [selectedMonth]);

  const openEditImsModal = (it: ImsLedgerItem) => {
    if (!it.itemId) {
      alert("Create this item in Purchase → Item Creation first to configure IMS levels.");
      return;
    }
    setEditingImsItem(it);
    setImsForm({
      openingStock: String(it.openingStock),
      avgDailyConsumption: String(it.avgDailyConsumption),
      leadTimeDays: String(it.leadTimeDays),
      safetyFactor: String(it.safetyFactor),
      bookedQty: String(it.bookedQty),
      standardOrderQty: it.standardOrderQty !== null ? String(it.standardOrderQty) : "",
    });
  };

  const handleSaveImsParams = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingImsItem?.itemId) return;
    setSavingIms(true);
    try {
      await axiosInstance.patch(
        `/purchase/items/${encodeURIComponent(editingImsItem.itemId)}/ims-params`,
        {
          openingStock: Number(imsForm.openingStock) || 0,
          avgDailyConsumption: Number(imsForm.avgDailyConsumption) || 0,
          leadTimeDays: Number(imsForm.leadTimeDays) || 7,
          safetyFactor: Number(imsForm.safetyFactor) || 1,
          bookedQty: Number(imsForm.bookedQty) || 0,
          standardOrderQty:
            imsForm.standardOrderQty !== "" ? Number(imsForm.standardOrderQty) : null,
        }
      );
      showToast(`Updated IMS parameters for ${editingImsItem.materialName}`);
      setEditingImsItem(null);
      await loadData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to update IMS parameters.");
    } finally {
      setSavingIms(false);
    }
  };

  const handleExportExcel = () => {
    const rows = filtered.map((it) => ({
      "Item Code": it.itemCode || "",
      Description: it.materialName,
      "Group / Sub-Group": `${it.groupName} / ${it.subGroupName}`,
      "Avg Daily Consumption": it.avgDailyConsumption,
      Unit: it.baseUnit,
      "Lead Time (Days)": it.leadTimeDays,
      "Safety Factor": it.safetyFactor,
      "Opening Stock": it.openingStock,
      "In Stock": Number(it.totalInQty.toFixed(3)),
      "Out Stock": Number(it.totalOutQty.toFixed(3)),
      "MAX Level": it.maxLevel,
      Booked: it.bookedQty,
      "Ordered (Approved PO)": it.orderedQty,
      Available: it.availableBaseQty,
      Status: getZoneStyle(it.zone).label,
      Rate: it.unitPrice,
      "Order Quantity": it.standardOrderQty ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "IMS_Stock");
    XLSX.writeFile(wb, `IMS_Inventory_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const renderGroupedSubTable = (list: ImsLedgerItem[]) => (
    <div style={{ overflowX: "auto" }}>
      <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
            <th style={thStyle}>Item Code</th>
            <th style={thStyle}>Description</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Opening</th>
            <th style={{ ...thStyle, textAlign: "right" }}>+ In</th>
            <th style={{ ...thStyle, textAlign: "right" }}>- Out</th>
            <th style={{ ...thStyle, textAlign: "right" }}>MAX Level</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Available</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {list.map((it) => {
            const z = getZoneStyle(it.zone);
            return (
              <tr key={it.key} style={{ borderBottom: "1px solid #F1F5F9" }}>
                <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>
                  {it.itemCode || "—"}
                </td>
                <td style={{ ...tdStyle, fontWeight: 700 }}>{it.materialName}</td>
                <td style={{ ...tdStyle, textAlign: "right" }}>{formatImsQty(it.openingStock)}</td>
                <td style={{ ...tdStyle, textAlign: "right", color: "#059669", fontWeight: 700 }}>
                  +{formatImsQty(it.totalInQty)}
                </td>
                <td style={{ ...tdStyle, textAlign: "right", color: "#DC2626", fontWeight: 700 }}>
                  -{formatImsQty(it.totalOutQty)}
                </td>
                <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
                  {formatImsQty(it.maxLevel)}
                </td>
                <td style={{ ...tdStyle, textAlign: "right" }}>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "3px 10px",
                      borderRadius: 6,
                      background: z.bg,
                      border: `1px solid ${z.border}`,
                      color: z.text,
                      fontWeight: 800,
                    }}
                  >
                    {formatImsQty(it.availableBaseQty)} {it.baseUnit}
                  </span>
                </td>
                <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                  <button type="button" onClick={() => openEditImsModal(it)} style={miniBtnStyle}>
                    IMS Setup
                  </button>{" "}
                  <button type="button" onClick={() => setHistoryItem(it)} style={miniBtnStyle}>
                    Ledger
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 26px 60px",
        maxWidth: 1620,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1300,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.22)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Inventory / Inventory Management Sheet (IMS)
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0F172A" }}>
            Inventory Management Sheet ({filtered.length})
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Link
            to="/admin/store/material-issue"
            style={{
              padding: "7px 13px",
              borderRadius: 8,
              border: "1px solid #0F766E",
              background: "#F0FDFA",
              color: "#0F766E",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            + Material Issue (Out)
          </Link>
          <Link
            to="/admin/inventory/for-indent"
            style={{
              padding: "7px 13px",
              borderRadius: 8,
              border: "1px solid #DC2626",
              background: "#FEF2F2",
              color: "#B91C1C",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            For Indent ({zoneCounts.forIndent})
          </Link>
          <Link
            to="/admin/inventory/debit-note"
            style={{
              padding: "7px 13px",
              borderRadius: 8,
              border: "1px solid #1D4ED8",
              background: "#EFF6FF",
              color: "#1D4ED8",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Debit Notes
          </Link>

          <div style={{ display: "inline-flex", background: "#F1F5F9", padding: 3, borderRadius: 8 }}>
            <button
              type="button"
              onClick={() => setViewMode("ims")}
              style={tabBtnStyle(viewMode === "ims")}
            >
              IMS Sheet
            </button>
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              style={tabBtnStyle(viewMode === "daily")}
            >
              Daily 1–31 Matrix
            </button>
            <button
              type="button"
              onClick={() => setViewMode("grouped")}
              style={tabBtnStyle(viewMode === "grouped")}
            >
              Grouped View
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            style={{
              height: 34,
              padding: "0 13px",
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
              height: 34,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* IMS Color Legend & Interactive Filter Bar (Exact Google Sheet Row 1) */}
      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        {(
          [
            {
              zone: "green" as ImsStockZone,
              title: "Normal Stock (66–100% MAX)",
              count: zoneCounts.green,
            },
            {
              zone: "yellow" as ImsStockZone,
              title: "66–33% Stock (Reorder Zone)",
              count: zoneCounts.yellow,
            },
            {
              zone: "red" as ImsStockZone,
              title: "Below 33% Stock (Critical)",
              count: zoneCounts.red,
            },
            {
              zone: "purple" as ImsStockZone,
              title: "Above MAX Level (Surplus)",
              count: zoneCounts.purple,
            },
          ] as const
        ).map((b) => {
          const z = getZoneStyle(b.zone);
          const active = zoneFilter === b.zone;
          return (
            <button
              key={b.zone}
              type="button"
              onClick={() => setZoneFilter(active ? "" : b.zone)}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                border: active ? `2px solid ${z.text}` : `1px solid ${z.border}`,
                background: z.bg,
                color: z.text,
                fontSize: 12,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              {b.title}: {b.count}
            </button>
          );
        })}
        {zoneFilter && (
          <button
            type="button"
            onClick={() => setZoneFilter("")}
            style={{
              padding: "7px 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Reset Zone Filter
          </button>
        )}
      </div>

      {/* Filters Row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "11px 14px",
          marginBottom: 16,
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Item Code, Description, Group, Store..."
          style={{
            height: 35,
            flex: "1 1 240px",
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            outline: "none",
          }}
        />

        <select
          value={groupFilter}
          onChange={(e) => {
            setGroupFilter(e.target.value);
            setSubGroupFilter("");
          }}
          style={filterSelectStyle}
        >
          <option value="">All Groups ({groupOptions.length})</option>
          {groupOptions.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <select
          value={subGroupFilter}
          onChange={(e) => setSubGroupFilter(e.target.value)}
          style={filterSelectStyle}
        >
          <option value="">All Sub Groups ({subGroupOptions.length})</option>
          {subGroupOptions.map((sg) => (
            <option key={sg} value={sg}>
              {sg}
            </option>
          ))}
        </select>

        {storeOptions.length > 0 && (
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            style={filterSelectStyle}
          >
            <option value="">All Stores</option>
            {storeOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        )}

        {viewMode === "daily" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#334155" }}>Month:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentYearMonth())}
              style={{ ...filterSelectStyle, fontWeight: 700 }}
            />
          </div>
        )}
      </div>

      {/* Main Content */}
      {loading ? (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: 48,
            textAlign: "center",
            color: "#64748B",
          }}
        >
          Loading IMS inventory data...
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: 48,
            textAlign: "center",
            color: "#64748B",
            fontSize: 14,
          }}
        >
          No matching inventory items found.
        </div>
      ) : viewMode === "ims" ? (
        /* 1. MASTER IMS SHEET VIEW */
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table
              data-no-enhance="true"
              style={{ width: "100%", borderCollapse: "collapse", minWidth: 1440, fontSize: 12.5 }}
            >
              <thead>
                <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                  <th style={imsThStyle}>Item Code</th>
                  <th style={imsThStyle}>Description</th>
                  <th style={imsThStyle}>Group / Sub-Group</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Avg Daily Cons.</th>
                  <th style={{ ...imsThStyle, textAlign: "center" }}>Unit</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Lead Time</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Safety Factor</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Opening Stock</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>In Stock</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Out Stock</th>
                  <th style={{ ...imsThStyle, textAlign: "right", background: "#0F172A" }}>
                    MAX Level
                  </th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Booked</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Ordered (PO)</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Available</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Rate (₹)</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Order Qty</th>
                  <th style={{ ...imsThStyle, textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((it) => {
                  const z = getZoneStyle(it.zone);
                  return (
                    <tr key={it.key} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td style={{ ...imsTdStyle, fontFamily: "monospace", fontWeight: 800 }}>
                        {it.itemCode || "—"}
                      </td>
                      <td style={{ ...imsTdStyle, fontWeight: 700 }}>{it.materialName}</td>
                      <td style={{ ...imsTdStyle, color: "#475569", fontSize: 12 }}>
                        {it.groupName}
                        {it.subGroupName && it.subGroupName !== "General"
                          ? ` / ${it.subGroupName}`
                          : ""}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>
                        {formatImsQty(it.avgDailyConsumption)}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "center", fontWeight: 600 }}>
                        {it.baseUnit}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>{it.leadTimeDays}</td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>{it.safetyFactor}</td>
                      <td style={{ ...imsTdStyle, textAlign: "right", fontWeight: 600 }}>
                        {formatImsQty(it.openingStock)}
                      </td>
                      <td
                        style={{
                          ...imsTdStyle,
                          textAlign: "right",
                          color: "#059669",
                          fontWeight: 700,
                        }}
                      >
                        {it.totalInQty > 0 ? `+${formatImsQty(it.totalInQty)}` : "0"}
                      </td>
                      <td
                        style={{
                          ...imsTdStyle,
                          textAlign: "right",
                          color: "#DC2626",
                          fontWeight: 700,
                        }}
                      >
                        {it.totalOutQty > 0 ? `-${formatImsQty(it.totalOutQty)}` : "0"}
                      </td>
                      <td
                        style={{
                          ...imsTdStyle,
                          textAlign: "right",
                          fontWeight: 800,
                          background: "#F8FAFC",
                          color: "#1E3A8A",
                        }}
                      >
                        {formatImsQty(it.maxLevel)}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>
                        {it.bookedQty > 0 ? formatImsQty(it.bookedQty) : "0"}
                      </td>
                      <td
                        style={{
                          ...imsTdStyle,
                          textAlign: "right",
                          color: "#1D4ED8",
                          fontWeight: 700,
                        }}
                      >
                        {it.orderedQty > 0 ? formatImsQty(it.orderedQty) : "—"}
                      </td>
                      <td
                        style={{
                          ...imsTdStyle,
                          textAlign: "right",
                          background: z.bg,
                          color: z.text,
                          fontWeight: 800,
                        }}
                      >
                        {formatImsQty(it.availableBaseQty)}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>
                        {it.unitPrice > 0 ? it.unitPrice.toFixed(2) : "—"}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "right" }}>
                        {it.standardOrderQty !== null ? formatImsQty(it.standardOrderQty) : "—"}
                      </td>
                      <td style={{ ...imsTdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 5 }}>
                          <button
                            type="button"
                            onClick={() => openEditImsModal(it)}
                            style={miniBtnStyle}
                          >
                            IMS Setup
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryItem(it)}
                            style={miniBtnStyle}
                          >
                            Ledger
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === "daily" ? (
        /* 2. DAILY 1..31 ROLLING CLOSING STOCK MATRIX (Exact IMS Cols N..AR + 1 Dec..31 Dec) */
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div
            style={{
              padding: "9px 14px",
              background: "#F8FAFC",
              borderBottom: "1px solid #E2E8F0",
              fontSize: 12,
              color: "#475569",
              fontWeight: 600,
            }}
          >
            Rolling Daily Closing Balance (`Day Closing = Previous Closing + In Stock − Out Stock`). Click any day cell to view that day&apos;s Inward &amp; Contractor/Company Outward breakdown.
          </div>
          <div style={{ overflowX: "auto" }}>
            <table
              data-no-enhance="true"
              style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}
            >
              <thead>
                <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                  <th style={{ ...imsThStyle, position: "sticky", left: 0, background: "#1E293B" }}>
                    Code
                  </th>
                  <th style={imsThStyle}>Description</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>MAX</th>
                  <th style={{ ...imsThStyle, textAlign: "right" }}>Month Open</th>
                  {daysHeader.map((d) => (
                    <th key={d} style={{ ...imsThStyle, textAlign: "center", minWidth: 52 }}>
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthlyMatrix.map(({ item, monthOpening, days }) => (
                  <tr key={item.key} style={{ borderBottom: "1px solid #E2E8F0" }}>
                    <td
                      style={{
                        ...imsTdStyle,
                        fontFamily: "monospace",
                        fontWeight: 800,
                        position: "sticky",
                        left: 0,
                        background: "#FFFFFF",
                      }}
                    >
                      {item.itemCode || "—"}
                    </td>
                    <td style={{ ...imsTdStyle, fontWeight: 700, whiteSpace: "nowrap" }}>
                      {item.materialName}
                    </td>
                    <td style={{ ...imsTdStyle, textAlign: "right", fontWeight: 700 }}>
                      {formatImsQty(item.maxLevel)}
                    </td>
                    <td
                      style={{
                        ...imsTdStyle,
                        textAlign: "right",
                        fontWeight: 700,
                        background: "#F8FAFC",
                      }}
                    >
                      {formatImsQty(monthOpening)}
                    </td>
                    {days.map((snap) => {
                      const z = getZoneStyle(snap.zone);
                      const hasMovement = snap.inQty > 0 || snap.outQty > 0;
                      return (
                        <td
                          key={snap.day}
                          onClick={() => setDayDrill({ item, day: snap })}
                          title={`${snap.isoDate} | Open: ${snap.opening} | +In: ${snap.inQty} | -Out: ${snap.outQty} | Close: ${snap.closing}`}
                          style={{
                            padding: "6px 5px",
                            textAlign: "right",
                            background: z.bg,
                            color: z.text,
                            fontWeight: hasMovement ? 900 : 600,
                            borderLeft: "1px solid rgba(15,23,42,0.06)",
                            cursor: "pointer",
                            textDecoration: hasMovement ? "underline" : "none",
                          }}
                        >
                          {formatImsQty(snap.closing)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* 3. GROUP / SUB-GROUP VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {Object.entries(groupedTree).map(([groupName, subGroups]) => {
            const groupItems = Object.values(subGroups).flat();
            return (
              <div
                key={groupName}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E2E8F0",
                  borderRadius: 12,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    padding: "12px 18px",
                    background: "#0F172A",
                    color: "#FFFFFF",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 800 }}>{groupName}</span>
                  <span style={{ fontSize: 12, opacity: 0.85 }}>{groupItems.length} Item(s)</span>
                </div>
                {Object.entries(subGroups).map(([subName, subList]) => (
                  <div key={subName} style={{ borderTop: "1px solid #E2E8F0" }}>
                    <div
                      style={{
                        padding: "8px 18px",
                        background: "#F0FDFA",
                        borderBottom: "1px solid #CCFBF1",
                        fontSize: 13,
                        fontWeight: 800,
                        color: "#0F766E",
                      }}
                    >
                      ↳ {subName} ({subList.length})
                    </div>
                    {renderGroupedSubTable(subList)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Inline IMS Setup Modal */}
      {editingImsItem && (
        <div
          onClick={() => setEditingImsItem(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1400,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveImsParams}
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              width: "100%",
              maxWidth: 520,
              padding: "22px 24px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.3)",
            }}
          >
            <h3 style={{ margin: "0 0 4px", fontSize: 17, fontWeight: 800 }}>
              IMS Setup — {editingImsItem.itemCode} {editingImsItem.materialName}
            </h3>
            <div style={{ fontSize: 12, color: "#64748B", marginBottom: 16 }}>
              MAX Level = Avg Daily Consumption × Lead Time × Safety Factor
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              <div>
                <label style={modalLabelStyle}>Opening Stock ({editingImsItem.baseUnit})</label>
                <input
                  type="number"
                  step="any"
                  value={imsForm.openingStock}
                  onChange={(e) => setImsForm({ ...imsForm, openingStock: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
              <div>
                <label style={modalLabelStyle}>Avg Daily Consumption (ADC)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={imsForm.avgDailyConsumption}
                  onChange={(e) => setImsForm({ ...imsForm, avgDailyConsumption: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
              <div>
                <label style={modalLabelStyle}>Lead Time (Days)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={imsForm.leadTimeDays}
                  onChange={(e) => setImsForm({ ...imsForm, leadTimeDays: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
              <div>
                <label style={modalLabelStyle}>Safety Factor</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={imsForm.safetyFactor}
                  onChange={(e) => setImsForm({ ...imsForm, safetyFactor: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
              <div>
                <label style={modalLabelStyle}>Booked Stock</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={imsForm.bookedQty}
                  onChange={(e) => setImsForm({ ...imsForm, bookedQty: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
              <div>
                <label style={modalLabelStyle}>Standard Order Qty</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={imsForm.standardOrderQty}
                  onChange={(e) => setImsForm({ ...imsForm, standardOrderQty: e.target.value })}
                  style={modalInputStyle}
                />
              </div>
            </div>

            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "#EFF6FF",
                border: "1px solid #BFDBFE",
                color: "#1E3A8A",
                fontSize: 13,
                fontWeight: 800,
                marginBottom: 16,
              }}
            >
              Calculated MAX Level:{" "}
              {Number(
                (
                  (Number(imsForm.avgDailyConsumption) || 0) *
                  (Number(imsForm.leadTimeDays) || 0) *
                  (Number(imsForm.safetyFactor) || 0)
                ).toFixed(3)
              )}{" "}
              {editingImsItem.baseUnit}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                onClick={() => setEditingImsItem(null)}
                style={{ ...miniBtnStyle, padding: "8px 14px" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingIms}
                style={{
                  padding: "8px 18px",
                  borderRadius: 7,
                  border: "none",
                  background: "#0F172A",
                  color: "#FFFFFF",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {savingIms ? "Saving..." : "Save IMS Setup"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Day Cell Drilldown Modal */}
      {dayDrill && (
        <div
          onClick={() => setDayDrill(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1400,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: 12,
              width: "100%",
              maxWidth: 520,
              padding: "20px 24px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 12, color: "#64748B", fontWeight: 700 }}>
                  Daily Stock Breakdown — {dayDrill.day.isoDate}
                </div>
                <div style={{ fontSize: 17, fontWeight: 800, marginTop: 2 }}>
                  {dayDrill.item.itemCode} — {dayDrill.item.materialName}
                </div>
              </div>
              <button type="button" onClick={() => setDayDrill(null)} style={miniBtnStyle}>
                Close
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: 8,
                padding: 12,
                background: "#F8FAFC",
                borderRadius: 8,
                marginBottom: 14,
                textAlign: "center",
              }}
            >
              <div>
                <div style={{ fontSize: 11, color: "#64748B" }}>Opening</div>
                <div style={{ fontWeight: 800 }}>{formatImsQty(dayDrill.day.opening)}</div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#059669" }}>+ In Stock</div>
                <div style={{ fontWeight: 800, color: "#059669" }}>
                  +{formatImsQty(dayDrill.day.inQty)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#DC2626" }}>- Out Stock</div>
                <div style={{ fontWeight: 800, color: "#DC2626" }}>
                  -{formatImsQty(dayDrill.day.outQty)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: "#0F172A" }}>= Closing</div>
                <div style={{ fontWeight: 900 }}>{formatImsQty(dayDrill.day.closing)}</div>
              </div>
            </div>

            <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>
              Contractor / Company Issues on {dayDrill.day.isoDate}:
            </div>
            {dayDrill.day.issuesByParty.length === 0 ? (
              <div style={{ fontSize: 12.5, color: "#64748B" }}>
                No material issued on this date.
              </div>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
                {dayDrill.day.issuesByParty.map((p, i) => (
                  <li key={i}>
                    <strong>{p.name}</strong> ({p.type}):{" "}
                    <strong style={{ color: "#DC2626" }}>
                      {formatImsQty(p.qty)} {dayDrill.item.baseUnit}
                    </strong>
                    {p.workOrderNo ? ` • W.O: ${p.workOrderNo}` : ""}
                    {p.jobOrderNo ? ` • J.O: ${p.jobOrderNo}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Full Inward + Outward Ledger Modal */}
      {historyItem && (
        <div
          onClick={() => setHistoryItem(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1350,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: 14,
              width: "100%",
              maxWidth: 940,
              maxHeight: "88vh",
              overflowY: "auto",
              padding: "22px 26px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #E2E8F0",
                paddingBottom: 12,
                marginBottom: 16,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {historyItem.itemCode ? `${historyItem.itemCode} — ` : ""}
                  {historyItem.materialName}
                </h2>
                <div style={{ fontSize: 12.5, color: "#334155", marginTop: 4, fontWeight: 600 }}>
                  Opening: {formatImsQty(historyItem.openingStock)} | +In:{" "}
                  {formatImsQty(historyItem.totalInQty)} | -Out:{" "}
                  {formatImsQty(historyItem.totalOutQty)} | Booked:{" "}
                  {formatImsQty(historyItem.bookedQty)} |{" "}
                  <strong>
                    Available: {formatImsQty(historyItem.availableBaseQty)} {historyItem.baseUnit}
                  </strong>{" "}
                  (MAX: {formatImsQty(historyItem.maxLevel)})
                </div>
              </div>
              <button type="button" onClick={() => setHistoryItem(null)} style={miniBtnStyle}>
                Close
              </button>
            </div>

            <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8, color: "#059669" }}>
              In Stock Entries ({historyItem.inwards.length})
            </div>
            <div
              style={{
                overflowX: "auto",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                marginBottom: 18,
              }}
            >
              <table
                data-no-enhance="true"
                style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}
              >
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                    <th style={thStyle}>Inward No</th>
                    <th style={thStyle}>Date</th>
                    <th style={thStyle}>Supplier</th>
                    <th style={thStyle}>Invoice / Challan</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {historyItem.inwards.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>
                        No inwards recorded.
                      </td>
                    </tr>
                  ) : (
                    historyItem.inwards.map((rec) => (
                      <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={{ ...tdStyle, fontWeight: 700 }}>{rec.inwardNo}</td>
                        <td style={tdStyle}>{new Date(rec.inwardDate).toLocaleDateString()}</td>
                        <td style={tdStyle}>{rec.supplierName}</td>
                        <td style={tdStyle}>{rec.invoiceNumber || rec.invoiceChallanNo || "—"}</td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700, color: "#059669" }}>
                          +{formatImsQty(Number(rec.quantityReceived) || 0)} {rec.uom}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ fontSize: 13.5, fontWeight: 800, marginBottom: 8, color: "#DC2626" }}>
              Out Stock / Material Issues ({historyItem.issues.length})
            </div>
            <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 8 }}>
              <table
                data-no-enhance="true"
                style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}
              >
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                    <th style={thStyle}>Issue No</th>
                    <th style={thStyle}>Date</th>
                    <th style={thStyle}>Issued To</th>
                    <th style={thStyle}>W.O / J.O</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Out Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {historyItem.issues.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ padding: 16, textAlign: "center", color: "#64748B" }}>
                        No material issues recorded.
                      </td>
                    </tr>
                  ) : (
                    historyItem.issues.map((iss) => (
                      <tr key={iss.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={{ ...tdStyle, fontWeight: 700 }}>{iss.issueNo}</td>
                        <td style={tdStyle}>{iss.issueDate}</td>
                        <td style={tdStyle}>
                          {iss.issueToName} ({iss.issueToType})
                        </td>
                        <td style={tdStyle}>
                          {[iss.workOrderNo, iss.jobOrderNo].filter(Boolean).join(" / ") || "—"}
                        </td>
                        <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700, color: "#DC2626" }}>
                          -{formatImsQty(iss.quantityIssued)} {iss.uom}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const tabBtnStyle = (active: boolean): React.CSSProperties => ({
  padding: "6px 12px",
  borderRadius: 6,
  border: "none",
  background: active ? "#0F766E" : "transparent",
  color: active ? "#FFFFFF" : "#475569",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
});

const filterSelectStyle: React.CSSProperties = {
  height: 35,
  padding: "0 11px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  background: "#FFFFFF",
  color: "#0F172A",
  outline: "none",
};

const imsThStyle: React.CSSProperties = {
  padding: "9px 10px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const imsTdStyle: React.CSSProperties = {
  padding: "8px 10px",
  verticalAlign: "middle",
  whiteSpace: "nowrap",
};

const thStyle: React.CSSProperties = {
  padding: "9px 12px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "8px 12px",
  verticalAlign: "middle",
};

const miniBtnStyle: React.CSSProperties = {
  padding: "4px 9px",
  borderRadius: 6,
  border: "1px solid #CBD5E1",
  background: "#FFFFFF",
  color: "#0F172A",
  fontSize: 11.5,
  fontWeight: 600,
  cursor: "pointer",
};

const modalLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 4,
};

const modalInputStyle: React.CSSProperties = {
  width: "100%",
  height: 36,
  padding: "0 10px",
  borderRadius: 7,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  boxSizing: "border-box",
};
