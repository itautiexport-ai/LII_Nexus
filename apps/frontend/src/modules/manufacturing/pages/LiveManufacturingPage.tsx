import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { orderInHandApi, OrderInHandRecord, FactoryListItem } from "../../ordermanagement/api/orderInHandApi";

interface StageDef {
  key: string;
  label: string;
  group: string;
  groupBg: string;
  groupColor: string;
}

const STAGES: StageDef[] = [
  { key: "wood_completed", label: "Completed by Wood Store", group: "Wood Store", groupBg: "#FEF3C7", groupColor: "#92400E" },
  { key: "ms_received", label: "Received by Machine Shop", group: "Machine Shop", groupBg: "#DBEAFE", groupColor: "#1E40AF" },
  { key: "ms_completed", label: "Completed by Machine Shop", group: "Machine Shop", groupBg: "#DBEAFE", groupColor: "#1E40AF" },
  { key: "asm_received", label: "Received by Assembly", group: "Assembly", groupBg: "#E0E7FF", groupColor: "#3730A3" },
  { key: "asm_completed", label: "Completed by Assembly", group: "Assembly", groupBg: "#E0E7FF", groupColor: "#3730A3" },
  { key: "sand_received", label: "Received by Sanding", group: "Sanding", groupBg: "#FFEDD5", groupColor: "#9A3412" },
  { key: "sand_completed", label: "Completed by Sanding", group: "Sanding", groupBg: "#FFEDD5", groupColor: "#9A3412" },
  { key: "fin_received", label: "Received by Finishing", group: "Finishing", groupBg: "#F3E8FF", groupColor: "#6B21A8" },
  { key: "fin_completed", label: "Completed by Finishing", group: "Finishing", groupBg: "#F3E8FF", groupColor: "#6B21A8" },
  { key: "qc_received", label: "Received by Final QC", group: "Final QC", groupBg: "#FCE7F3", groupColor: "#9D174D" },
  { key: "pkg_handover", label: "Handover to Packaging", group: "Final QC", groupBg: "#FCE7F3", groupColor: "#9D174D" },
  { key: "pkg_received", label: "Received by Packaging", group: "Packaging", groupBg: "#DCFCE7", groupColor: "#166534" },
  { key: "packed", label: "Packed", group: "Packaging", groupBg: "#DCFCE7", groupColor: "#166534" },
];

const SHOP_GROUPS = (() => {
  const groups: Array<{ group: string; span: number; bg: string; color: string }> = [];
  for (const s of STAGES) {
    const last = groups[groups.length - 1];
    if (last && last.group === s.group) {
      last.span += 1;
    } else {
      groups.push({ group: s.group, span: 1, bg: s.groupBg, color: s.groupColor });
    }
  }
  return groups;
})();

interface StageProgress {
  qty: number;
  locked: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

interface SkuRow {
  rowKey: string;
  orderId: string;
  itemId: string;
  orderNumber: string;
  poNumber: string;
  itemCode: string;
  buyer: string;
  buyerCode: string;
  image: string;
  productName: string;
  qty: number;
}

export default function LiveManufacturingPage() {
  const user = useAuthStore((s: any) => s.user);
  const isAdmin =
    Array.isArray(user?.roles) &&
    user.roles.some((r: string) => r === "System Admin" || r === "Admin");

  const [orders, setOrders] = useState<OrderInHandRecord[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, { stages: Record<string, StageProgress> }>>({});
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [savingCell, setSavingCell] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [orderFilter, setOrderFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "IN_PROGRESS" | "PACKED">("ALL");
  const [zoomImage, setZoomImage] = useState<string | null>(null);
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordList, progRes] = await Promise.all([
        orderInHandApi.getAll().catch(() => [] as OrderInHandRecord[]),
        axiosInstance
          .get("/catalogue/live-manufacturing")
          .then((r) => r.data?.data || {})
          .catch(() => ({})),
      ]);
      setOrders(Array.isArray(ordList) ? ordList : []);
      setProgressMap(progRes && typeof progRes === "object" ? progRes : {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Flatten orders -> SKU rows preserving exact Add Order sequence
  const skuRows = useMemo<SkuRow[]>(() => {
    const rows: SkuRow[] = [];
    orders.forEach((ord) => {
      const items: FactoryListItem[] = Array.isArray(ord.factoryItems) ? ord.factoryItems : [];
      const orderNumber = ord.factoryList || ord.orderId || "—";
      const buyer = ord.aliasName || ord.customerName || "—";
      items.forEach((it, idx) => {
        const itemId = String(it.id || `idx_${idx}`);
        rows.push({
          rowKey: `${ord.id}::${itemId}`,
          orderId: ord.id,
          itemId,
          orderNumber,
          poNumber: ord.poNumber || "",
          itemCode: String(it.itemCode || "—"),
          buyer,
          buyerCode: String(it.buyerCode || "—"),
          image: String(it.picture || ""),
          productName: String(it.description || "—"),
          qty: Math.max(0, Number(it.qty || 0) || 0),
        });
      });
    });
    return rows;
  }, [orders]);

  const orderOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; label: string }> = [];
    orders.forEach((o) => {
      if (!Array.isArray(o.factoryItems) || o.factoryItems.length === 0) return;
      if (seen.has(o.id)) return;
      seen.add(o.id);
      list.push({
        id: o.id,
        label: `${o.factoryList || o.orderId}${o.aliasName || o.customerName ? ` — ${o.aliasName || o.customerName}` : ""}`,
      });
    });
    return list;
  }, [orders]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skuRows.filter((r) => {
      if (orderFilter !== "ALL" && r.orderId !== orderFilter) return false;
      const packedStage = progressMap[r.rowKey]?.stages?.packed;
      const isPacked = Boolean(packedStage?.locked) || (r.qty > 0 && (packedStage?.qty || 0) >= r.qty);
      if (statusFilter === "PACKED" && !isPacked) return false;
      if (statusFilter === "IN_PROGRESS" && isPacked) return false;
      if (!q) return true;
      return (
        r.orderNumber.toLowerCase().includes(q) ||
        r.poNumber.toLowerCase().includes(q) ||
        r.itemCode.toLowerCase().includes(q) ||
        r.buyer.toLowerCase().includes(q) ||
        r.buyerCode.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q)
      );
    });
  }, [skuRows, orderFilter, statusFilter, search, progressMap]);

  const handleSaveStage = async (row: SkuRow, stageKey: string, rawInput: string) => {
    const cellId = `${row.rowKey}::${stageKey}`;
    const parsed = Math.max(0, Number(rawInput || 0) || 0);
    if (row.qty > 0 && parsed > row.qty) {
      alert(`Quantity cannot exceed Order Qty (${row.qty}).`);
      return;
    }

    setSavingCell(cellId);
    try {
      const res = await axiosInstance.put("/catalogue/live-manufacturing/stage", {
        orderId: row.orderId,
        itemId: row.itemId,
        stageKey,
        qty: parsed,
        orderQty: row.qty,
      });
      const updatedStages = res.data?.data?.stages;
      const updatedStage: StageProgress | undefined = res.data?.data?.stage;
      if (updatedStages) {
        setProgressMap((prev) => ({
          ...prev,
          [row.rowKey]: { stages: updatedStages },
        }));
      }
      setDraftValues((prev) => {
        const next = { ...prev };
        delete next[cellId];
        return next;
      });
      if (updatedStage?.locked) {
        showToast("Stage completed & seized (locked)");
      } else {
        showToast("Stage quantity saved");
      }
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not update stage quantity.");
    } finally {
      setSavingCell("");
    }
  };

  const handleAdminUnlock = async (row: SkuRow, stageKey: string) => {
    if (!isAdmin) return;
    if (!confirm("Unlock this seized stage for editing?")) return;
    const cellId = `${row.rowKey}::${stageKey}`;
    setSavingCell(cellId);
    try {
      const res = await axiosInstance.put("/catalogue/live-manufacturing/stage", {
        orderId: row.orderId,
        itemId: row.itemId,
        stageKey,
        orderQty: row.qty,
        forceUnlock: true,
      });
      const updatedStages = res.data?.data?.stages;
      if (updatedStages) {
        setProgressMap((prev) => ({
          ...prev,
          [row.rowKey]: { stages: updatedStages },
        }));
      }
      showToast("Stage unlocked by System Admin");
    } catch {
      alert("Could not unlock stage.");
    } finally {
      setSavingCell("");
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "22px 28px 56px",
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
            zIndex: 1200,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.2)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Image Lightbox */}
      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1300,
            background: "rgba(15, 23, 42, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            cursor: "zoom-out",
          }}
        >
          <img
            src={zoomImage}
            alt="Product"
            style={{
              maxWidth: "90vw",
              maxHeight: "85vh",
              borderRadius: 12,
              background: "#FFFFFF",
              padding: 8,
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
            }}
          />
        </div>
      )}

      {/* Breadcrumb & Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 18,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 6 }}>
            Manufacturing Insight <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 500 }}>Production Tracker</span>
          </div>
          <h1 style={{ fontSize: 25, fontWeight: 800, margin: 0, letterSpacing: "-0.02em" }}>
            Production Tracker
          </h1>
        </div>

        <button
          type="button"
          onClick={loadAll}
          style={{
            height: 36,
            padding: "0 15px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            background: "#FFFFFF",
            color: "#334155",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          ↻ Refresh
        </button>
      </div>

      {/* Filters Bar */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "12px 16px",
          marginBottom: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: 1 }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Order No, Item Code, Buyer, Buyer Code or Product..."
            style={{
              height: 36,
              width: 310,
              maxWidth: "100%",
              padding: "0 12px",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
              fontSize: 13,
              outline: "none",
            }}
          />

          <select
            data-no-enhance="true"
            value={orderFilter}
            onChange={(e) => setOrderFilter(e.target.value)}
            style={{
              height: 36,
              padding: "0 10px",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
              fontSize: 13,
              color: "#0F172A",
              background: "#FFFFFF",
              cursor: "pointer",
            }}
          >
            <option value="ALL">All Orders ({orderOptions.length})</option>
            {orderOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>

          <div style={{ display: "inline-flex", background: "#F1F5F9", padding: 3, borderRadius: 8 }}>
            {(
              [
                { k: "ALL", label: "All" },
                { k: "IN_PROGRESS", label: "In Production" },
                { k: "PACKED", label: "Packed" },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setStatusFilter(t.k)}
                style={{
                  padding: "5px 12px",
                  borderRadius: 6,
                  border: "none",
                  background: statusFilter === t.k ? "#FFFFFF" : "transparent",
                  color: statusFilter === t.k ? "#0F172A" : "#64748B",
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: statusFilter === t.k ? "0 1px 2px rgba(15,23,42,0.08)" : "none",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 500 }}>
          Showing <strong style={{ color: "#0F172A" }}>{filteredRows.length}</strong> SKU{filteredRows.length === 1 ? "" : "s"}
        </div>
      </div>

      {/* Main Production Handover Board */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.05)",
        }}
      >
        {loading ? (
          <div style={{ padding: 56, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading live manufacturing orders...
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: 56, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No punched order SKUs found. Punch orders from <strong>Order Management → Add Order</strong> to track them here.
          </div>
        ) : (
          <div style={{ overflowX: "auto", maxHeight: "calc(100vh - 300px)", overflowY: "auto" }}>
            <table
              data-no-enhance="true"
              style={{
                width: "100%",
                borderCollapse: "separate",
                borderSpacing: 0,
                fontSize: 12.5,
              }}
            >
              <thead>
                {/* Group Header Row */}
                <tr>
                  <th
                    colSpan={7}
                    style={{
                      position: "sticky",
                      top: 0,
                      zIndex: 20,
                      background: "#0F172A",
                      color: "#FFFFFF",
                      padding: "9px 14px",
                      textAlign: "left",
                      fontSize: 11.5,
                      fontWeight: 700,
                      letterSpacing: "0.05em",
                      textTransform: "uppercase",
                      borderRight: "2px solid #334155",
                    }}
                  >
                    Order &amp; SKU Details (From Add Order)
                  </th>
                  {SHOP_GROUPS.map((g) => (
                    <th
                      key={g.group}
                      colSpan={g.span}
                      style={{
                        position: "sticky",
                        top: 0,
                        zIndex: 15,
                        background: g.bg,
                        color: g.color,
                        padding: "9px 10px",
                        textAlign: "center",
                        fontSize: 11.5,
                        fontWeight: 800,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        borderBottom: "1px solid #CBD5E1",
                        borderRight: "1.5px solid #CBD5E1",
                      }}
                    >
                      {g.group}
                    </th>
                  ))}
                </tr>

                {/* Column Header Row */}
                <tr>
                  {[
                    { label: "Order No.", w: 126 },
                    { label: "Item Code", w: 110 },
                    { label: "Buyer", w: 118 },
                    { label: "Buyer Code", w: 105 },
                    { label: "Image", w: 66 },
                    { label: "Product Name", w: 185 },
                    { label: "Qty", w: 66 },
                  ].map((col, idx) => (
                    <th
                      key={col.label}
                      style={{
                        position: "sticky",
                        top: 34,
                        zIndex: 18,
                        minWidth: col.w,
                        padding: "9px 10px",
                        background: "#F8FAFC",
                        color: "#334155",
                        fontSize: 11.5,
                        fontWeight: 700,
                        textAlign: col.label === "Qty" || col.label === "Image" ? "center" : "left",
                        borderBottom: "2px solid #CBD5E1",
                        borderRight: idx === 6 ? "2px solid #94A3B8" : "1px solid #E2E8F0",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {col.label}
                    </th>
                  ))}

                  {STAGES.map((st) => (
                    <th
                      key={st.key}
                      style={{
                        position: "sticky",
                        top: 34,
                        zIndex: 14,
                        minWidth: 152,
                        padding: "8px 8px",
                        background: "#F8FAFC",
                        color: "#1E293B",
                        fontSize: 11,
                        fontWeight: 700,
                        textAlign: "center",
                        lineHeight: 1.3,
                        borderBottom: "2px solid #CBD5E1",
                        borderRight: "1px solid #E2E8F0",
                      }}
                    >
                      {st.label}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {filteredRows.map((row, rowIdx) => {
                  const rowStages = progressMap[row.rowKey]?.stages || {};
                  const rowBg = rowIdx % 2 === 0 ? "#FFFFFF" : "#FAFBFD";

                  return (
                    <tr key={row.rowKey} style={{ background: rowBg }}>
                      {/* Order Number */}
                      <td
                        style={{
                          padding: "10px 10px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          verticalAlign: "middle",
                        }}
                      >
                        <div style={{ fontWeight: 700, color: "#312E81", whiteSpace: "nowrap" }}>{row.orderNumber}</div>
                        {row.poNumber && (
                          <div style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>PO: {row.poNumber}</div>
                        )}
                      </td>

                      {/* Item Code */}
                      <td
                        style={{
                          padding: "10px 10px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          fontWeight: 700,
                          color: "#0F172A",
                          verticalAlign: "middle",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {row.itemCode}
                      </td>

                      {/* Buyer */}
                      <td
                        style={{
                          padding: "10px 10px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          color: "#334155",
                          fontWeight: 600,
                          verticalAlign: "middle",
                        }}
                      >
                        {row.buyer}
                      </td>

                      {/* Buyer Code */}
                      <td
                        style={{
                          padding: "10px 10px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          color: "#475569",
                          fontWeight: 500,
                          verticalAlign: "middle",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {row.buyerCode}
                      </td>

                      {/* Image */}
                      <td
                        style={{
                          padding: "8px 8px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          textAlign: "center",
                          verticalAlign: "middle",
                        }}
                      >
                        {row.image ? (
                          <img
                            src={getAssetUrl(row.image)}
                            alt={row.itemCode}
                            onClick={() => setZoomImage(getAssetUrl(row.image))}
                            style={{
                              width: 44,
                              height: 44,
                              objectFit: "cover",
                              borderRadius: 7,
                              border: "1px solid #E2E8F0",
                              cursor: "zoom-in",
                              display: "block",
                              margin: "0 auto",
                            }}
                          />
                        ) : (
                          <span style={{ fontSize: 11, color: "#94A3B8" }}>—</span>
                        )}
                      </td>

                      {/* Product Name */}
                      <td
                        style={{
                          padding: "10px 10px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "1px solid #E2E8F0",
                          color: "#1E293B",
                          fontWeight: 500,
                          verticalAlign: "middle",
                          lineHeight: 1.35,
                        }}
                      >
                        {row.productName}
                      </td>

                      {/* Order Quantity */}
                      <td
                        style={{
                          padding: "10px 8px",
                          borderBottom: "1px solid #E2E8F0",
                          borderRight: "2px solid #94A3B8",
                          textAlign: "center",
                          verticalAlign: "middle",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: 99,
                            background: "#EEF2FF",
                            color: "#3730A3",
                            fontWeight: 800,
                            fontSize: 13,
                          }}
                        >
                          {row.qty}
                        </span>
                      </td>

                      {/* 13 Production Handover Stages */}
                      {STAGES.map((st) => {
                        const cellId = `${row.rowKey}::${st.key}`;
                        const saved = rowStages[st.key];
                        const savedQty = Number(saved?.qty || 0);
                        const isLocked = Boolean(saved?.locked);
                        const draft = draftValues[cellId];
                        const displayVal = draft !== undefined ? draft : savedQty > 0 ? String(savedQty) : "";
                        const liveQty = draft !== undefined ? Number(draft || 0) || 0 : savedQty;
                        const pendingQty = Math.max(0, row.qty - liveQty);
                        const hasUnsaved = draft !== undefined && Number(draft || 0) !== savedQty;
                        const isSaving = savingCell === cellId;

                        return (
                          <td
                            key={st.key}
                            style={{
                              padding: "8px 8px",
                              borderBottom: "1px solid #E2E8F0",
                              borderRight: "1px solid #E2E8F0",
                              background: isLocked ? "#ECFDF5" : liveQty > 0 ? "#FFFBEB" : undefined,
                              verticalAlign: "middle",
                            }}
                          >
                            {isLocked ? (
                              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                                <div
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    padding: "4px 10px",
                                    borderRadius: 7,
                                    background: "#D1FAE5",
                                    color: "#065F46",
                                    fontSize: 12,
                                    fontWeight: 800,
                                  }}
                                >
                                  <span>🔒</span>
                                  <span>
                                    {savedQty} / {row.qty}
                                  </span>
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <span style={{ fontSize: 10.5, fontWeight: 700, color: "#047857" }}>
                                    Pending: 0 • Seized
                                  </span>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => handleAdminUnlock(row, st.key)}
                                      title="Admin Only: Unlock stage"
                                      style={{
                                        border: "none",
                                        background: "transparent",
                                        color: "#4338CA",
                                        fontSize: 10.5,
                                        fontWeight: 700,
                                        cursor: "pointer",
                                        padding: 0,
                                        textDecoration: "underline",
                                      }}
                                    >
                                      Unlock
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={displayVal}
                                    disabled={isSaving}
                                    placeholder="Qty"
                                    onChange={(e) => {
                                      const digits = e.target.value.replace(/\D/g, "");
                                      setDraftValues((prev) => ({ ...prev, [cellId]: digits }));
                                      if (digits === "" && savedQty > 0) {
                                        handleSaveStage(row, st.key, "0");
                                      }
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        handleSaveStage(row, st.key, displayVal);
                                      }
                                    }}
                                    style={{
                                      width: "100%",
                                      minWidth: 56,
                                      height: 30,
                                      padding: "0 8px",
                                      border: hasUnsaved ? "1.5px solid #4338CA" : "1px solid #CBD5E1",
                                      borderRadius: 6,
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      color: "#0F172A",
                                      background: "#FFFFFF",
                                      textAlign: "center",
                                      outline: "none",
                                    }}
                                  />
                                  <button
                                    type="button"
                                    disabled={isSaving || !hasUnsaved}
                                    onClick={() => handleSaveStage(row, st.key, displayVal)}
                                    title="Save quantity"
                                    style={{
                                      height: 30,
                                      minWidth: 30,
                                      padding: "0 7px",
                                      borderRadius: 6,
                                      border: "none",
                                      background: hasUnsaved ? "#4338CA" : "#E2E8F0",
                                      color: hasUnsaved ? "#FFFFFF" : "#94A3B8",
                                      fontSize: 12,
                                      fontWeight: 700,
                                      cursor: hasUnsaved ? "pointer" : "default",
                                    }}
                                  >
                                    {isSaving ? "…" : "✓"}
                                  </button>
                                </div>
                                <div
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    fontSize: 10.5,
                                    fontWeight: 600,
                                    color: pendingQty > 0 ? "#B45309" : "#047857",
                                    padding: "0 2px",
                                  }}
                                >
                                  <span>Pending: {pendingQty}</span>
                                  <span>Done: {liveQty}</span>
                                </div>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
