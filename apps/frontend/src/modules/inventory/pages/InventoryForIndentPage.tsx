import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import * as XLSX from "xlsx";
import {
  buildImsLedger,
  fetchAllImsRawData,
  formatImsQty,
  getZoneStyle,
  ImsLedgerItem,
} from "../utils/imsEngine";

export default function InventoryForIndentPage() {
  const navigate = useNavigate();
  const [ledger, setLedger] = useState<ImsLedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [includeZeroMaxZeroStock, setIncludeZeroMaxZeroStock] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const raw = await fetchAllImsRawData();
      setLedger(buildImsLedger(raw));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Exact Google Sheet `For Indent` formula: `Select A,B,C,I,M where M < I`
  const shortlist = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledger.filter((it) => {
      const belowMax = it.maxLevel > 0 && it.availableBaseQty < it.maxLevel;
      const zeroStock = includeZeroMaxZeroStock && it.availableBaseQty < 1;
      if (!belowMax && !zeroStock) return false;
      if (!q) return true;
      return [it.itemCode, it.materialName, it.groupName, it.subGroupName]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [ledger, search, includeZeroMaxZeroStock]);

  const getSuggestedQty = (it: ImsLedgerItem): number => {
    if (it.standardOrderQty && it.standardOrderQty > 0) return it.standardOrderQty;
    const shortfall = Math.max(0, it.maxLevel - it.availableBaseQty);
    return shortfall > 0 ? Math.ceil(shortfall) : 1;
  };

  const toggleAll = (checked: boolean) => {
    const next: Record<string, boolean> = {};
    if (checked) {
      shortlist.forEach((it) => {
        next[it.key] = true;
      });
    }
    setSelectedKeys(next);
  };

  const selectedItems = useMemo(
    () => shortlist.filter((it) => selectedKeys[it.key]),
    [shortlist, selectedKeys]
  );

  const handleSendToIndentCreation = () => {
    const targetList = selectedItems.length > 0 ? selectedItems : shortlist;
    if (targetList.length === 0) {
      alert("No low-stock items available for Indent.");
      return;
    }

    const prefillItems = targetList.map((it) => {
      const reqQty =
        qtyOverrides[it.key] !== undefined && qtyOverrides[it.key] !== ""
          ? qtyOverrides[it.key]
          : String(getSuggestedQty(it));
      return {
        itemCode: it.itemCode,
        itemDescription: it.materialName,
        specification: it.description || `${it.groupName} / ${it.subGroupName}`,
        uom: it.baseUnit,
        requiredQty: reqQty,
        remarks: `IMS Auto-Indent (Avail: ${it.availableBaseQty}, MAX: ${it.maxLevel})`,
      };
    });

    navigate("/admin/purchase/indent", { state: { prefillItems } });
  };

  const handleExportExcel = () => {
    const rows = shortlist.map((it) => ({
      "Item Code": it.itemCode,
      Description: it.materialName,
      "Group / Sub-Group": `${it.groupName} / ${it.subGroupName}`,
      "Max Level": it.maxLevel,
      "Indent Stock (Available)": it.availableBaseQty,
      "Shortfall (Max - Avail)": Math.max(0, Number((it.maxLevel - it.availableBaseQty).toFixed(3))),
      "Ordered in Approved PO": it.orderedQty,
      "Suggested Order Qty":
        qtyOverrides[it.key] !== undefined && qtyOverrides[it.key] !== ""
          ? Number(qtyOverrides[it.key])
          : getSuggestedQty(it),
      Unit: it.baseUnit,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "For_Indent");
    XLSX.writeFile(wb, `IMS_For_Indent_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 26px 60px",
        maxWidth: 1480,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Inventory / For Indent (Auto Low-Stock Reorder List)
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
            For Indent — Items Below MAX Level ({shortlist.length})
          </h1>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link
            to="/admin/inventory/stock-list"
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            ← Back to IMS Sheet
          </Link>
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
            onClick={handleSendToIndentCreation}
            disabled={shortlist.length === 0}
            style={{
              height: 36,
              padding: "0 16px",
              borderRadius: 8,
              border: "none",
              background: shortlist.length === 0 ? "#94A3B8" : "#0F766E",
              color: "#FFFFFF",
              fontSize: 12.5,
              fontWeight: 800,
              cursor: shortlist.length === 0 ? "not-allowed" : "pointer",
            }}
          >
            Create Indent ({selectedItems.length > 0 ? selectedItems.length : shortlist.length}) →
          </button>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          flexWrap: "wrap",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "11px 16px",
          marginBottom: 16,
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Item Code, Description, Group..."
          style={{
            height: 35,
            flex: "1 1 260px",
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            outline: "none",
          }}
        />
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={includeZeroMaxZeroStock}
            onChange={(e) => setIncludeZeroMaxZeroStock(e.target.checked)}
          />
          Also include items with 0 Stock where MAX Level is not configured yet
        </label>
      </div>

      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #CBD5E1",
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table
            data-no-enhance="true"
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 1020, fontSize: 13 }}
          >
            <thead>
              <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                <th style={{ ...thStyle, width: 42, textAlign: "center" }}>
                  <input
                    type="checkbox"
                    checked={shortlist.length > 0 && selectedItems.length === shortlist.length}
                    onChange={(e) => toggleAll(e.target.checked)}
                  />
                </th>
                <th style={thStyle}>Item Code</th>
                <th style={thStyle}>Description</th>
                <th style={thStyle}>Group / Remark</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Unit</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Max Level</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Indent Stock (Available)</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Shortfall</th>
                <th style={{ ...thStyle, textAlign: "right" }}>Ordered (PO)</th>
                <th style={{ ...thStyle, textAlign: "center", width: 150 }}>Indent Qty</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    Checking IMS stock levels...
                  </td>
                </tr>
              ) : shortlist.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    All configured items have Available Stock ≥ MAX Level. Configure{" "}
                    <strong>Avg Daily Consumption &amp; Lead Time</strong> in IMS Setup to track reorder thresholds.
                  </td>
                </tr>
              ) : (
                shortlist.map((it) => {
                  const z = getZoneStyle(it.zone);
                  const shortfall = Math.max(
                    0,
                    Number((it.maxLevel - it.availableBaseQty).toFixed(3))
                  );
                  const qtyVal =
                    qtyOverrides[it.key] !== undefined
                      ? qtyOverrides[it.key]
                      : String(getSuggestedQty(it));
                  return (
                    <tr key={it.key} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={Boolean(selectedKeys[it.key])}
                          onChange={(e) =>
                            setSelectedKeys((prev) => ({
                              ...prev,
                              [it.key]: e.target.checked,
                            }))
                          }
                        />
                      </td>
                      <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 800 }}>
                        {it.itemCode || "—"}
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{it.materialName}</td>
                      <td style={{ ...tdStyle, color: "#475569" }}>
                        {it.groupName} / {it.subGroupName}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{it.baseUnit}</td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800 }}>
                        {formatImsQty(it.maxLevel)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: "right",
                          background: z.bg,
                          color: z.text,
                          fontWeight: 800,
                        }}
                      >
                        {formatImsQty(it.availableBaseQty)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#B91C1C" }}>
                        {formatImsQty(shortfall)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right", color: "#1D4ED8", fontWeight: 700 }}>
                        {it.orderedQty > 0 ? formatImsQty(it.orderedQty) : "—"}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={qtyVal}
                          onChange={(e) =>
                            setQtyOverrides((prev) => ({
                              ...prev,
                              [it.key]: e.target.value.replace(/[^0-9.]/g, ""),
                            }))
                          }
                          style={{
                            width: 110,
                            height: 30,
                            padding: "0 8px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            textAlign: "center",
                            fontWeight: 800,
                          }}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "10px 12px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "9px 12px",
  verticalAlign: "middle",
};
