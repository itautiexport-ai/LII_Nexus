import React, { useEffect, useMemo, useRef, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { PurchaseItem } from "../../purchase/pages/ItemCreationPage";
import {
  materialInwardApi,
  MaterialInwardRecord,
} from "../../material-inward/api/materialInwardApi";

interface ScanLogRow {
  scanId: string;
  scannedAt: string;
  code: string;
  matched: boolean;
  materialName: string;
  groupName: string;
  subGroupName: string;
  unit: string;
  qtyAdded?: number;
}

function norm(v: any): string {
  return String(v || "").trim().toLowerCase();
}

function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function BarcodeReadingPage() {
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [inwards, setInwards] = useState<MaterialInwardRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [scanInput, setScanInput] = useState("");
  const [matchedItem, setMatchedItem] = useState<PurchaseItem | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<ScanLogRow[]>([]);

  // Auto-entry settings (ON by default so scanning immediately enters Inventory -> Stock List)
  const [autoEnterStock, setAutoEnterStock] = useState(true);
  const [scanQtyPerBeep, setScanQtyPerBeep] = useState("1");

  // Quick Inward fields for manual addition if needed
  const [quickQty, setQuickQty] = useState("1");
  const [quickUom, setQuickUom] = useState("");
  const [quickSupplier, setQuickSupplier] = useState("Store Barcode Scan");
  const [savingInward, setSavingInward] = useState(false);
  const [toast, setToast] = useState("");

  const inputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [itemsRes, inwardList] = await Promise.all([
        axiosInstance.get("/purchase/items").catch(() => ({ data: { data: [] } })),
        materialInwardApi.list().catch(() => []),
      ]);
      setPurchaseItems(Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : []);
      setInwards(Array.isArray(inwardList) ? inwardList : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    setTimeout(() => inputRef.current?.focus(), 150);
  }, []);

  const getAvailableStockForItem = (item: PurchaseItem): number => {
    const code = norm(item.item_code);
    const name = norm(item.material_name);
    const pkgUnit = norm(item.packaging_unit);
    const ppp = num(item.pieces_per_packaging);

    let total = 0;
    for (const rec of inwards) {
      if (rec.status === "Rejected") continue;
      const matches =
        (code && norm(rec.itemCode) === code) ||
        (name && norm(rec.materialName) === name);
      if (!matches) continue;
      const q = num(rec.quantityReceived);
      total += pkgUnit && norm(rec.uom) === pkgUnit && ppp > 0 ? q * ppp : q;
    }
    return total;
  };

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim();
    if (!raw) return;

    const q = norm(raw);
    const found = purchaseItems.find(
      (it) =>
        norm(it.item_code) === q ||
        norm(it.alias_code) === q ||
        norm(it.material_name) === q ||
        norm(it.id) === q
    );

    setScanInput("");

    if (found) {
      setMatchedItem(found);
      setNotFoundCode(null);
      const preferredUnit = found.packaging_unit || found.stock_unit || "Pcs";
      const addQty = Math.max(0.001, num(scanQtyPerBeep) || 1);
      setQuickQty(String(addQty));
      setQuickUom(preferredUnit);

      const scanId = `scan-${Date.now()}`;
      setScanHistory((prev) => [
        {
          scanId,
          scannedAt: new Date().toLocaleTimeString(),
          code: found.item_code || raw,
          matched: true,
          materialName: found.material_name,
          groupName: found.group_name || "—",
          subGroupName: found.sub_group_name || "—",
          unit: preferredUnit,
          qtyAdded: autoEnterStock ? addQty : undefined,
        },
        ...prev.slice(0, 49),
      ]);

      if (autoEnterStock) {
        try {
          setSavingInward(true);
          const created = await materialInwardApi.create({
            itemCode: found.item_code || null,
            materialName: found.material_name,
            quantityReceived: addQty,
            uom: preferredUnit,
            supplierName: quickSupplier.trim() || "Store Barcode Scan",
            photoUrl: found.image_url || null,
            remarks: "Auto-entered via Store -> Barcode Reading",
            status: "Approved",
          });
          setInwards((prev) => [created, ...prev]);
          showToast(
            `Auto-entered +${addQty} ${preferredUnit} of "${found.material_name}" into Inventory Stock List!`
          );
        } catch (err: any) {
          alert(err?.response?.data?.message || "Barcode matched, but failed to auto-enter stock.");
        } finally {
          setSavingInward(false);
        }
      }
    } else {
      setMatchedItem(null);
      setNotFoundCode(raw);
      setScanHistory((prev) => [
        {
          scanId: `scan-${Date.now()}`,
          scannedAt: new Date().toLocaleTimeString(),
          code: raw,
          matched: false,
          materialName: "Item not found in Item Creation",
          groupName: "—",
          subGroupName: "—",
          unit: "—",
        },
        ...prev.slice(0, 49),
      ]);
    }

    inputRef.current?.focus();
  };

  const handleQuickAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedItem) return;
    const qtyVal = num(quickQty);
    if (qtyVal <= 0) {
      alert("Please enter a valid quantity.");
      return;
    }

    try {
      setSavingInward(true);
      await materialInwardApi.create({
        itemCode: matchedItem.item_code || null,
        materialName: matchedItem.material_name,
        quantityReceived: qtyVal,
        uom: quickUom || matchedItem.stock_unit || "Pcs",
        supplierName: quickSupplier.trim() || "Store Barcode Scan",
        photoUrl: matchedItem.image_url || null,
        remarks: "Added via Store -> Barcode Reading",
        status: "Approved",
      });
      showToast(`Added ${qtyVal} ${quickUom || matchedItem.stock_unit || "Pcs"} to Inventory!`);
      setScanHistory((prev) =>
        prev.map((row, idx) => (idx === 0 ? { ...row, qtyAdded: qtyVal } : row))
      );
      await loadData();
      inputRef.current?.focus();
    } catch (err: any) {
      alert(err?.response?.data?.message || "Failed to add stock.");
    } finally {
      setSavingInward(false);
    }
  };

  const availableUnitsForMatched = useMemo(() => {
    if (!matchedItem) return ["Pcs"];
    const set = new Set<string>();
    if (matchedItem.stock_unit) set.add(matchedItem.stock_unit);
    if (matchedItem.packaging_unit) set.add(matchedItem.packaging_unit);
    if (set.size === 0) set.add("Pcs");
    return Array.from(set);
  }, [matchedItem]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1240,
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
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
          Store / Barcode Reading
        </div>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
          Barcode Reading
        </h1>
      </div>

      {/* Scanner Input Card */}
      <form
        onSubmit={handleScanSubmit}
        style={{
          background: "#FFFFFF",
          border: "2px solid #0F766E",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 22,
          boxShadow: "0 4px 14px rgba(15, 118, 110, 0.08)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 10,
          }}
        >
          <label
            style={{
              fontSize: 12,
              fontWeight: 800,
              color: "#0F766E",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Scan Barcode / Enter Item Code
          </label>

          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12.5,
                fontWeight: 700,
                color: autoEnterStock ? "#047857" : "#64748B",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={autoEnterStock}
                onChange={(e) => setAutoEnterStock(e.target.checked)}
              />
              Auto-Enter into Inventory Stock List on Scan
            </label>

            {autoEnterStock && (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#475569" }}>Qty / Scan:</span>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  value={scanQtyPerBeep}
                  onChange={(e) => setScanQtyPerBeep(e.target.value)}
                  style={{
                    width: 68,
                    height: 30,
                    padding: "0 8px",
                    borderRadius: 6,
                    border: "1px solid #CBD5E1",
                    fontSize: 12.5,
                    fontWeight: 700,
                  }}
                />
              </div>
            )}
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            ref={inputRef}
            type="text"
            autoFocus
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder="Focus here and scan with barcode scanner or type Item Code..."
            style={{
              flex: "1 1 320px",
              height: 44,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 15,
              fontWeight: 600,
              color: "#0F172A",
              outline: "none",
            }}
          />
          <button
            type="submit"
            disabled={loading}
            style={{
              height: 44,
              padding: "0 24px",
              borderRadius: 8,
              border: "none",
              background: "#0F766E",
              color: "#FFFFFF",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Read Barcode
          </button>
        </div>
      </form>

      {/* Not Found Warning */}
      {notFoundCode && (
        <div
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#B91C1C",
            borderRadius: 10,
            padding: "14px 18px",
            marginBottom: 20,
            fontSize: 13.5,
            fontWeight: 600,
          }}
        >
          No item found for code <strong>"{notFoundCode}"</strong> in Purchase → Item Creation.
        </div>
      )}

      {/* Matched Item Details + Quick Stock Entry */}
      {matchedItem && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 14,
            padding: "22px 24px",
            marginBottom: 22,
            boxShadow: "0 2px 10px rgba(15, 23, 42, 0.05)",
          }}
        >
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
            <div
              style={{
                width: 110,
                height: 110,
                borderRadius: 10,
                border: "1px solid #E2E8F0",
                background: "#F8FAFC",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                flexShrink: 0,
              }}
            >
              {matchedItem.image_url ? (
                <img
                  src={matchedItem.image_url}
                  alt={matchedItem.material_name}
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              ) : (
                <span style={{ fontSize: 11, color: "#94A3B8" }}>No Image</span>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 260 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                <span
                  style={{
                    background: "#EFF6FF",
                    color: "#1D4ED8",
                    padding: "3px 9px",
                    borderRadius: 6,
                    fontFamily: "monospace",
                    fontSize: 13,
                    fontWeight: 800,
                  }}
                >
                  {matchedItem.item_code || "No Code"}
                </span>
                <span
                  style={{
                    background: "#ECFDF5",
                    color: "#047857",
                    border: "1px solid #A7F3D0",
                    padding: "3px 10px",
                    borderRadius: 999,
                    fontSize: 12.5,
                    fontWeight: 800,
                  }}
                >
                  Available: {getAvailableStockForItem(matchedItem).toLocaleString("en-IN")}{" "}
                  {matchedItem.stock_unit || "Pcs"}
                </span>
              </div>

              <h2 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 800, color: "#0F172A" }}>
                {matchedItem.material_name}
              </h2>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                  gap: 10,
                  fontSize: 12.5,
                  color: "#475569",
                }}
              >
                <div>
                  Group: <strong style={{ color: "#0F172A" }}>{matchedItem.group_name || "—"}</strong>
                </div>
                <div>
                  Sub Group: <strong style={{ color: "#0F172A" }}>{matchedItem.sub_group_name || "—"}</strong>
                </div>
                <div>
                  Store / Rack:{" "}
                  <strong style={{ color: "#0F172A" }}>
                    {[matchedItem.store_location, matchedItem.rack_almirah].filter(Boolean).join(" / ") || "—"}
                  </strong>
                </div>
                <div>
                  Base Unit: <strong style={{ color: "#0F172A" }}>{matchedItem.stock_unit || "—"}</strong>
                </div>
                {matchedItem.packaging_unit && (
                  <div>
                    Packaging:{" "}
                    <strong style={{ color: "#0F172A" }}>
                      {matchedItem.packaging_unit}
                      {matchedItem.pieces_per_packaging ? ` (${matchedItem.pieces_per_packaging} / pkg)` : ""}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Add to Inventory Stock */}
          <form
            onSubmit={handleQuickAddStock}
            style={{
              marginTop: 18,
              paddingTop: 16,
              borderTop: "1px solid #F1F5F9",
              display: "flex",
              alignItems: "flex-end",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ width: 130 }}>
              <label style={miniLabel}>Qty to Add</label>
              <input
                type="number"
                step="any"
                min="0.001"
                required
                value={quickQty}
                onChange={(e) => setQuickQty(e.target.value)}
                style={miniInput}
              />
            </div>

            <div style={{ width: 150 }}>
              <label style={miniLabel}>Unit</label>
              <select
                value={quickUom}
                onChange={(e) => setQuickUom(e.target.value)}
                style={miniInput}
              >
                {availableUnitsForMatched.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ flex: "1 1 200px" }}>
              <label style={miniLabel}>Supplier / Source</label>
              <input
                type="text"
                value={quickSupplier}
                onChange={(e) => setQuickSupplier(e.target.value)}
                style={miniInput}
              />
            </div>

            <button
              type="submit"
              disabled={savingInward}
              style={{
                height: 36,
                padding: "0 18px",
                borderRadius: 8,
                border: "none",
                background: "#059669",
                color: "#FFFFFF",
                fontSize: 13,
                fontWeight: 700,
                cursor: savingInward ? "wait" : "pointer",
              }}
            >
              {savingInward ? "Saving..." : "+ Add to Inventory"}
            </button>
          </form>
        </div>
      )}

      {/* Recent Scans Table */}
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
            padding: "12px 18px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            fontSize: 14,
            fontWeight: 700,
            color: "#0F172A",
          }}
        >
          Recent Scans ({scanHistory.length})
        </div>
        <div style={{ overflowX: "auto" }}>
          <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={thStyle}>Time</th>
                <th style={thStyle}>Scanned Code</th>
                <th style={thStyle}>Material Name</th>
                <th style={thStyle}>Group</th>
                <th style={thStyle}>Sub Group</th>
                <th style={thStyle}>Status</th>
              </tr>
            </thead>
            <tbody>
              {scanHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: 28, textAlign: "center", color: "#64748B" }}>
                    Ready to scan. Scan any item barcode above.
                  </td>
                </tr>
              ) : (
                scanHistory.map((row) => (
                  <tr key={row.scanId} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>{row.scannedAt}</td>
                    <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>{row.code}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{row.materialName}</td>
                    <td style={tdStyle}>{row.groupName}</td>
                    <td style={tdStyle}>{row.subGroupName}</td>
                    <td style={tdStyle}>
                      {row.matched ? (
                        <span
                          style={{
                            padding: "3px 9px",
                            borderRadius: 999,
                            background: "#ECFDF5",
                            color: "#047857",
                            fontSize: 11.5,
                            fontWeight: 700,
                          }}
                        >
                          {row.qtyAdded ? `Added +${row.qtyAdded}` : "Matched"}
                        </span>
                      ) : (
                        <span
                          style={{
                            padding: "3px 9px",
                            borderRadius: 999,
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 11.5,
                            fontWeight: 700,
                          }}
                        >
                          Not Found
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const miniLabel: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 4,
  textTransform: "uppercase",
};

const miniInput: React.CSSProperties = {
  width: "100%",
  height: 36,
  padding: "0 10px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "10px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "middle",
};
