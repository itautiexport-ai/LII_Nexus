import { useReadOnlyLoad } from "../../../shared/hooks/useReadOnlyLoad";
import { LoadStatus } from "../../../shared/components/LoadStatus";
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { FactoryListItem, orderInHandApi, OrderInHandRecord } from "../api/orderInHandApi";
import { getAssetUrl } from "../../../shared/utils/urlHelper";

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function downloadFactoryListExcel(order: OrderInHandRecord) {
  const flNo = order.factoryList || order.orderId || "Factory_List";
  const poNo = order.poNumber || "";
  const punchingDate =
    order.orderPunchingDate ||
    (order.createdAt ? String(order.createdAt).split("T")[0] : "");

  const rows: any[][] = [
    ["FACTORY LIST", "", "", "", "", "", "", "", "LAXMI IDEAL INTERIORS"],
    ["Factory List :", flNo, "", "Alias Name :", order.aliasName || "", "", "Country :", order.country || ""],
    ["Order Receive Date :", order.orderDate || "", "", "Order Punching Date :", punchingDate, "", "Order No / PO No. :", poNo],
    ["Production Date :", order.productionDate || "", "", "Ex-Factory Date :", order.exFactoryDate || "", "", "Unit :", order.unit || ""],
  ];

  rows.push([]);
  rows.push([
    "Item Code",
    "Description",
    "Buyer Code",
    "L (cms)",
    "W (cms)",
    "H (cms)",
    "Qty",
    "CBM / Pc",
    "Total CBM",
    "Wood Finish",
    "Metal Finish",
    "Material",
    "Remarks",
  ]);

  const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];
  let sumQty = 0;
  let sumCbm = 0;

  for (const it of items) {
    const qty = Number(it.qty) || 0;
    const cbmPerPc = Number(it.cbmPerPc) || 0;
    const totalCbm = Number(it.totalCbm ?? Number((qty * cbmPerPc).toFixed(3))) || 0;
    sumQty += qty;
    sumCbm += totalCbm;
    const woodFin = it.woodFinish ?? (it.finish ? String(it.finish).split(" / ")[0] : "");
    const metalFin =
      it.metalFinish ??
      (it.finish && String(it.finish).includes(" / ")
        ? String(it.finish).split(" / ").slice(1).join(" / ")
        : "");

    rows.push([
      it.itemCode || "",
      it.description || "",
      it.buyerCode || "",
      it.lengthCm ?? "",
      it.widthCm ?? "",
      it.heightCm ?? "",
      qty || "",
      cbmPerPc ? Number(cbmPerPc.toFixed(3)) : "",
      totalCbm ? Number(totalCbm.toFixed(3)) : "",
      woodFin || "",
      metalFin || "",
      it.material || "",
      it.remarks || "",
    ]);
  }

  rows.push([
    "TOTAL",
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
    "",
  ]);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 14 }, // Item Code
    { wch: 36 }, // Description
    { wch: 20 }, // Buyer Code
    { wch: 10 }, // L
    { wch: 10 }, // W
    { wch: 10 }, // H
    { wch: 10 }, // Qty
    { wch: 12 }, // CBM/Pc
    { wch: 12 }, // Total CBM
    { wch: 18 }, // Wood Finish
    { wch: 18 }, // Metal Finish
    { wch: 16 }, // Material
    { wch: 32 }, // Remarks
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Factory List");

  const safeName = `Factory_List_${flNo}${poNo ? `_PO_${poNo}` : ""}`.replace(/[^a-zA-Z0-9_-]+/g, "_");
  XLSX.writeFile(wb, `${safeName}.xlsx`);
}

function downloadFactoryListPdf(order: OrderInHandRecord) {
  const flNo = order.factoryList || order.orderId || "Factory List";
  const punchingDate =
    order.orderPunchingDate ||
    (order.createdAt ? String(order.createdAt).split("T")[0] : "-");
  const items = Array.isArray(order.factoryItems) ? order.factoryItems : [];

  const itemRowsHtml = items
    .map((it) => {
      const picUrl = it.picture ? getAssetUrl(it.picture) : "";
      const finishUrl = it.finishImage ? getAssetUrl(it.finishImage) : "";
      const woodFin = it.woodFinish ?? (it.finish ? String(it.finish).split(" / ")[0] : "");
      const metalFin =
        it.metalFinish ??
        (it.finish && String(it.finish).includes(" / ")
          ? String(it.finish).split(" / ").slice(1).join(" / ")
          : "");
      return `
        <tr>
          <td style="text-align:center;">
            ${picUrl ? `<img src="${escapeHtml(picUrl)}" style="width:52px;height:52px;object-fit:cover;border-radius:4px;border:1px solid #cbd5e1;" />` : "-"}
          </td>
          <td>${escapeHtml(it.itemCode || "-")}</td>
          <td style="white-space:pre-wrap;">${escapeHtml(it.description || "-")}</td>
          <td>${escapeHtml(it.buyerCode || "-")}</td>
          <td style="text-align:center;">${escapeHtml(it.lengthCm ?? "-")}</td>
          <td style="text-align:center;">${escapeHtml(it.widthCm ?? "-")}</td>
          <td style="text-align:center;">${escapeHtml(it.heightCm ?? "-")}</td>
          <td style="text-align:center;font-weight:600;">${escapeHtml(it.qty ?? "-")}</td>
          <td style="text-align:center;">${it.cbmPerPc !== null && it.cbmPerPc !== undefined ? Number(it.cbmPerPc).toFixed(3) : "-"}</td>
          <td style="text-align:center;font-weight:700;">${it.totalCbm !== null && it.totalCbm !== undefined ? Number(it.totalCbm).toFixed(3) : "-"}</td>
          <td>${escapeHtml(woodFin || "-")}</td>
          <td>
            <div>${escapeHtml(metalFin || "-")}</div>
            ${finishUrl ? `<img src="${escapeHtml(finishUrl)}" style="width:28px;height:28px;object-fit:cover;border-radius:3px;border:1px solid #cbd5e1;margin-top:4px;" />` : ""}
          </td>
          <td>${escapeHtml(it.material || "-")}</td>
          <td style="white-space:pre-wrap;">${escapeHtml(it.remarks || "-")}</td>
        </tr>
      `;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Factory List - ${escapeHtml(flNo)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; padding: 12px; font-size: 11px; }
    .header-top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
    .header-top h1 { margin: 0; font-size: 18px; letter-spacing: 0.04em; }
    .company { font-weight: 700; font-size: 14px; color: #312e81; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 12px; }
    .meta-item { font-size: 11px; }
    .meta-item strong { color: #334155; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th { background: #0f172a; color: #fff; padding: 7px 6px; text-align: left; border: 1px solid #1e293b; font-size: 10px; text-transform: uppercase; }
    td { padding: 6px; border: 1px solid #cbd5e1; vertical-align: top; }
    tfoot td { background: #f1f5f9; font-weight: 700; border-top: 2px solid #0f172a; }
  </style>
</head>
<body>
  <div class="header-top">
    <h1>FACTORY LIST</h1>
    <div class="company">LAXMI IDEAL INTERIORS</div>
  </div>
  <div class="meta-grid">
    <div class="meta-item"><strong>Factory List:</strong> ${escapeHtml(flNo)}</div>
    <div class="meta-item"><strong>Alias Name:</strong> ${escapeHtml(order.aliasName || "-")}</div>
    <div class="meta-item"><strong>Order No / PO No.:</strong> ${escapeHtml(order.poNumber || "-")}</div>
    <div class="meta-item"><strong>Country:</strong> ${escapeHtml(order.country || "-")}</div>
    <div class="meta-item"><strong>Order Receive Date:</strong> ${escapeHtml(order.orderDate || "-")}</div>
    <div class="meta-item"><strong>Order Punching Date:</strong> ${escapeHtml(punchingDate)}</div>
    <div class="meta-item"><strong>Production Date:</strong> ${escapeHtml(order.productionDate || "-")}</div>
    <div class="meta-item"><strong>Ex-Factory Date:</strong> ${escapeHtml(order.exFactoryDate || "-")}</div>
    <div class="meta-item"><strong>Unit:</strong> ${escapeHtml(order.unit || "-")}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="text-align:center;">Picture</th>
        <th>Item Code</th>
        <th>Description</th>
        <th>Buyer Code</th>
        <th style="text-align:center;">L</th>
        <th style="text-align:center;">W</th>
        <th style="text-align:center;">H</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:center;">CBM/Pc</th>
        <th style="text-align:center;">Total CBM</th>
        <th>Wood Finish</th>
        <th>Metal Finish</th>
        <th>Material</th>
        <th>Remarks</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml || `<tr><td colspan="14" style="text-align:center;padding:18px;">No line items</td></tr>`}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="7" style="text-align:right;">TOTAL</td>
        <td style="text-align:center;">${escapeHtml(order.totalQty ?? 0)}</td>
        <td></td>
        <td style="text-align:center;">${Number(order.totalCbm || 0).toFixed(3)}</td>
        <td colspan="4"></td>
      </tr>
    </tfoot>
  </table>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 400); };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=1200,height=800");
  if (!win) {
    alert("Please allow pop-ups to print or save the Factory List as PDF.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export default function ListOfOrdersPage() {
  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const { loading, error: loadError, reload: loadOrders } = useReadOnlyLoad(() => orderInHandApi.getAll(), setOrders);
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState("");
  const [viewingOrder, setViewingOrder] = useState<OrderInHandRecord | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const handleDelete = async (order: OrderInHandRecord) => {
    const label = order.factoryList || order.poNumber || order.orderId;
    if (!confirm(`Are you sure you want to delete order "${label}"?`)) return;
    try {
      await orderInHandApi.delete(order.id);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
    } catch (err) {
      console.error(err);
      alert("Failed to delete order");
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (unitFilter && (o.unit || "").toUpperCase() !== unitFilter.toUpperCase()) {
        return false;
      }
      if (!q) return true;
      const itemText = (o.factoryItems || [])
        .map((it) => `${it.groupRef || ""} ${it.itemCode || ""} ${it.description || ""} ${it.buyerCode || ""}`)
        .join(" ");
      const haystack = [
        o.factoryList,
        o.aliasName,
        o.orderId,
        o.poNumber,
        o.country,
        o.unit,
        o.customerName,
        o.merchantName,
        o.orderDate,
        o.orderPunchingDate,
        o.productionDate,
        o.exFactoryDate,
        o.paymentStatus,
        itemText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, search, unitFilter]);

  const summary = useMemo(() => {
    let totalQty = 0;
    let totalCbm = 0;
    let totalValueRaw = 0;
    const byCurrency: Record<string, number> = {};

    for (const o of filteredOrders) {
      totalQty += Number(o.totalQty) || 0;
      totalCbm += Number(o.totalCbm) || 0;
      const val = Number(o.orderValue) || 0;
      if (val > 0) {
        totalValueRaw += val;
        const curr = (o.currency || "").trim() || "VAL";
        byCurrency[curr] = (byCurrency[curr] || 0) + val;
      }
    }

    const currencyEntries = Object.entries(byCurrency);
    let orderValueLabel = "0";
    if (currencyEntries.length === 1) {
      const [curr, sum] = currencyEntries[0];
      orderValueLabel = `${curr === "VAL" ? "" : curr + " "}${sum.toLocaleString()}`;
    } else if (currencyEntries.length > 1) {
      orderValueLabel = currencyEntries
        .map(([curr, sum]) => `${curr === "VAL" ? "" : curr + " "}${sum.toLocaleString()}`)
        .join(" | ");
    } else if (totalValueRaw > 0) {
      orderValueLabel = totalValueRaw.toLocaleString();
    }

    return {
      count: filteredOrders.length,
      totalQty,
      totalCbm: Number(totalCbm.toFixed(3)),
      orderValueLabel,
    };
  }, [filteredOrders]);

  return (
    <div style={pageWrapper}>
      {/* Header */}
      <div style={topBar}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0f172a", letterSpacing: "-0.01em" }}>
            List of Orders
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={kpiPill}>
            <span style={kpiLabel}>Orders</span>
            <strong style={kpiValue}>{loading || loadError ? "—" : summary.count}</strong>
          </div>
          <div style={kpiPill}>
            <span style={kpiLabel}>Total Qty</span>
            <strong style={kpiValue}>{loading || loadError ? "—" : summary.totalQty}</strong>
          </div>
          <div style={{ ...kpiPill, background: "#eef2ff", borderColor: "#c7d2fe" }}>
            <span style={{ ...kpiLabel, color: "#4338ca" }}>Total CBM</span>
            <strong style={{ ...kpiValue, color: "#312e81" }}>{loading || loadError ? "—" : summary.totalCbm.toFixed(3)}</strong>
          </div>
          <div style={{ ...kpiPill, background: "#f0fdf4", borderColor: "#bbf7d0" }}>
            <span style={{ ...kpiLabel, color: "#15803d" }}>Order Value</span>
            <strong style={{ ...kpiValue, color: "#166534" }}>{loading || loadError ? "—" : summary.orderValueLabel}</strong>
          </div>

          <Link to="/admin/order-management/new" style={primaryLinkBtn}>
            + Add Order
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div style={filterBar}>
        <input
          type="text"
          placeholder="Search by Factory List, Order No, Country, Buyer, Merchant, or Item Code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={searchInput}
        />

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          style={filterSelect}
        >
          <option value="">All Units</option>
          <option value="LII">LII</option>
          <option value="LIE">LIE</option>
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
            Clear
          </button>
        )}
      </div>

      {/* Orders Table */}
      <div style={cardStyle}>
        <div style={{ width: "100%", overflowX: "auto" }}>
          <table data-no-enhance="true" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Factory List</th>
                <th style={thStyle}>Order No / PO No.</th>
                <th style={thStyle}>Country</th>
                <th style={thStyle}>Unit</th>
                <th style={thStyle}>Order Receive Date</th>
                <th style={thStyle}>Order Punching Date</th>
                <th style={thStyle}>Production Date</th>
                <th style={thStyle}>Ex-Factory Date</th>
                <th style={thStyle}>Customer / Buyer</th>
                <th style={thStyle}>Order Value</th>
                <th style={thStyle}>Merchant</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Items</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Total Qty</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Total CBM</th>
                <th style={thStyle}>Payment Status</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={16} style={{ textAlign: "center", padding: 36, color: "#64748b" }}>
                    Loading orders...
                  </td>
                </tr>
              ) : loadError ? (
                <tr><td colSpan={16}><LoadStatus loading={false} error={loadError} retry={loadOrders} /></td></tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={16} style={{ textAlign: "center", padding: 40, color: "#64748b" }}>
                    No orders found.{" "}
                    <Link to="/admin/order-management/new" style={{ color: "#4f46e5", fontWeight: 600 }}>
                      Add your first order
                    </Link>
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order, idx) => {
                  const itemCount = Array.isArray(order.factoryItems) && order.factoryItems.length > 0
                    ? order.factoryItems.length
                    : order.noOfProducts || 0;

                  const paymentColor =
                    order.paymentStatus === "Paid"
                      ? { bg: "#dcfce7", text: "#166534", border: "#bbf7d0" }
                      : order.paymentStatus === "Partial"
                      ? { bg: "#fef3c7", text: "#92400e", border: "#fde68a" }
                      : order.paymentStatus === "Pending"
                      ? { bg: "#fee2e2", text: "#991b1b", border: "#fecaca" }
                      : null;

                  return (
                    <tr
                      key={order.id}
                      style={{
                        background: idx % 2 === 0 ? "#ffffff" : "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <td style={tdStyle}>
                        <span style={flBadge}>{order.factoryList || order.orderId}</span>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 600, color: "#0f172a" }}>
                        {order.poNumber || "-"}
                      </td>
                      <td style={tdStyle}>{order.country || "-"}</td>
                      <td style={tdStyle}>
                        {order.unit ? <span style={unitBadge}>{order.unit}</span> : "-"}
                      </td>
                      <td style={tdStyle}>{order.orderDate || "-"}</td>
                      <td style={tdStyle}>
                        {order.orderPunchingDate ||
                          (order.createdAt ? String(order.createdAt).slice(0, 10) : "-")}
                      </td>
                      <td style={tdStyle}>{order.productionDate || "-"}</td>
                      <td style={tdStyle}>{order.exFactoryDate || "-"}</td>
                      <td style={{ ...tdStyle, fontWeight: 500 }}>{order.customerName || "-"}</td>
                      <td style={{ ...tdStyle, fontWeight: 600, color: "#166534", whiteSpace: "nowrap" }}>
                        {order.orderValue !== null && order.orderValue !== undefined
                          ? `${order.currency ? order.currency + " " : ""}${Number(order.orderValue).toLocaleString()}`
                          : "-"}
                      </td>
                      <td style={tdStyle}>{order.merchantName || "-"}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => setViewingOrder(order)}
                          style={itemsPillBtn}
                          title="View order items"
                        >
                          {itemCount} {itemCount === 1 ? "Item" : "Items"}
                        </button>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>
                        {order.totalQty ?? "-"}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600, color: "#312e81" }}>
                        {order.totalCbm !== null && order.totalCbm !== undefined
                          ? Number(order.totalCbm).toFixed(3)
                          : "-"}
                      </td>
                      <td style={tdStyle}>
                        {paymentColor ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 9px",
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 600,
                              background: paymentColor.bg,
                              color: paymentColor.text,
                              border: `1px solid ${paymentColor.border}`,
                            }}
                          >
                            {order.paymentStatus}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                          <Link
                            to={`/admin/order-management/${order.id}`}
                            style={editLinkBtn}
                          >
                            Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(order)}
                            style={deleteBtn}
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingOrder(order)}
                            style={factoryListBtn}
                            title="View & Download Factory List"
                          >
                            Factory List
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Order Details & Items Modal */}
      {viewingOrder && (
        <div
          onClick={() => setViewingOrder(null)}
          style={modalBackdrop}
        >
          <div onClick={(e) => e.stopPropagation()} style={modalContainer}>
            <div style={modalHeader}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
                    {viewingOrder.factoryList || viewingOrder.orderId}
                  </h2>
                  {viewingOrder.poNumber && (
                    <span style={flBadge}>PO: {viewingOrder.poNumber}</span>
                  )}
                  {viewingOrder.unit && <span style={unitBadge}>{viewingOrder.unit}</span>}
                </div>
                <div style={{ marginTop: 6, fontSize: 12.5, color: "#475569", display: "flex", gap: 16, flexWrap: "wrap" }}>
                  <span><strong>Alias Name:</strong> {viewingOrder.aliasName || "-"}</span>
                  <span><strong>Country:</strong> {viewingOrder.country || "-"}</span>
                  <span><strong>Order Receive Date:</strong> {viewingOrder.orderDate || "-"}</span>
                  <span>
                    <strong>Order Punching Date:</strong>{" "}
                    {viewingOrder.orderPunchingDate ||
                      (viewingOrder.createdAt ? String(viewingOrder.createdAt).slice(0, 10) : "-")}
                  </span>
                  <span><strong>Production Date:</strong> {viewingOrder.productionDate || "-"}</span>
                  <span><strong>Ex-Factory Date:</strong> {viewingOrder.exFactoryDate || "-"}</span>
                  <span><strong>Unit:</strong> {viewingOrder.unit || "-"}</span>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => downloadFactoryListExcel(viewingOrder)}
                  style={downloadExcelBtn}
                >
                  Download Excel
                </button>
                <button
                  type="button"
                  onClick={() => downloadFactoryListPdf(viewingOrder)}
                  style={downloadPdfBtn}
                >
                  Download PDF / Print
                </button>
                <button
                  type="button"
                  onClick={() => setViewingOrder(null)}
                  style={closeModalBtn}
                >
                  ×
                </button>
              </div>
            </div>

            <div style={{ padding: 16, overflowY: "auto", maxHeight: "70vh" }}>
              {Array.isArray(viewingOrder.factoryItems) && viewingOrder.factoryItems.length > 0 ? (
                <div style={{ overflowX: "auto" }}>
                  <table data-no-enhance="true" style={tableStyle}>
                    <thead>
                      <tr>
                        <th style={{ ...thStyle, textAlign: "center" }}>Picture</th>
                        <th style={thStyle}>Item Code</th>
                        <th style={thStyle}>Description</th>
                        <th style={thStyle}>Buyer Code</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>L</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>W</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>H</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>Qty</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>CBM / Pc</th>
                        <th style={{ ...thStyle, textAlign: "center" }}>Total CBM</th>
                        <th style={thStyle}>Wood Finish</th>
                        <th style={thStyle}>Metal Finish</th>
                        <th style={thStyle}>Material</th>
                        <th style={thStyle}>Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewingOrder.factoryItems.map((it: FactoryListItem, i: number) => {
                        const woodFin =
                          it.woodFinish ?? (it.finish ? String(it.finish).split(" / ")[0] : "");
                        const metalFin =
                          it.metalFinish ??
                          (it.finish && String(it.finish).includes(" / ")
                            ? String(it.finish).split(" / ").slice(1).join(" / ")
                            : "");
                        return (
                        <tr key={it.id || i} style={{ background: i % 2 === 0 ? "#fff" : "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                          <td style={{ ...tdStyle, textAlign: "center" }}>
                            {it.picture ? (
                              <img
                                src={getAssetUrl(it.picture)}
                                alt="Product"
                                onClick={() => setPreviewImage(getAssetUrl(it.picture))}
                                style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6, border: "1px solid #cbd5e1", cursor: "pointer" }}
                              />
                            ) : (
                              "-"
                            )}
                          </td>
                          <td style={tdStyle}>{it.itemCode || "-"}</td>
                          <td style={{ ...tdStyle, whiteSpace: "pre-wrap", minWidth: 180 }}>{it.description || "-"}</td>
                          <td style={tdStyle}>{it.buyerCode || "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>{it.lengthCm ?? "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>{it.widthCm ?? "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>{it.heightCm ?? "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>{it.qty ?? "-"}</td>
                          <td style={{ ...tdStyle, textAlign: "center" }}>
                            {it.cbmPerPc !== null && it.cbmPerPc !== undefined ? Number(it.cbmPerPc).toFixed(3) : "-"}
                          </td>
                          <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#312e81" }}>
                            {it.totalCbm !== null && it.totalCbm !== undefined ? Number(it.totalCbm).toFixed(3) : "-"}
                          </td>
                          <td style={tdStyle}>{woodFin || "-"}</td>
                          <td style={tdStyle}>
                            <div>{metalFin || "-"}</div>
                            {it.finishImage && (
                              <img
                                src={getAssetUrl(it.finishImage)}
                                alt="Finish"
                                onClick={() => setPreviewImage(getAssetUrl(it.finishImage))}
                                style={{ width: 26, height: 26, objectFit: "cover", borderRadius: 4, border: "1px solid #cbd5e1", marginTop: 4, cursor: "pointer" }}
                              />
                            )}
                          </td>
                          <td style={tdStyle}>{it.material || "-"}</td>
                          <td style={{ ...tdStyle, whiteSpace: "pre-wrap", minWidth: 150 }}>{it.remarks || "-"}</td>
                        </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr style={{ background: "#f1f5f9", borderTop: "2px solid #cbd5e1" }}>
                        <td colSpan={7} style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>TOTAL</td>
                        <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>{viewingOrder.totalQty ?? 0}</td>
                        <td style={tdStyle} />
                        <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700, color: "#312e81" }}>
                          {Number(viewingOrder.totalCbm || 0).toFixed(3)}
                        </td>
                        <td colSpan={4} style={tdStyle} />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: 32, color: "#64748b" }}>
                  No line items recorded for this order.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Image Preview Lightbox */}
      {previewImage && (
        <div onClick={() => setPreviewImage(null)} style={{ ...modalBackdrop, zIndex: 10000 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 12, position: "relative" }}>
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              style={{ ...closeModalBtn, position: "absolute", top: -12, right: -12, background: "#0f172a", color: "#fff" }}
            >
              ×
            </button>
            <img
              src={previewImage}
              alt="Preview"
              style={{ maxWidth: "80vw", maxHeight: "80vh", objectFit: "contain", borderRadius: 8, display: "block" }}
            />
          </div>
        </div>
      )}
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

const primaryLinkBtn: React.CSSProperties = {
  background: "#4f46e5",
  color: "#ffffff",
  padding: "9px 18px",
  borderRadius: 8,
  fontSize: 13.5,
  fontWeight: 600,
  textDecoration: "none",
  boxShadow: "0 1px 2px rgba(79, 70, 229, 0.25)",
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
  maxWidth: 480,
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

const unitBadge: React.CSSProperties = {
  display: "inline-block",
  background: "#f1f5f9",
  color: "#334155",
  border: "1px solid #cbd5e1",
  padding: "2px 8px",
  borderRadius: 6,
  fontWeight: 600,
  fontSize: 11.5,
};

const itemsPillBtn: React.CSSProperties = {
  background: "#eff6ff",
  color: "#1d4ed8",
  border: "1px solid #bfdbfe",
  borderRadius: 999,
  padding: "3px 10px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const factoryListBtn: React.CSSProperties = {
  background: "#0f766e",
  color: "#ffffff",
  border: "1px solid #0f766e",
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const downloadExcelBtn: React.CSSProperties = {
  background: "#15803d",
  color: "#ffffff",
  border: "none",
  borderRadius: 6,
  padding: "6px 12px",
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const downloadPdfBtn: React.CSSProperties = {
  background: "#4f46e5",
  color: "#ffffff",
  border: "none",
  borderRadius: 6,
  padding: "6px 12px",
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const editLinkBtn: React.CSSProperties = {
  background: "#eef2ff",
  color: "#4338ca",
  border: "1px solid #c7d2fe",
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 12,
  fontWeight: 600,
  textDecoration: "none",
};

const deleteBtn: React.CSSProperties = {
  background: "#fef2f2",
  color: "#dc2626",
  border: "1px solid #fecaca",
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
};

const modalBackdrop: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(15, 23, 42, 0.65)",
  backdropFilter: "blur(3px)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 9999,
  padding: 20,
};

const modalContainer: React.CSSProperties = {
  background: "#ffffff",
  borderRadius: 12,
  width: "95vw",
  maxWidth: 1320,
  boxShadow: "0 20px 50px rgba(0, 0, 0, 0.3)",
  overflow: "hidden",
};

const modalHeader: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 16,
  padding: "16px 20px",
  borderBottom: "1px solid #e2e8f0",
  background: "#f8fafc",
};

const closeModalBtn: React.CSSProperties = {
  width: 30,
  height: 30,
  borderRadius: "50%",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#334155",
  fontSize: 18,
  fontWeight: 700,
  cursor: "pointer",
  lineHeight: 1,
};
