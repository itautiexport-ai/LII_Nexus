import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../../sourcewiz/api/catalogueProductsApi";
import { CatalogProductItem } from "../../sourcewiz/utils/pptxExport";
import { PurchaseItem } from "../../purchase/pages/ItemCreationPage";

type BomTab =
  | "chief_material"
  | "process_required"
  | "process_material"
  | "packing_details";

interface ChiefMaterialRow {
  rowKey: string;
  chiefMaterial: string;
  materialName: string;
  quality: string;
  partName: string;
  qty: string;
  l: string;
  w: string;
  t: string;
  wastagePct: string;
  matReq: string;
  rate: string;
  amount: string;
  color: string;
  finishGroup: string;
  finish: string;
}

interface ProcessRow {
  rowKey: string;
  chiefMaterial: string;
  materialSubgroup: string;
  process: string;
  hours: string;
  labourCost: string;
}

interface ProcessMaterialRow {
  rowKey: string;
  chiefMaterial: string;
  materialSubgroup: string;
  process: string;
  group: string;
  name: string;
  color: string;
  quality: string;
  weight: string;
  unit: string;
  sizes: string;
  qty: string;
  rate: string;
  amount: string;
}

interface PackingDetailRow {
  rowKey: string;
  materialSubgroup: string;
  name: string;
  color: string;
  flap: string;
  quality: string;
  size: string;
  weight: string;
  qty: string;
  rate: string;
  amount: string;
}

interface SavedBomRecord {
  id: string;
  productCode: string;
  aliasCode: string;
  category: string;
  pShape: string;
  productName: string;
  buyerSku: string;
  chiefMaterials: ChiefMaterialRow[];
  processes: ProcessRow[];
  processMaterials: ProcessMaterialRow[];
  packingDetails: PackingDetailRow[];
  updatedAt?: string;
}

const uid = () => `r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const emptyChiefRow = (): ChiefMaterialRow => ({
  rowKey: uid(),
  chiefMaterial: "",
  materialName: "",
  quality: "",
  partName: "",
  qty: "",
  l: "",
  w: "",
  t: "",
  wastagePct: "",
  matReq: "",
  rate: "",
  amount: "",
  color: "No Color",
  finishGroup: "N/A",
  finish: "",
});

const emptyProcessRow = (): ProcessRow => ({
  rowKey: uid(),
  chiefMaterial: "",
  materialSubgroup: "",
  process: "",
  hours: "",
  labourCost: "",
});

const emptyProcessMatRow = (): ProcessMaterialRow => ({
  rowKey: uid(),
  chiefMaterial: "",
  materialSubgroup: "",
  process: "",
  group: "",
  name: "",
  color: "No Color",
  quality: "STANDARD",
  weight: "0.00",
  unit: "Pcs",
  sizes: "",
  qty: "",
  rate: "",
  amount: "",
});

const emptyPackingRow = (): PackingDetailRow => ({
  rowKey: uid(),
  materialSubgroup: "",
  name: "",
  color: "No Color",
  flap: "",
  quality: "STANDARD",
  size: "",
  weight: "0.00",
  qty: "",
  rate: "",
  amount: "",
});

const PROCESS_SUGGESTIONS = [
  "WOOD ISSUE",
  "CROSS CUT MACHINING",
  "DSP(DOUBLE SIDE PANELING)",
  "POWER MAX PROCESSING",
  "PANEL SAW",
  "MANUAL CLAMPING",
  "MORTRISING",
  "WOOD ASSEMBLING",
  "SANDING",
  "FINISHING",
  "FITTING",
  "FABRICATION",
  "POWDER COATING",
  "RIP SAW MACHINING",
  "MOULDING",
  "PACKAGING",
];

function num(v: string | number | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export default function PpicBomPage() {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showSavedList, setShowSavedList] = useState(false);

  // Header Product Info
  const [productCode, setProductCode] = useState("");
  const [aliasCode, setAliasCode] = useState("");
  const [category, setCategory] = useState("");
  const [pShape, setPShape] = useState("");
  const [productName, setProductName] = useState("");
  const [buyerSku, setBuyerSku] = useState("");

  // 4 Tab Tables
  const [chiefMaterials, setChiefMaterials] = useState<ChiefMaterialRow[]>([emptyChiefRow()]);
  const [processes, setProcesses] = useState<ProcessRow[]>([emptyProcessRow()]);
  const [processMaterials, setProcessMaterials] = useState<ProcessMaterialRow[]>([emptyProcessMatRow()]);
  const [packingDetails, setPackingDetails] = useState<PackingDetailRow[]>([emptyPackingRow()]);

  // Lookups & saved BOMs
  const [catalogueProducts, setCatalogueProducts] = useState<CatalogProductItem[]>(() =>
    readCachedCatalogueProducts([])
  );
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [savedBoms, setSavedBoms] = useState<SavedBomRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadInitialData = async () => {
    try {
      const [prods, itemsRes, bomsRes] = await Promise.all([
        fetchCatalogueProductsFromDb(readCachedCatalogueProducts([])).catch(() => []),
        axiosInstance.get("/purchase/items").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/purchase/boms").catch(() => ({ data: { data: [] } })),
      ]);
      if (Array.isArray(prods)) setCatalogueProducts(prods);
      setPurchaseItems(Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : []);
      setSavedBoms(Array.isArray(bomsRes.data?.data) ? bomsRes.data.data : []);
    } catch (err) {
      console.error("Failed to load BOM data:", err);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleSelectProductCode = (code: string) => {
    setProductCode(code);
    const found = catalogueProducts.find(
      (p) => String(p.sku || "").trim().toLowerCase() === code.trim().toLowerCase()
    );
    if (found) {
      setProductName(found.name || "");
      setCategory(found.category || "");
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setProductCode("");
    setAliasCode("");
    setCategory("");
    setPShape("");
    setProductName("");
    setBuyerSku("");
    setChiefMaterials([emptyChiefRow()]);
    setProcesses([emptyProcessRow()]);
    setProcessMaterials([emptyProcessMatRow()]);
    setPackingDetails([emptyPackingRow()]);
  };

  const loadBomForEdit = (bom: SavedBomRecord) => {
    setEditingId(bom.id);
    setProductCode(bom.productCode || "");
    setAliasCode(bom.aliasCode || "");
    setCategory(bom.category || "");
    setPShape(bom.pShape || "");
    setProductName(bom.productName || "");
    setBuyerSku(bom.buyerSku || "");
    setChiefMaterials(
      bom.chiefMaterials?.length
        ? bom.chiefMaterials.map((r) => ({ ...emptyChiefRow(), ...r, rowKey: r.rowKey || uid() }))
        : [emptyChiefRow()]
    );
    setProcesses(
      bom.processes?.length
        ? bom.processes.map((r) => ({ ...emptyProcessRow(), ...r, rowKey: r.rowKey || uid() }))
        : [emptyProcessRow()]
    );
    setProcessMaterials(
      bom.processMaterials?.length
        ? bom.processMaterials.map((r) => ({ ...emptyProcessMatRow(), ...r, rowKey: r.rowKey || uid() }))
        : [emptyProcessMatRow()]
    );
    setPackingDetails(
      bom.packingDetails?.length
        ? bom.packingDetails.map((r) => ({ ...emptyPackingRow(), ...r, rowKey: r.rowKey || uid() }))
        : [emptyPackingRow()]
    );
    setShowSavedList(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSaveBom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productCode.trim() || !productName.trim()) {
      alert("Please enter Product Code and Product Name.");
      return;
    }

    try {
      setSaving(true);
      await axiosInstance.post("/purchase/boms", {
        id: editingId || undefined,
        productCode: productCode.trim(),
        aliasCode: aliasCode.trim(),
        category: category.trim(),
        pShape: pShape.trim(),
        productName: productName.trim(),
        buyerSku: buyerSku.trim(),
        chiefMaterials: chiefMaterials.filter((r) => r.chiefMaterial.trim() || r.materialName.trim() || r.partName.trim()),
        processes: processes.filter((r) => r.process.trim() || r.chiefMaterial.trim()),
        processMaterials: processMaterials.filter((r) => r.name.trim() || r.process.trim()),
        packingDetails: packingDetails.filter((r) => r.name.trim() || r.materialSubgroup.trim()),
      });
      showToast(editingId ? "BOM updated successfully!" : "BOM saved successfully!");
      const bomsRes = await axiosInstance.get("/purchase/boms");
      setSavedBoms(Array.isArray(bomsRes.data?.data) ? bomsRes.data.data : []);
      if (!editingId) resetForm();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save BOM.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBom = async (bom: SavedBomRecord) => {
    if (!window.confirm(`Delete BOM for "${bom.productCode} — ${bom.productName}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/boms/${encodeURIComponent(bom.id)}`);
      setSavedBoms((prev) => prev.filter((b) => b.id !== bom.id));
      if (editingId === bom.id) resetForm();
      showToast("BOM deleted.");
    } catch {
      alert("Failed to delete BOM.");
    }
  };

  // Row updaters with live calculation
  const updateChiefRow = (rowKey: string, patch: Partial<ChiefMaterialRow>) => {
    setChiefMaterials((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const next = { ...r, ...patch };
        if (
          patch.qty !== undefined ||
          patch.l !== undefined ||
          patch.w !== undefined ||
          patch.t !== undefined ||
          patch.wastagePct !== undefined
        ) {
          const q = num(next.qty);
          const l = num(next.l);
          const w = num(next.w);
          const t = num(next.t);
          const wst = num(next.wastagePct);
          if (q > 0 && l > 0 && w > 0 && t > 0) {
            const cft = ((l * w * t * q) / 1_000_000_000) * 35.3147 * (1 + wst / 100);
            next.matReq = cft.toFixed(4);
          }
        }
        if (
          patch.matReq !== undefined ||
          patch.rate !== undefined ||
          patch.qty !== undefined ||
          patch.l !== undefined ||
          patch.w !== undefined ||
          patch.t !== undefined ||
          patch.wastagePct !== undefined
        ) {
          const mr = num(next.matReq);
          const rt = num(next.rate);
          if (mr > 0 && rt > 0) {
            next.amount = (mr * rt).toFixed(4);
          }
        }
        return next;
      })
    );
  };

  const updateProcessRow = (rowKey: string, patch: Partial<ProcessRow>) => {
    setProcesses((prev) => prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r)));
  };

  const updateProcessMatRow = (rowKey: string, patch: Partial<ProcessMaterialRow>) => {
    setProcessMaterials((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const next = { ...r, ...patch };
        if (patch.qty !== undefined || patch.rate !== undefined) {
          const amt = num(next.qty) * num(next.rate);
          next.amount = amt ? amt.toFixed(2) : "";
        }
        return next;
      })
    );
  };

  const updatePackingRow = (rowKey: string, patch: Partial<PackingDetailRow>) => {
    setPackingDetails((prev) =>
      prev.map((r) => {
        if (r.rowKey !== rowKey) return r;
        const next = { ...r, ...patch };
        if (patch.qty !== undefined || patch.rate !== undefined) {
          const amt = num(next.qty) * num(next.rate);
          next.amount = amt ? amt.toFixed(4) : "";
        }
        return next;
      })
    );
  };

  const totals = useMemo(() => {
    const chiefAmt = chiefMaterials.reduce((s, r) => s + num(r.amount), 0);
    const chiefReq = chiefMaterials.reduce((s, r) => s + num(r.matReq), 0);
    const labourCost = processes.reduce((s, r) => s + num(r.labourCost), 0);
    const totalHours = processes.reduce((s, r) => s + num(r.hours), 0);
    const procMatAmt = processMaterials.reduce((s, r) => s + num(r.amount), 0);
    const packAmt = packingDetails.reduce((s, r) => s + num(r.amount), 0);
    return {
      chiefAmt,
      chiefReq,
      labourCost,
      totalHours,
      procMatAmt,
      packAmt,
      grandTotal: chiefAmt + labourCost + procMatAmt + packAmt,
    };
  }, [chiefMaterials, processes, processMaterials, packingDetails]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 28px 60px",
        maxWidth: 1520,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Datalists for fast autocomplete from Laxmi Gallery & Purchase Items */}
      <datalist id="bom-product-codes">
        {catalogueProducts.map((p) => (
          <option key={p.id} value={p.sku || ""}>
            {p.name}
          </option>
        ))}
      </datalist>
      <datalist id="bom-purchase-items">
        {purchaseItems.map((it) => (
          <option key={it.id} value={it.material_name} />
        ))}
      </datalist>
      <datalist id="bom-process-list">
        {PROCESS_SUGGESTIONS.map((pr) => (
          <option key={pr} value={pr} />
        ))}
      </datalist>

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

      {/* Page Title Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Production / PPIC / BOM
          </div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0F172A" }}>
            BOM {editingId ? "(Editing)" : ""}
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={() => setShowSavedList((p) => !p)}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: showSavedList ? "#0F172A" : "#FFFFFF",
              color: showSavedList ? "#FFFFFF" : "#334155",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {showSavedList ? "Hide Saved BOMs" : `Saved BOMs (${savedBoms.length})`}
          </button>
          <button
            type="button"
            onClick={resetForm}
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Saved BOMs Drawer/Table */}
      {showSavedList && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            marginBottom: 20,
            overflow: "hidden",
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div style={{ padding: "12px 18px", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", fontWeight: 700, fontSize: 14 }}>
            Saved BOMs ({savedBoms.length})
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Product Code</th>
                  <th style={thStyle}>Alias Code</th>
                  <th style={thStyle}>Category</th>
                  <th style={thStyle}>P Shape</th>
                  <th style={thStyle}>Product Name</th>
                  <th style={thStyle}>Buyer SKU</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedBoms.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: 24, textAlign: "center", color: "#64748B" }}>
                      No BOMs saved yet.
                    </td>
                  </tr>
                ) : (
                  savedBoms.map((b) => (
                    <tr key={b.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ ...tdStyle, fontWeight: 700, color: "#0284C7" }}>{b.productCode}</td>
                      <td style={tdStyle}>{b.aliasCode || "—"}</td>
                      <td style={tdStyle}>{b.category || "—"}</td>
                      <td style={tdStyle}>{b.pShape || "—"}</td>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{b.productName}</td>
                      <td style={tdStyle}>{b.buyerSku || "—"}</td>
                      <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => loadBomForEdit(b)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #BFDBFE",
                            background: "#EFF6FF",
                            color: "#1D4ED8",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                            marginRight: 6,
                          }}
                        >
                          Open / Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBom(b)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <form onSubmit={handleSaveBom}>
        {/* Top Product Strip (Matches Screenshot Header: Product Code | Alias Code | Category | P Shape | Product Name | Buyer SKU) */}
        <div
          style={{
            background: "#F1F5F9",
            border: "1px solid #E2E8F0",
            borderRadius: 10,
            padding: "14px 18px",
            marginBottom: 16,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
          <div>
            <label style={headerLabelStyle}>Product Code *</label>
            <input
              type="text"
              required
              list="bom-product-codes"
              value={productCode}
              onChange={(e) => handleSelectProductCode(e.target.value)}
              style={headerInputStyle}
            />
          </div>
          <div>
            <label style={headerLabelStyle}>Alias Code</label>
            <input
              type="text"
              value={aliasCode}
              onChange={(e) => setAliasCode(e.target.value)}
              style={headerInputStyle}
            />
          </div>
          <div>
            <label style={headerLabelStyle}>Category</label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={headerInputStyle}
            />
          </div>
          <div>
            <label style={headerLabelStyle}>P Shape</label>
            <input
              type="text"
              value={pShape}
              onChange={(e) => setPShape(e.target.value)}
              style={headerInputStyle}
            />
          </div>
          <div>
            <label style={headerLabelStyle}>Product Name *</label>
            <input
              type="text"
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              style={headerInputStyle}
            />
          </div>
          <div>
            <label style={headerLabelStyle}>Buyer SKU</label>
            <input
              type="text"
              value={buyerSku}
              onChange={(e) => setBuyerSku(e.target.value)}
              style={headerInputStyle}
            />
          </div>
        </div>

        {/* All 4 BOM Sections Stacked Vertically One Below Another */}
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            overflow: "hidden",
            boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
          }}
        >
          {/* SECTION 1: Chief Material Required */}
          <div style={{ padding: 18, borderBottom: "2px solid #E2E8F0" }}>
            <div style={sectionHeaderBar}>
              <span>1. Chief Material Required</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1450 }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                      {[
                        "Chief Material",
                        "Material Name",
                        "Part Name",
                        "Qty",
                        "L (mm)",
                        "W (mm)",
                        "T (mm)",
                        "Wastage %",
                        "Mat. Req.",
                        "Rate",
                        "Amount",
                        "Finish Group",
                        "Finish",
                        "",
                      ].map((h) => (
                        <th key={h} style={thStyle}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chiefMaterials.map((row) => (
                      <tr key={row.rowKey} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={cellTd}>
                          <input
                            value={row.chiefMaterial}
                            onChange={(e) => updateChiefRow(row.rowKey, { chiefMaterial: e.target.value })}
                            style={cellInput(115)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-purchase-items"
                            value={row.materialName}
                            onChange={(e) => updateChiefRow(row.rowKey, { materialName: e.target.value })}
                            style={cellInput(165)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.partName}
                            onChange={(e) => updateChiefRow(row.rowKey, { partName: e.target.value })}
                            style={cellInput(120)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.qty}
                            onChange={(e) => updateChiefRow(row.rowKey, { qty: e.target.value })}
                            style={cellInput(68)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.l}
                            onChange={(e) => updateChiefRow(row.rowKey, { l: e.target.value })}
                            style={cellInput(76)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.w}
                            onChange={(e) => updateChiefRow(row.rowKey, { w: e.target.value })}
                            style={cellInput(76)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.t}
                            onChange={(e) => updateChiefRow(row.rowKey, { t: e.target.value })}
                            style={cellInput(70)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.wastagePct}
                            onChange={(e) => updateChiefRow(row.rowKey, { wastagePct: e.target.value })}
                            style={cellInput(68)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.matReq}
                            onChange={(e) => updateChiefRow(row.rowKey, { matReq: e.target.value })}
                            style={cellInput(82)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.rate}
                            onChange={(e) => updateChiefRow(row.rowKey, { rate: e.target.value })}
                            style={cellInput(78)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.amount}
                            onChange={(e) => updateChiefRow(row.rowKey, { amount: e.target.value })}
                            style={{ ...cellInput(88), fontWeight: 700, background: "#F8FAFC" }}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.finishGroup}
                            onChange={(e) => updateChiefRow(row.rowKey, { finishGroup: e.target.value })}
                            style={cellInput(85)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.finish}
                            onChange={(e) => updateChiefRow(row.rowKey, { finish: e.target.value })}
                            style={cellInput(105)}
                          />
                        </td>
                        <td style={cellTd}>
                          <button
                            type="button"
                            onClick={() =>
                              setChiefMaterials((prev) =>
                                prev.length > 1 ? prev.filter((r) => r.rowKey !== row.rowKey) : [emptyChiefRow()]
                              )
                            }
                            style={delRowBtn}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={tableFooterBar}>
                <button
                  type="button"
                  onClick={() => setChiefMaterials((prev) => [...prev, emptyChiefRow()])}
                  style={addRowBtn}
                >
                  + Add Chief Material Row
                </button>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
                  Total Mat. Req.: {totals.chiefReq.toFixed(4)} &nbsp;|&nbsp; Total Amount: ₹{totals.chiefAmt.toFixed(2)}
                </div>
              </div>
          </div>

          {/* SECTION 2: Process Required */}
          <div style={{ padding: 18, borderBottom: "2px solid #E2E8F0" }}>
            <div style={sectionHeaderBar}>
              <span>2. Process Required</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                      {["Chief Material", "Material Subgroup", "Process", "Hours", "Labour Cost", ""].map((h) => (
                        <th key={h} style={thStyle}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {processes.map((row) => (
                      <tr key={row.rowKey} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={cellTd}>
                          <input
                            value={row.chiefMaterial}
                            onChange={(e) => updateProcessRow(row.rowKey, { chiefMaterial: e.target.value })}
                            style={cellInput("100%")}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-purchase-items"
                            value={row.materialSubgroup}
                            onChange={(e) => updateProcessRow(row.rowKey, { materialSubgroup: e.target.value })}
                            style={cellInput("100%")}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-process-list"
                            value={row.process}
                            onChange={(e) => updateProcessRow(row.rowKey, { process: e.target.value })}
                            style={cellInput("100%")}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.hours}
                            onChange={(e) => updateProcessRow(row.rowKey, { hours: e.target.value })}
                            style={cellInput(110)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.labourCost}
                            onChange={(e) => updateProcessRow(row.rowKey, { labourCost: e.target.value })}
                            style={{ ...cellInput(130), fontWeight: 700 }}
                          />
                        </td>
                        <td style={cellTd}>
                          <button
                            type="button"
                            onClick={() =>
                              setProcesses((prev) =>
                                prev.length > 1 ? prev.filter((r) => r.rowKey !== row.rowKey) : [emptyProcessRow()]
                              )
                            }
                            style={delRowBtn}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={tableFooterBar}>
                <button
                  type="button"
                  onClick={() => setProcesses((prev) => [...prev, emptyProcessRow()])}
                  style={addRowBtn}
                >
                  + Add Process Row
                </button>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
                  Total Hours: {totals.totalHours.toFixed(2)} &nbsp;|&nbsp; Total Labour Cost: ₹{totals.labourCost.toFixed(2)}
                </div>
              </div>
          </div>

          {/* SECTION 3: Process Material Required */}
          <div style={{ padding: 18, borderBottom: "2px solid #E2E8F0" }}>
            <div style={sectionHeaderBar}>
              <span>3. Process Material Required</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1400 }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                      {[
                        "Chief Material",
                        "Material Subgroup",
                        "Process",
                        "Group",
                        "Name",
                        "Weight",
                        "Unit",
                        "Sizes",
                        "Qty",
                        "Rate",
                        "Amt.",
                        "",
                      ].map((h) => (
                        <th key={h} style={thStyle}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {processMaterials.map((row) => (
                      <tr key={row.rowKey} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={cellTd}>
                          <input
                            value={row.chiefMaterial}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { chiefMaterial: e.target.value })}
                            style={cellInput(105)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.materialSubgroup}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { materialSubgroup: e.target.value })}
                            style={cellInput(125)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-process-list"
                            value={row.process}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { process: e.target.value })}
                            style={cellInput(125)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.group}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { group: e.target.value })}
                            style={cellInput(120)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-purchase-items"
                            value={row.name}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { name: e.target.value })}
                            style={cellInput(180)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.weight}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { weight: e.target.value })}
                            style={cellInput(68)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.unit}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { unit: e.target.value })}
                            style={cellInput(62)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.sizes}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { sizes: e.target.value })}
                            style={cellInput(80)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.qty}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { qty: e.target.value })}
                            style={cellInput(72)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.rate}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { rate: e.target.value })}
                            style={cellInput(76)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.amount}
                            onChange={(e) => updateProcessMatRow(row.rowKey, { amount: e.target.value })}
                            style={{ ...cellInput(84), fontWeight: 700, background: "#F8FAFC" }}
                          />
                        </td>
                        <td style={cellTd}>
                          <button
                            type="button"
                            onClick={() =>
                              setProcessMaterials((prev) =>
                                prev.length > 1 ? prev.filter((r) => r.rowKey !== row.rowKey) : [emptyProcessMatRow()]
                              )
                            }
                            style={delRowBtn}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={tableFooterBar}>
                <button
                  type="button"
                  onClick={() => setProcessMaterials((prev) => [...prev, emptyProcessMatRow()])}
                  style={addRowBtn}
                >
                  + Add Process Material Row
                </button>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
                  Total Process Material Amount: ₹{totals.procMatAmt.toFixed(2)}
                </div>
              </div>
          </div>

          {/* SECTION 4: Packing Details */}
          <div style={{ padding: 18 }}>
            <div style={sectionHeaderBar}>
              <span>4. Packing Details</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", minWidth: 1180 }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                      {[
                        "Material Subgroup",
                        "Name",
                        "Flap",
                        "Size",
                        "Weight",
                        "Qty",
                        "Rate",
                        "Amt.",
                        "",
                      ].map((h) => (
                        <th key={h} style={thStyle}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {packingDetails.map((row) => (
                      <tr key={row.rowKey} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        <td style={cellTd}>
                          <input
                            value={row.materialSubgroup}
                            onChange={(e) => updatePackingRow(row.rowKey, { materialSubgroup: e.target.value })}
                            style={cellInput(150)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            list="bom-purchase-items"
                            value={row.name}
                            onChange={(e) => updatePackingRow(row.rowKey, { name: e.target.value })}
                            style={cellInput(200)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.flap}
                            onChange={(e) => updatePackingRow(row.rowKey, { flap: e.target.value })}
                            style={cellInput(76)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            value={row.size}
                            onChange={(e) => updatePackingRow(row.rowKey, { size: e.target.value })}
                            style={cellInput(125)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.weight}
                            onChange={(e) => updatePackingRow(row.rowKey, { weight: e.target.value })}
                            style={cellInput(72)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.qty}
                            onChange={(e) => updatePackingRow(row.rowKey, { qty: e.target.value })}
                            style={cellInput(76)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.rate}
                            onChange={(e) => updatePackingRow(row.rowKey, { rate: e.target.value })}
                            style={cellInput(78)}
                          />
                        </td>
                        <td style={cellTd}>
                          <input
                            type="number"
                            step="any"
                            value={row.amount}
                            onChange={(e) => updatePackingRow(row.rowKey, { amount: e.target.value })}
                            style={{ ...cellInput(88), fontWeight: 700, background: "#F8FAFC" }}
                          />
                        </td>
                        <td style={cellTd}>
                          <button
                            type="button"
                            onClick={() =>
                              setPackingDetails((prev) =>
                                prev.length > 1 ? prev.filter((r) => r.rowKey !== row.rowKey) : [emptyPackingRow()]
                              )
                            }
                            style={delRowBtn}
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={tableFooterBar}>
                <button
                  type="button"
                  onClick={() => setPackingDetails((prev) => [...prev, emptyPackingRow()])}
                  style={addRowBtn}
                >
                  + Add Packing Row
                </button>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A" }}>
                  Total Packing Amount: ₹{totals.packAmt.toFixed(2)}
                </div>
              </div>
          </div>

          {/* Bottom Summary + Save Footer */}
          <div
            style={{
              padding: "16px 20px",
              borderTop: "1px solid #E2E8F0",
              background: "#F8FAFC",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 12.5, color: "#475569" }}>
              <span>
                Chief Material: <strong style={{ color: "#0F172A" }}>₹{totals.chiefAmt.toFixed(2)}</strong>
              </span>
              <span>
                Labour: <strong style={{ color: "#0F172A" }}>₹{totals.labourCost.toFixed(2)}</strong>
              </span>
              <span>
                Process Material: <strong style={{ color: "#0F172A" }}>₹{totals.procMatAmt.toFixed(2)}</strong>
              </span>
              <span>
                Packing: <strong style={{ color: "#0F172A" }}>₹{totals.packAmt.toFixed(2)}</strong>
              </span>
              <span style={{ color: "#0F766E", fontWeight: 800, fontSize: 13.5 }}>
                Grand Total: ₹{totals.grandTotal.toFixed(2)}
              </span>
            </div>

            <button
              type="submit"
              disabled={saving}
              style={{
                height: 40,
                padding: "0 24px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: saving ? "wait" : "pointer",
              }}
            >
              {saving ? "Saving BOM..." : editingId ? "Update BOM" : "Save BOM"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

const sectionHeaderBar: React.CSSProperties = {
  fontSize: 14.5,
  fontWeight: 800,
  color: "#0F766E",
  marginBottom: 12,
  paddingBottom: 8,
  borderBottom: "1px solid #E2E8F0",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const headerLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#0284C7",
  marginBottom: 4,
};

const headerInputStyle: React.CSSProperties = {
  width: "100%",
  height: 34,
  padding: "0 10px",
  borderRadius: 6,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  fontWeight: 600,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "10px 8px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#334155",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 10px",
  verticalAlign: "middle",
};

const cellTd: React.CSSProperties = {
  padding: "6px 5px",
  verticalAlign: "middle",
};

const cellInput = (width: number | string): React.CSSProperties => ({
  width,
  height: 32,
  padding: "0 7px",
  borderRadius: 5,
  border: "1px solid #CBD5E1",
  fontSize: 12.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
});

const addRowBtn: React.CSSProperties = {
  height: 34,
  padding: "0 14px",
  borderRadius: 7,
  border: "1px solid #99F6E4",
  background: "#F0FDFA",
  color: "#0F766E",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
};

const delRowBtn: React.CSSProperties = {
  width: 26,
  height: 26,
  borderRadius: 6,
  border: "1px solid #FECACA",
  background: "#FEF2F2",
  color: "#DC2626",
  fontSize: 15,
  fontWeight: 700,
  cursor: "pointer",
  lineHeight: 1,
};

const tableFooterBar: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  flexWrap: "wrap",
  gap: 10,
  marginTop: 12,
  paddingTop: 10,
  borderTop: "1px solid #F1F5F9",
};
