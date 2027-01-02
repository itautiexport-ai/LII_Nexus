import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  FactoryListItem,
  orderInHandApi,
  OrderInHandRecord,
} from "../../ordermanagement/api/orderInHandApi";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import { getAssetUrl } from "../../../shared/utils/urlHelper";

export const MONTH_OPTIONS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

export function formatPlanningMonthLabel(ym?: string | null): string {
  if (!ym) return "-";
  const parts = ym.trim().split("-");
  if (parts.length === 2) {
    const [yr, mo] = parts;
    const found = MONTH_OPTIONS.find((m) => m.value === mo.padStart(2, "0"));
    if (found) return `${found.label} ${yr}`;
  }
  return ym;
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function getOrderItemCount(order: OrderInHandRecord): number {
  if (Array.isArray(order.factoryItems) && order.factoryItems.length > 0) {
    return order.factoryItems.length;
  }
  return order.noOfProducts || 0;
}

/**
 * Downloads SKU-wise Factory List Excel (.xlsx) containing ONLY the
 * Production Planning fields + SKU breakdown.
 */
export function downloadProductionFactoryListExcel(order: OrderInHandRecord) {
  const flNo = order.factoryList || order.orderId || "Factory_List";
  const poNo = order.poNumber || "";
  const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];
  const itemCount = getOrderItemCount(order);

  const rows: any[][] = [
    ["FACTORY LIST (SKU WISE)", "", "", "", "", "", "", "", "", "", "LAXMI IDEAL INTERIORS"],
    [
      "Factory List Number :",
      flNo,
      "",
      "Order / PO Number :",
      poNo || "-",
      "",
      "Alias Name :",
      order.aliasName || "-",
    ],
    [
      "Country Name :",
      order.country || "-",
      "",
      "Unit :",
      order.unit || "-",
      "",
      "Production Date :",
      order.productionDate || "-",
    ],
    [
      "Merchant :",
      order.merchantName || "-",
      "",
      "Items :",
      itemCount,
      "",
      "Total Qty :",
      order.totalQty ?? 0,
      "Total CBM :",
      Number(order.totalCbm || 0).toFixed(3),
    ],
    [],
    [
      "Factory List Number",
      "Order / PO Number",
      "Alias Name",
      "Country Name",
      "Unit",
      "Production Date",
      "Merchant",
      "Item Code",
      "Buyer Code",
      "Description",
      "L (cms)",
      "W (cms)",
      "H (cms)",
      "Qty",
      "CBM / Pc",
      "Total CBM",
      "Finish",
      "Material",
      "Remarks",
    ],
  ];

  let sumQty = 0;
  let sumCbm = 0;

  if (items.length > 0) {
    for (const it of items) {
      const qty = Number(it.qty) || 0;
      const cbmPerPc = Number(it.cbmPerPc) || 0;
      const totalCbm =
        Number(it.totalCbm ?? Number((qty * cbmPerPc).toFixed(3))) || 0;
      sumQty += qty;
      sumCbm += totalCbm;

      rows.push([
        flNo,
        poNo || "-",
        order.aliasName || "-",
        order.country || "-",
        order.unit || "-",
        order.productionDate || "-",
        order.merchantName || "-",
        it.itemCode || "",
        it.buyerCode || "",
        it.description || "",
        it.lengthCm ?? "",
        it.widthCm ?? "",
        it.heightCm ?? "",
        qty || 0,
        cbmPerPc ? Number(cbmPerPc.toFixed(3)) : "",
        totalCbm ? Number(totalCbm.toFixed(3)) : 0,
        it.finish || "",
        it.material || "",
        it.remarks || "",
      ]);
    }
  } else {
    sumQty = Number(order.totalQty) || 0;
    sumCbm = Number(order.totalCbm) || 0;
    rows.push([
      flNo,
      poNo || "-",
      order.aliasName || "-",
      order.country || "-",
      order.unit || "-",
      order.productionDate || "-",
      order.merchantName || "-",
      "-",
      "-",
      "-",
      "",
      "",
      "",
      sumQty,
      "",
      Number(sumCbm.toFixed(3)),
      "",
      "",
      "",
    ]);
  }

  rows.push([
    "TOTAL",
    "",
    "",
    "",
    "",
    "",
    "",
    `${itemCount} Items`,
    "",
    "",
    "",
    "",
    "",
    sumQty || order.totalQty || 0,
    "",
    Number((sumCbm || order.totalCbm || 0).toFixed(3)),
    "",
    "",
    "",
  ]);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 16 },
    { wch: 8 },
    { wch: 15 },
    { wch: 18 },
    { wch: 15 },
    { wch: 16 },
    { wch: 32 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 9 },
    { wch: 11 },
    { wch: 12 },
    { wch: 18 },
    { wch: 16 },
    { wch: 26 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Factory List");

  const safeName = `Production_Factory_List_${flNo}${
    poNo ? `_PO_${poNo}` : ""
  }`.replace(/[^a-zA-Z0-9_-]+/g, "_");
  XLSX.writeFile(wb, `${safeName}.xlsx`);
}

/**
 * Opens printable / save-as-PDF SKU-wise Factory List containing ONLY
 * the Production Planning fields + SKU breakdown.
 */
export function downloadProductionFactoryListPdf(order: OrderInHandRecord) {
  const flNo = order.factoryList || order.orderId || "Factory List";
  const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];
  const itemCount = getOrderItemCount(order);

  const itemRowsHtml =
    items.length > 0
      ? items
          .map((it) => {
            const picUrl = it.picture ? getAssetUrl(it.picture) : "";
            const finishUrl = it.finishImage ? getAssetUrl(it.finishImage) : "";
            return `
              <tr>
                <td style="font-weight:700;">${escapeHtml(flNo)}</td>
                <td>${escapeHtml(order.poNumber || "-")}</td>
                <td>${escapeHtml(order.aliasName || "-")}</td>
                <td>${escapeHtml(order.country || "-")}</td>
                <td style="text-align:center;">${escapeHtml(order.unit || "-")}</td>
                <td>${escapeHtml(order.productionDate || "-")}</td>
                <td>${escapeHtml(order.merchantName || "-")}</td>
                <td style="text-align:center;">
                  ${
                    picUrl
                      ? `<img src="${escapeHtml(
                          picUrl
                        )}" style="width:44px;height:44px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;" />`
                      : "-"
                  }
                </td>
                <td style="font-weight:600;">${escapeHtml(it.itemCode || "-")}</td>
                <td>${escapeHtml(it.buyerCode || "-")}</td>
                <td style="white-space:pre-wrap;">${escapeHtml(it.description || "-")}</td>
                <td style="text-align:center;">${escapeHtml(it.lengthCm ?? "-")}</td>
                <td style="text-align:center;">${escapeHtml(it.widthCm ?? "-")}</td>
                <td style="text-align:center;">${escapeHtml(it.heightCm ?? "-")}</td>
                <td style="text-align:center;font-weight:700;">${escapeHtml(it.qty ?? 0)}</td>
                <td style="text-align:center;">${
                  it.cbmPerPc !== null && it.cbmPerPc !== undefined
                    ? Number(it.cbmPerPc).toFixed(3)
                    : "-"
                }</td>
                <td style="text-align:center;font-weight:700;">${
                  it.totalCbm !== null && it.totalCbm !== undefined
                    ? Number(it.totalCbm).toFixed(3)
                    : "0.000"
                }</td>
                <td>
                  <div>${escapeHtml(it.finish || "-")}</div>
                  ${
                    finishUrl
                      ? `<img src="${escapeHtml(
                          finishUrl
                        )}" style="width:24px;height:24px;object-fit:cover;border-radius:3px;border:1px solid #cbd5e1;margin-top:3px;" />`
                      : ""
                  }
                </td>
                <td>${escapeHtml(it.material || "-")}</td>
                <td style="white-space:pre-wrap;">${escapeHtml(it.remarks || "-")}</td>
              </tr>
            `;
          })
          .join("")
      : `<tr>
          <td style="font-weight:700;">${escapeHtml(flNo)}</td>
          <td>${escapeHtml(order.poNumber || "-")}</td>
          <td>${escapeHtml(order.aliasName || "-")}</td>
          <td>${escapeHtml(order.country || "-")}</td>
          <td style="text-align:center;">${escapeHtml(order.unit || "-")}</td>
          <td>${escapeHtml(order.productionDate || "-")}</td>
          <td>${escapeHtml(order.merchantName || "-")}</td>
          <td colspan="7" style="text-align:center;color:#64748b;">Summary Record (${escapeHtml(itemCount)} Items)</td>
          <td style="text-align:center;font-weight:700;">${escapeHtml(order.totalQty ?? 0)}</td>
          <td>-</td>
          <td style="text-align:center;font-weight:700;">${Number(order.totalCbm || 0).toFixed(3)}</td>
          <td colspan="3">-</td>
        </tr>`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Factory List - ${escapeHtml(flNo)}</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 10px; font-size: 10px; }
    .header-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
    .header-top h1 { margin: 0; font-size: 17px; letter-spacing: 0.04em; }
    .company { font-weight: 700; font-size: 13px; color: #312e81; }
    .meta-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px 12px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px 12px; margin-bottom: 12px; }
    .meta-item { font-size: 10.5px; }
    .meta-item strong { color: #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5px; }
    th { background: #0f172a; color: #fff; padding: 6px 5px; text-align: left; border: 1px solid #1e293b; font-size: 9px; text-transform: uppercase; }
    td { padding: 5px; border: 1px solid #cbd5e1; vertical-align: middle; }
    tfoot td { background: #f1f5f9; font-weight: 700; border-top: 2px solid #0f172a; }
  </style>
</head>
<body>
  <div class="header-top">
    <h1>FACTORY LIST (SKU WISE)</h1>
    <div class="company">LAXMI IDEAL INTERIORS</div>
  </div>
  <div class="meta-grid">
    <div class="meta-item"><strong>Factory List Number:</strong> ${escapeHtml(flNo)}</div>
    <div class="meta-item"><strong>Order / PO Number:</strong> ${escapeHtml(order.poNumber || "-")}</div>
    <div class="meta-item"><strong>Alias Name:</strong> ${escapeHtml(order.aliasName || "-")}</div>
    <div class="meta-item"><strong>Country Name:</strong> ${escapeHtml(order.country || "-")}</div>
    <div class="meta-item"><strong>Unit:</strong> ${escapeHtml(order.unit || "-")}</div>
    <div class="meta-item"><strong>Production Date:</strong> ${escapeHtml(order.productionDate || "-")}</div>
    <div class="meta-item"><strong>Merchant:</strong> ${escapeHtml(order.merchantName || "-")}</div>
    <div class="meta-item"><strong>Items:</strong> ${escapeHtml(itemCount)}</div>
    <div class="meta-item"><strong>Total Qty:</strong> ${escapeHtml(order.totalQty ?? 0)}</div>
    <div class="meta-item"><strong>Total CBM:</strong> ${Number(order.totalCbm || 0).toFixed(3)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Factory List No.</th>
        <th>Order / PO No.</th>
        <th>Alias Name</th>
        <th>Country Name</th>
        <th style="text-align:center;">Unit</th>
        <th>Production Date</th>
        <th>Merchant</th>
        <th style="text-align:center;">Picture</th>
        <th>Item Code</th>
        <th>Buyer Code</th>
        <th>Description</th>
        <th style="text-align:center;">L</th>
        <th style="text-align:center;">W</th>
        <th style="text-align:center;">H</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:center;">CBM/Pc</th>
        <th style="text-align:center;">Total CBM</th>
        <th>Finish</th>
        <th>Material</th>
        <th>Remarks</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="14" style="text-align:right;">TOTAL (${escapeHtml(itemCount)} Items)</td>
        <td style="text-align:center;">${escapeHtml(order.totalQty ?? 0)}</td>
        <td></td>
        <td style="text-align:center;">${Number(order.totalCbm || 0).toFixed(3)}</td>
        <td colspan="3"></td>
      </tr>
    </tfoot>
  </table>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 400); };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=1280,height=840");
  if (!win) {
    alert("Please allow pop-ups to print or save the Factory List as PDF.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export default function ProductionPlanningOrdersListPage() {
  const now = new Date();
  const defaultMonth = String(now.getMonth() + 1).padStart(2, "0");
  const defaultYear = String(now.getFullYear());
  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    return [String(base - 1), String(base), String(base + 1), String(base + 2)];
  }, []);

  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [factories, setFactories] = useState<string[]>([]);
  const [savingFactoryId, setSavingFactoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("");

  // Order Planning Month + Checkbox Selection State
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth);
  const [selectedYear, setSelectedYear] = useState(defaultYear);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [savingPlan, setSavingPlan] = useState(false);
  const [savedBannerMsg, setSavedBannerMsg] = useState("");

  const [viewingOrder, setViewingOrder] = useState<OrderInHandRecord | null>(null);
  const [openDownloadMenuId, setOpenDownloadMenuId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const planningMonthCode = `${selectedYear}-${selectedMonth}`;
  const planningMonthLabel = formatPlanningMonthLabel(planningMonthCode);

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
      const [data, factoryList] = await Promise.all([
        orderInHandApi.getAll(),
        masterDataApi.getFactories().catch(() => []),
      ]);
      setOrders(data);
      const activeNames = Array.from(
        new Set<string>(
          (Array.isArray(factoryList) ? factoryList : [])
            .filter((f) => !f.status || f.status.toLowerCase() === "active")
            .map((f) => String(f.name || "").trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b));
      setFactories(activeNames);
    } catch (err) {
      console.error("Failed to load orders:", err);
      alert("Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  async function handleFactoryChange(orderId: string, factoryName: string) {
    const val = factoryName.trim() || null;
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, productionFactory: val } : o))
    );
    setSavingFactoryId(orderId);
    try {
      await orderInHandApi.update(orderId, { productionFactory: val });
    } catch (err: any) {
      console.error("Failed to update factory:", err);
      alert("Failed to save Factory selection.");
      await loadOrders();
    } finally {
      setSavingFactoryId(null);
    }
  }

  // Only show orders NOT yet assigned to Production Plan
  const unplannedOrders = useMemo(
    () => orders.filter((o) => !o.planningMonth || !o.planningMonth.trim()),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return unplannedOrders.filter((o) => {
      if (unitFilter && (o.unit || "").toUpperCase() !== unitFilter.toUpperCase()) {
        return false;
      }
      if (!q) return true;
      const itemText = (o.factoryItems || [])
        .map((it) => `${it.itemCode || ""} ${it.description || ""} ${it.buyerCode || ""}`)
        .join(" ");
      const haystack = [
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
  }, [unplannedOrders, search, unitFilter]);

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
      count: filteredOrders.length,
      totalItems,
      totalQty,
      totalCbm: Number(totalCbm.toFixed(3)),
    };
  }, [filteredOrders]);

  const selectedSummary = useMemo(() => {
    const selectedSet = new Set(selectedOrderIds);
    let count = 0;
    let qty = 0;
    let cbm = 0;
    for (const o of unplannedOrders) {
      if (selectedSet.has(o.id)) {
        count++;
        qty += Number(o.totalQty) || 0;
        cbm += Number(o.totalCbm) || 0;
      }
    }
    return {
      count,
      qty,
      cbm: Number(cbm.toFixed(3)),
    };
  }, [unplannedOrders, selectedOrderIds]);

  const allVisibleSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((o) => selectedOrderIds.includes(o.id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredOrders.map((o) => o.id));
      setSelectedOrderIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set(selectedOrderIds);
      filteredOrders.forEach((o) => merged.add(o.id));
      setSelectedOrderIds(Array.from(merged));
    }
  };

  const toggleOrderCheckbox = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  };

  const handleSaveSelectedToPlan = async () => {
    if (!selectedMonth || !selectedYear) {
      alert("Please select a Planning Month first.");
      return;
    }
    if (selectedOrderIds.length === 0) {
      alert("Please select at least one order using the checkboxes.");
      return;
    }

    try {
      setSavingPlan(true);
      await orderInHandApi.assignPlanningMonth(selectedOrderIds, planningMonthCode);

      const movedCount = selectedOrderIds.length;
      const movedSet = new Set(selectedOrderIds);
      setOrders((prev) =>
        prev.map((o) =>
          movedSet.has(o.id) ? { ...o, planningMonth: planningMonthCode } : o
        )
      );
      setSelectedOrderIds([]);
      setSavedBannerMsg(
        `${movedCount} ${movedCount === 1 ? "order" : "orders"} saved to ${planningMonthLabel} Production Plan.`
      );
      setTimeout(() => setSavedBannerMsg(""), 6000);
    } catch (err: any) {
      console.error("Failed to save orders to production plan:", err);
      alert("Failed to save orders to Production Plan: " + (err?.response?.data?.error || err?.message));
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div data-no-enhance="true" style={pageWrapper}>
      {/* Saved Success Banner */}
      {savedBannerMsg && (
        <div style={successBanner}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={successCheckCircle}>✓</span>
            <span>{savedBannerMsg}</span>
          </div>
          <Link to="/admin/production-planning/plan" style={successPlanLink}>
            Open Production Plan →
          </Link>
        </div>
      )}

      {/* Top Executive Header Card */}
      <div style={topBar}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={headerIconBox}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4f46e5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="7" y1="9" x2="17" y2="9" />
              <line x1="7" y1="13" x2="17" y2="13" />
              <line x1="7" y1="17" x2="12" y2="17" />
            </svg>
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.015em" }}>
              List of Orders
            </h1>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
              Select Planning Month, check orders, and save to move them to Production Plan
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={kpiCard}>
            <span style={kpiLabel}>Unplanned Orders</span>
            <strong style={kpiValue}>{summary.count}</strong>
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

      {/* ── TOP ORDER PLANNING BAR (Select Month & Year for Planning) ── */}
      <div style={planningControlCard}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={planningStepBadge}>ORDER PLANNING</span>
            <span style={{ fontSize: 13.5, fontWeight: 600, color: "#0f172a" }}>
              Planning Month:
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <select
              data-no-enhance="true"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              style={planningSelect}
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              data-no-enhance="true"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              style={{ ...planningSelect, minWidth: 96 }}
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {selectedSummary.count > 0 ? (
            <div style={selectedCounterPill}>
              <strong>{selectedSummary.count}</strong>{" "}
              {selectedSummary.count === 1 ? "Order" : "Orders"} selected •{" "}
              <strong>{selectedSummary.qty.toLocaleString()}</strong> Qty •{" "}
              <strong>{selectedSummary.cbm.toFixed(3)}</strong> CBM for{" "}
              <strong>{planningMonthLabel}</strong>
            </div>
          ) : (
            <span style={{ fontSize: 12.5, color: "#64748b" }}>
              Check orders below and click Save at the bottom to move to{" "}
              <strong style={{ color: "#334155" }}>{planningMonthLabel}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Main Table Card with Integrated Toolbar & Bottom Save Footer */}
      <div style={cardStyle}>
        {/* Integrated Filter Toolbar */}
        <div style={toolbarBar}>
          <div style={searchBoxWrap}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="text"
              placeholder="Search Factory List No., Order/PO No., Alias, Country, Merchant, or SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={searchInputField}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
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

            {(search || unitFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setUnitFilter("");
                }}
                style={clearBtn}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Enterprise Table with Front Checkboxes */}
        <div style={{ width: "100%", overflowX: "auto", minHeight: 240 }}>
          <table className="sw-table" data-no-enhance="true">
            <thead>
              <tr>
                <th style={{ width: 46, textAlign: "center" }}>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    title="Select all orders"
                    style={checkboxInputStyle}
                  />
                </th>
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
                    Loading unplanned orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ textAlign: "center", padding: "48px 20px", color: "#64748b" }}>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "#1e293b", marginBottom: 4 }}>
                      No unplanned orders pending
                    </div>
                    <div style={{ fontSize: 13 }}>
                      All scheduled orders are available in{" "}
                      <Link to="/admin/production-planning/plan" style={{ color: "#4f46e5", fontWeight: 600 }}>
                        Production Plan
                      </Link>
                      .
                    </div>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const itemCount = getOrderItemCount(order);
                  const isMenuOpen = openDownloadMenuId === order.id;
                  const isChecked = selectedOrderIds.includes(order.id);

                  return (
                    <tr
                      key={order.id}
                      className={isChecked ? "sw-row-selected" : undefined}
                    >
                      {/* Front Checkbox ("aage hi aage") */}
                      <td style={{ textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleOrderCheckbox(order.id)}
                          style={checkboxInputStyle}
                        />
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
                          {/* 1. View Button (Opens View-Only SKU-wise Modal) */}
                          <button
                            type="button"
                            onClick={() => setViewingOrder(order)}
                            style={viewActionBtn}
                            title="View SKU-wise order details"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                            <span>View</span>
                          </button>

                          {/* 2. Factory List Download Button + Clean Popover */}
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
                              title="Download SKU-wise Factory List"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                              </svg>
                              <span>Factory List</span>
                              <span style={{ fontSize: 10, opacity: 0.8 }}>▾</span>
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
                        </div>
                      </td>
                      <td style={{ textAlign: "center", whiteSpace: "nowrap" }}>
                        <select
                          data-no-enhance="true"
                          disabled={savingFactoryId === order.id}
                          value={order.productionFactory || ""}
                          onChange={(e) => handleFactoryChange(order.id, e.target.value)}
                          style={{
                            height: 32,
                            minWidth: 155,
                            padding: "0 8px",
                            borderRadius: 7,
                            border: order.productionFactory
                              ? "1px solid #0F766E"
                              : "1px solid #CBD5E1",
                            background: order.productionFactory ? "#F0FDFA" : "#FFFFFF",
                            color: order.productionFactory ? "#0F766E" : "#334155",
                            fontSize: 12.5,
                            fontWeight: order.productionFactory ? 700 : 500,
                            outline: "none",
                          }}
                        >
                          <option value="">-- Select Factory --</option>
                          {Array.from(
                            new Set([
                              ...factories,
                              ...(order.productionFactory ? [order.productionFactory] : []),
                            ])
                          )
                            .sort((a, b) => a.localeCompare(b))
                            .map((fName) => (
                              <option key={fName} value={fName}>
                                {fName}
                              </option>
                            ))}
                        </select>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── BOTTOM SAVE FOOTER ("end m ja k save kar do") ── */}
        <div style={bottomSaveFooter}>
          <div style={{ fontSize: 13, color: "#475569" }}>
            {selectedSummary.count > 0 ? (
              <span>
                Ready to plan <strong>{selectedSummary.count}</strong>{" "}
                {selectedSummary.count === 1 ? "order" : "orders"} (
                <strong>{selectedSummary.qty.toLocaleString()}</strong> Qty •{" "}
                <strong>{selectedSummary.cbm.toFixed(3)}</strong> CBM) into{" "}
                <strong style={{ color: "#312e81" }}>{planningMonthLabel}</strong>
              </span>
            ) : (
              <span>
                Select orders using the checkboxes to save them into{" "}
                <strong style={{ color: "#0f172a" }}>{planningMonthLabel}</strong>{" "}
                Production Plan.
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {selectedSummary.count > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOrderIds([])}
                style={clearBtn}
              >
                Clear Selection
              </button>
            )}
            <button
              type="button"
              disabled={savingPlan || selectedSummary.count === 0}
              onClick={handleSaveSelectedToPlan}
              style={{
                ...savePlanPrimaryBtn,
                opacity: savingPlan || selectedSummary.count === 0 ? 0.55 : 1,
                cursor:
                  savingPlan || selectedSummary.count === 0
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {savingPlan
                ? "Saving..."
                : selectedSummary.count > 0
                ? `Save (${selectedSummary.count}) to ${planningMonthLabel}`
                : "Save"}
            </button>
          </div>
        </div>
      </div>

      {/* ── VIEW-ONLY SKU-WISE MODAL (NO Download Buttons Inside) ── */}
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
          style={{ ...modalBackdrop, zIndex: 10000 }}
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
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              style={{
                ...closeIconBtn,
                position: "absolute",
                top: -12,
                right: -12,
                background: "#0f172a",
                color: "#ffffff",
                borderColor: "#0f172a",
              }}
            >
              ×
            </button>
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

/**
 * Shared View-Only SKU-Wise Modal used by both List of Orders and Production Plan.
 */
export function SkuWiseOrderViewModal({
  order,
  onClose,
  onPreviewImage,
}: {
  order: OrderInHandRecord;
  onClose: () => void;
  onPreviewImage: (url: string) => void;
}) {
  return (
    <div onClick={onClose} style={modalBackdrop}>
      <div onClick={(e) => e.stopPropagation()} style={modalContainer}>
        {/* Modal Top Header Bar */}
        <div style={modalHeaderBar}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={modalHeaderBadgeIcon}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#4338ca" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                <line x1="12" y1="22.08" x2="12" y2="12" />
              </svg>
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.015em" }}>
                  {order.factoryList || order.orderId}
                </h2>
                {order.poNumber && (
                  <span style={poHeaderPill}>Order / PO: {order.poNumber}</span>
                )}
                {order.unit && <span style={unitBadge}>Unit: {order.unit}</span>}
                {order.planningMonth && (
                  <span style={monthBadgePill}>
                    Plan: {formatPlanningMonthLabel(order.planningMonth)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                SKU-Wise Order Breakdown
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={closeIconBtn}
            aria-label="Close modal"
            title="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Structured Summary Strip (Exact Requested Fields Only) */}
        <div style={summaryGridWrap}>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Factory List No.</span>
            <span style={summaryCellValue}>{order.factoryList || order.orderId}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Order / PO No.</span>
            <span style={summaryCellValue}>{order.poNumber || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Alias Name</span>
            <span style={summaryCellValue}>{order.aliasName || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Country Name</span>
            <span style={summaryCellValue}>{order.country || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Unit</span>
            <span style={summaryCellValue}>{order.unit || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Production Date</span>
            <span style={summaryCellValue}>{order.productionDate || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Merchant</span>
            <span style={summaryCellValue}>{order.merchantName || "-"}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Items (SKUs)</span>
            <span style={summaryCellValue}>{getOrderItemCount(order)}</span>
          </div>
          <div style={summaryCell}>
            <span style={summaryCellLabel}>Total Qty</span>
            <span style={summaryCellValue}>{(order.totalQty ?? 0).toLocaleString()}</span>
          </div>
          <div style={{ ...summaryCell, background: "#eef2ff", borderColor: "#dbeafe" }}>
            <span style={{ ...summaryCellLabel, color: "#4338ca" }}>Total CBM</span>
            <span style={{ ...summaryCellValue, color: "#312e81" }}>
              {Number(order.totalCbm || 0).toFixed(3)}
            </span>
          </div>
        </div>

        {/* SKU-Wise Order Table */}
        <div style={{ padding: "16px 22px 20px", overflowY: "auto", maxHeight: "62vh" }}>
          <div style={skuTableWrapper}>
            <table className="sw-table" data-no-enhance="true">
              <thead>
                <tr>
                  <th style={{ width: 44, textAlign: "center" }}>#</th>
                  <th style={{ textAlign: "center" }}>Photo</th>
                  <th>Item Code</th>
                  <th>Buyer Code</th>
                  <th>Description</th>
                  <th>Factory List / PO</th>
                  <th>Alias / Country</th>
                  <th style={{ textAlign: "center" }}>Unit</th>
                  <th>Production Date</th>
                  <th>Merchant</th>
                  <th style={{ textAlign: "center" }}>Dimensions (L×W×H cm)</th>
                  <th style={{ textAlign: "right" }}>Qty</th>
                  <th style={{ textAlign: "right" }}>CBM / Pc</th>
                  <th style={{ textAlign: "right" }}>Total CBM</th>
                  <th>Finish & Material</th>
                  <th>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {Array.isArray(order.factoryItems) && order.factoryItems.length > 0 ? (
                  order.factoryItems.map((it: FactoryListItem, i: number) => {
                    const hasDims =
                      it.lengthCm !== null &&
                      it.lengthCm !== undefined &&
                      it.widthCm !== null &&
                      it.widthCm !== undefined &&
                      it.heightCm !== null &&
                      it.heightCm !== undefined;
                    return (
                      <tr key={it.id || i}>
                        <td style={{ textAlign: "center", color: "#64748b", fontWeight: 600 }}>
                          {i + 1}
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {it.picture ? (
                            <img
                              src={getAssetUrl(it.picture)}
                              alt="SKU"
                              onClick={() => onPreviewImage(getAssetUrl(it.picture))}
                              style={skuThumbImg}
                            />
                          ) : (
                            <div style={noThumbBox}>—</div>
                          )}
                        </td>
                        <td style={{ fontWeight: 700, color: "#0f172a", whiteSpace: "nowrap" }}>
                          {it.itemCode || "-"}
                        </td>
                        <td style={{ color: "#334155", whiteSpace: "nowrap" }}>
                          {it.buyerCode || "-"}
                        </td>
                        <td style={{ minWidth: 170, color: "#1e293b", whiteSpace: "pre-wrap" }}>
                          {it.description || "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontWeight: 600, color: "#3730a3", fontSize: 12.5 }}>
                            {order.factoryList || order.orderId}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748b" }}>
                            PO: {order.poNumber || "-"}
                          </div>
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <div style={{ fontSize: 12.5, color: "#1e293b", fontWeight: 500 }}>
                            {order.aliasName || "-"}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748b" }}>
                            {order.country || "-"}
                          </div>
                        </td>
                        <td style={{ textAlign: "center" }}>
                          {order.unit ? <span style={unitBadge}>{order.unit}</span> : "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap", color: "#334155" }}>
                          {order.productionDate || "-"}
                        </td>
                        <td style={{ whiteSpace: "nowrap", color: "#334155" }}>
                          {order.merchantName || "-"}
                        </td>
                        <td style={{ textAlign: "center", whiteSpace: "nowrap", color: "#334155" }}>
                          {hasDims
                            ? `${it.lengthCm} × ${it.widthCm} × ${it.heightCm}`
                            : `${it.lengthCm ?? "-"} × ${it.widthCm ?? "-"} × ${it.heightCm ?? "-"}`}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                          {(it.qty ?? 0).toLocaleString()}
                        </td>
                        <td style={{ textAlign: "right", color: "#475569" }}>
                          {it.cbmPerPc !== null && it.cbmPerPc !== undefined
                            ? Number(it.cbmPerPc).toFixed(3)
                            : "-"}
                        </td>
                        <td style={{ textAlign: "right", fontWeight: 700, color: "#3730a3" }}>
                          {it.totalCbm !== null && it.totalCbm !== undefined
                            ? Number(it.totalCbm).toFixed(3)
                            : "0.000"}
                        </td>
                        <td>
                          <div style={{ fontSize: 12.5, fontWeight: 500, color: "#1e293b" }}>
                            {it.finish || "-"}
                          </div>
                          {it.material && (
                            <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                              {it.material}
                            </div>
                          )}
                          {it.finishImage && (
                            <img
                              src={getAssetUrl(it.finishImage)}
                              alt="Finish"
                              onClick={() => onPreviewImage(getAssetUrl(it.finishImage))}
                              style={{
                                width: 24,
                                height: 24,
                                objectFit: "cover",
                                borderRadius: 4,
                                border: "1px solid #cbd5e1",
                                marginTop: 4,
                                cursor: "pointer",
                              }}
                            />
                          )}
                        </td>
                        <td style={{ minWidth: 130, color: "#475569", whiteSpace: "pre-wrap" }}>
                          {it.remarks || "-"}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td style={{ textAlign: "center", color: "#64748b", fontWeight: 600 }}>1</td>
                    <td style={{ textAlign: "center" }}>
                      <div style={noThumbBox}>—</div>
                    </td>
                    <td style={{ fontWeight: 600, color: "#64748b" }}>
                      {getOrderItemCount(order)} Items (Summary)
                    </td>
                    <td>-</td>
                    <td style={{ color: "#64748b" }}>
                      Consolidated order record (individual SKU rows not entered)
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontWeight: 600, color: "#3730a3", fontSize: 12.5 }}>
                        {order.factoryList || order.orderId}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        PO: {order.poNumber || "-"}
                      </div>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      <div style={{ fontSize: 12.5, color: "#1e293b", fontWeight: 500 }}>
                        {order.aliasName || "-"}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        {order.country || "-"}
                      </div>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      {order.unit ? <span style={unitBadge}>{order.unit}</span> : "-"}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{order.productionDate || "-"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{order.merchantName || "-"}</td>
                    <td style={{ textAlign: "center" }}>-</td>
                    <td style={{ textAlign: "right", fontWeight: 700, color: "#0f172a" }}>
                      {(order.totalQty ?? 0).toLocaleString()}
                    </td>
                    <td style={{ textAlign: "right" }}>-</td>
                    <td style={{ textAlign: "right", fontWeight: 700, color: "#3730a3" }}>
                      {Number(order.totalCbm || 0).toFixed(3)}
                    </td>
                    <td>-</td>
                    <td>-</td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td
                    colSpan={11}
                    style={{
                      textAlign: "right",
                      fontWeight: 700,
                      background: "#f8fafc",
                      borderTop: "2px solid #e2e8f0",
                      color: "#0f172a",
                    }}
                  >
                    TOTAL ({getOrderItemCount(order)}{" "}
                    {getOrderItemCount(order) === 1 ? "SKU" : "SKUs"})
                  </td>
                  <td
                    style={{
                      textAlign: "right",
                      fontWeight: 800,
                      background: "#f8fafc",
                      borderTop: "2px solid #e2e8f0",
                      color: "#0f172a",
                    }}
                  >
                    {(order.totalQty ?? 0).toLocaleString()}
                  </td>
                  <td
                    style={{
                      background: "#f8fafc",
                      borderTop: "2px solid #e2e8f0",
                    }}
                  />
                  <td
                    style={{
                      textAlign: "right",
                      fontWeight: 800,
                      background: "#eef2ff",
                      borderTop: "2px solid #c7d2fe",
                      color: "#312e81",
                    }}
                  >
                    {Number(order.totalCbm || 0).toFixed(3)}
                  </td>
                  <td
                    colSpan={2}
                    style={{
                      background: "#f8fafc",
                      borderTop: "2px solid #e2e8f0",
                    }}
                  />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Clean Modal Footer (Close Only) */}
        <div style={modalFooterBar}>
          <button type="button" onClick={onClose} style={modalCloseFooterBtn}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Sleek Enterprise Styles ── */
const pageWrapper: React.CSSProperties = {
  padding: "20px 24px 36px",
  background: "#f8fafc",
  minHeight: "100vh",
  fontFamily:
    "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
};

const successBanner: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  flexWrap: "wrap",
  background: "#ecfdf5",
  border: "1px solid #6ee7b7",
  color: "#065f46",
  borderRadius: 12,
  padding: "12px 18px",
  marginBottom: 14,
  fontSize: 13.5,
  fontWeight: 600,
};

const successCheckCircle: React.CSSProperties = {
  width: 22,
  height: 22,
  borderRadius: "50%",
  background: "#10b981",
  color: "#ffffff",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 12,
  fontWeight: 800,
};

const successPlanLink: React.CSSProperties = {
  color: "#047857",
  fontWeight: 700,
  textDecoration: "none",
  background: "#d1fae5",
  padding: "5px 12px",
  borderRadius: 7,
  fontSize: 12.5,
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
  marginBottom: 14,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
};

const headerIconBox: React.CSSProperties = {
  width: 42,
  height: 42,
  borderRadius: 10,
  background: "#eef2ff",
  border: "1px solid #e0e7ff",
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

const planningControlCard: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
  background: "linear-gradient(135deg, #eef2ff 0%, #f8fafc 100%)",
  border: "1px solid #c7d2fe",
  borderRadius: 14,
  padding: "13px 20px",
  marginBottom: 14,
};

const planningStepBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#4f46e5",
  color: "#ffffff",
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.06em",
  padding: "4px 9px",
  borderRadius: 6,
};

const planningSelect: React.CSSProperties = {
  height: 38,
  minWidth: 140,
  padding: "0 12px",
  border: "1.5px solid #a5b4fc",
  borderRadius: 9,
  background: "#ffffff",
  fontSize: 13.5,
  fontWeight: 600,
  color: "#1e1b4b",
  cursor: "pointer",
  outline: "none",
};

const selectedCounterPill: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #c7d2fe",
  color: "#312e81",
  borderRadius: 999,
  padding: "6px 14px",
  fontSize: 12.5,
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
  flex: "1 1 320px",
  maxWidth: 480,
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

const checkboxInputStyle: React.CSSProperties = {
  width: 17,
  height: 17,
  cursor: "pointer",
  accentColor: "#4f46e5",
};

const bottomSaveFooter: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap",
  padding: "14px 20px",
  borderTop: "1px solid #e2e8f0",
  background: "#f8fafc",
  borderBottomLeftRadius: 14,
  borderBottomRightRadius: 14,
};

const savePlanPrimaryBtn: React.CSSProperties = {
  height: 40,
  padding: "0 24px",
  background: "#4f46e5",
  color: "#ffffff",
  border: "none",
  borderRadius: 9,
  fontSize: 13.5,
  fontWeight: 700,
  boxShadow: "0 2px 6px rgba(79, 70, 229, 0.28)",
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

const monthBadgePill: React.CSSProperties = {
  display: "inline-block",
  background: "#ecfdf5",
  color: "#047857",
  border: "1px solid #a7f3d0",
  padding: "3px 10px",
  borderRadius: 6,
  fontWeight: 700,
  fontSize: 12,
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

/* ── Executive Modal Styles ── */
const modalBackdrop: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.5)",
  backdropFilter: "blur(2px)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 9999,
  padding: 20,
};

const modalContainer: React.CSSProperties = {
  background: "#ffffff",
  borderRadius: 16,
  width: "96vw",
  maxWidth: 1380,
  boxShadow: "0 24px 60px rgba(15, 23, 42, 0.24)",
  border: "1px solid #e2e8f0",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

const modalHeaderBar: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  padding: "16px 22px",
  borderBottom: "1px solid #e2e8f0",
  background: "#ffffff",
};

const modalHeaderBadgeIcon: React.CSSProperties = {
  width: 38,
  height: 38,
  borderRadius: 10,
  background: "#eef2ff",
  border: "1px solid #e0e7ff",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const poHeaderPill: React.CSSProperties = {
  display: "inline-block",
  background: "#eef2ff",
  color: "#4338ca",
  border: "1px solid #c7d2fe",
  borderRadius: 6,
  padding: "3px 10px",
  fontSize: 12,
  fontWeight: 700,
};

const closeIconBtn: React.CSSProperties = {
  width: 34,
  height: 34,
  borderRadius: 8,
  border: "1px solid #e2e8f0",
  background: "#f8fafc",
  color: "#475569",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  flexShrink: 0,
};

const summaryGridWrap: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
  gap: 10,
  padding: "14px 22px",
  background: "#f8fafc",
  borderBottom: "1px solid #e2e8f0",
};

const summaryCell: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "8px 12px",
  display: "flex",
  flexDirection: "column",
  gap: 2,
};

const summaryCellLabel: React.CSSProperties = {
  fontSize: 10.5,
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  color: "#64748b",
};

const summaryCellValue: React.CSSProperties = {
  fontSize: 13.5,
  fontWeight: 700,
  color: "#0f172a",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const skuTableWrapper: React.CSSProperties = {
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  overflowX: "auto",
  background: "#ffffff",
};

const skuThumbImg: React.CSSProperties = {
  width: 44,
  height: 44,
  objectFit: "cover",
  borderRadius: 7,
  border: "1px solid #e2e8f0",
  cursor: "pointer",
};

const noThumbBox: React.CSSProperties = {
  width: 44,
  height: 44,
  margin: "0 auto",
  borderRadius: 7,
  background: "#f8fafc",
  border: "1px dashed #cbd5e1",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: 12,
  color: "#94a3b8",
};

const modalFooterBar: React.CSSProperties = {
  padding: "12px 22px",
  borderTop: "1px solid #e2e8f0",
  background: "#f8fafc",
  display: "flex",
  justifyContent: "flex-end",
};

const modalCloseFooterBtn: React.CSSProperties = {
  height: 36,
  padding: "0 20px",
  background: "#ffffff",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 13,
  fontWeight: 600,
  color: "#1e293b",
  cursor: "pointer",
};
