import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import { catalogueProductsApi, catalogueError } from "../api/catalogueProductsApi";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { CatalogProductItem } from "../utils/pptxExport";

import { DraftBulkProduct, SOURCEWIZ_HEADERS, readSourcewizWorkbook, prepareBulkRows } from "../utils/sourcewizWorkbook";

interface SourcewizBulkUploadPanelProps {
  isModal?: boolean;
  onClose?: () => void;
  onProductsAdded: (added: CatalogProductItem[]) => void;
}

async function uploadImageFile(file: File): Promise<string> {
  return getAssetUrl(await catalogueProductsApi.upload(file, file.name));
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "").trim();
}

export default function SourcewizBulkUploadPanel({
  isModal = false,
  onClose,
  onProductsAdded,
}: SourcewizBulkUploadPanelProps) {
  const [uploadMethod, setUploadMethod] = useState<"excel" | "images">("excel");
  const [rows, setRows] = useState<DraftBulkProduct[]>([]);
  const [busyMsg, setBusyMsg] = useState("");
  const [saving, setSaving] = useState(false);

  // Batch defaults for Bulk Images mode
  const [defaultCategory, setDefaultCategory] = useState("");
  const [defaultSubCategory, setDefaultSubCategory] = useState("");
  const [defaultCollection, setDefaultCollection] = useState("");

  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const matchPhotosInputRef = useRef<HTMLInputElement | null>(null);
  const bulkImagesInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadSampleTemplate = () => {
    const headers = [SOURCEWIZ_HEADERS];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws["!cols"] = SOURCEWIZ_HEADERS.map(header => ({ wch: header.startsWith("Image URL") ? 40 : Math.max(14, header.length + 2) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data Sheet");
    XLSX.writeFile(wb, "Sourcewiz_Upload_Template.xlsx");
  };

  const handleExcelFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyMsg("Reading product Data Sheet (instructions/validation sheets are ignored)…");
    try {
      const buf = await file.arrayBuffer();
      const { rows: parsedRows } = readSourcewizWorkbook(buf);
      if (parsedRows.length === 0) {
        alert("No valid product rows found in the uploaded file. Please check column headers.");
      } else {
        setRows((prev) => [...new Map([...prev, ...parsedRows].map(row => [row.tempId, row])).values()]);
      }
    } catch (err: any) {
      console.error("Failed to parse bulk Excel/CSV:", err);
      alert("Could not parse spreadsheet: " + (err?.message || "Invalid file format"));
    } finally {
      setBusyMsg("");
      e.target.value = "";
    }
  };

  const handleMatchPhotosBySku = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setBusyMsg(`Uploading & matching ${files.length} image(s) by Product ID / SKU...`);
    try {
      const uploadedByKey = new Map<string, string>();
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const baseKey = stripExtension(file.name).toLowerCase();
        const url = await uploadImageFile(file);
        if (url) {
          uploadedByKey.set(baseKey, url);
        }
      }

      let matchedCount = 0;
      setRows((prev) =>
        prev.map((r) => {
          const key = r.sku.trim().toLowerCase();
          const hit = uploadedByKey.get(key);
          if (hit) {
            matchedCount++;
            return { ...r, image: hit };
          }
          return r;
        })
      );

      if (matchedCount === 0) {
        alert(
          "Uploaded images did not match any row's Product ID / SKU. Tip: Name image files matching the SKU (e.g. 123.jpg for SKU 123), or use the 'Bulk Product Images' tab to create products directly from images."
        );
      }
    } finally {
      setBusyMsg("");
      e.target.value = "";
    }
  };

  const handleBulkImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setBusyMsg(`Uploading ${files.length} product image(s)...`);
    try {
      const created: DraftBulkProduct[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const url = await uploadImageFile(file);
        const baseName = stripExtension(file.name) || `PROD-${Date.now()}-${i + 1}`;
        created.push({
          tempId: `bulk-img-${Date.now()}-${i}`,
          sku: baseName,
          name: baseName,
          category: defaultCategory.trim(),
          subCategory: defaultSubCategory.trim(),
          collectionName: defaultCollection.trim(),
          material: "",
          woodFinish: "",
          metalFinish: "",
          sizeCm: "",
          cbm: "",
          fobPriceUsd: "",
          moq: "",
          gp40ft: "",
          assembledKd: "",
          image: url,
        });
      }
      setRows((prev) => [...created, ...prev]);
    } finally {
      setBusyMsg("");
      e.target.value = "";
    }
  };

  const handleRowPhotoUpload = async (tempId: string, file?: File) => {
    if (!file) return;
    setBusyMsg("Uploading image...");
    try {
      const url = await uploadImageFile(file);
      if (url) {
        setRows((prev) =>
          prev.map((r) => (r.tempId === tempId ? { ...r, image: url } : r))
        );
      }
    } finally {
      setBusyMsg("");
    }
  };

  const updateRowField = (
    tempId: string,
    field: keyof DraftBulkProduct,
    value: string
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, [field]: value } : r))
    );
  };

  const removeRow = (tempId: string) => {
    setRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleImportAll = async () => {
    if (rows.length === 0) {
      alert("Please upload an Excel/CSV sheet or select product images first.");
      return;
    }

    const { ready, skipped } = prepareBulkRows(rows);
    if (!ready.length) { alert("No valid products to import. " + skipped.map(item => `Row ${item.row}: ${item.reason}`).join("\n")); return; }
    setSaving(true);
    try {
      const savedItems: CatalogProductItem[] = [];
      const failures: string[] = [];
      for (let index = 0; index < ready.length; index++) {
        const { row, product } = ready[index];
        setBusyMsg(`Saving product ${index + 1} of ${ready.length} to database…`);
        try {
          const result = await catalogueProductsApi.importLegacy(row.source?.key || `bulk:${row.tempId}`, product);
          savedItems.push(result.product);
        } catch (error) { failures.push(`Row ${row.source?.row ?? row.tempId}: ${catalogueError(error)}`); }
      }
      if (skipped.length || failures.length) alert(`${savedItems.length} products saved/updated. ${skipped.length} incomplete/invalid rows skipped: ${skipped.map(item => item.row).join(", ") || "none"}. Optional blank fields were left blank.${failures.length ? "\n" + failures.join("\n") : ""}`);
      if (savedItems.length) onProductsAdded(savedItems);
      setRows([]);
    } catch (err: any) {
      console.error("Failed to save bulk uploaded products:", err);
      alert("Failed to save products: " + catalogueError(err));
    } finally {
      setSaving(false);
      setBusyMsg("");
    }
  };

  const content = (
    <div
      data-no-enhance="true"
      style={{
        background: "#ffffff",
        borderRadius: isModal ? 14 : 12,
        width: isModal ? "95vw" : "100%",
        maxWidth: isModal ? 1240 : "100%",
        maxHeight: isModal ? "90vh" : undefined,
        display: "flex",
        flexDirection: "column",
        boxShadow: isModal
          ? "0 24px 60px rgba(15, 23, 42, 0.24)"
          : "0 1px 3px rgba(0, 0, 0, 0.05)",
        border: "1px solid #e5e7eb",
        overflow: "hidden",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "18px 24px",
          borderBottom: "1px solid #e5e7eb",
          background: "#ffffff",
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: "#111827" }}>
            Bulk Upload Products
          </h2>
          <div style={{ fontSize: 13, color: "#6b7280", marginTop: 3 }}>
            Import multiple products at once via Excel / CSV spreadsheet or bulk product photos
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              border: "1px solid #e5e7eb",
              background: "#f9fafb",
              color: "#4b5563",
              fontSize: 20,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ×
          </button>
        )}
      </div>

      {/* Mode Switcher Tabs: Excel/CSV vs Bulk Product Images */}
      <div
        style={{
          display: "flex",
          gap: 24,
          padding: "0 24px",
          borderBottom: "1px solid #e5e7eb",
          background: "#f9fafb",
        }}
      >
        <button
          type="button"
          onClick={() => setUploadMethod("excel")}
          style={{
            background: "none",
            border: "none",
            borderBottom:
              uploadMethod === "excel"
                ? "2.5px solid #0f766e"
                : "2.5px solid transparent",
            padding: "13px 4px",
            fontSize: 14,
            fontWeight: uploadMethod === "excel" ? 700 : 500,
            color: uploadMethod === "excel" ? "#0f766e" : "#6b7280",
            cursor: "pointer",
          }}
        >
          1. Excel / CSV Sheet Upload
        </button>

        <button
          type="button"
          onClick={() => setUploadMethod("images")}
          style={{
            background: "none",
            border: "none",
            borderBottom:
              uploadMethod === "images"
                ? "2.5px solid #0f766e"
                : "2.5px solid transparent",
            padding: "13px 4px",
            fontSize: 14,
            fontWeight: uploadMethod === "images" ? 700 : 500,
            color: uploadMethod === "images" ? "#0f766e" : "#6b7280",
            cursor: "pointer",
          }}
        >
          2. Bulk Product Images Upload
        </button>
      </div>

      {rows.some(row => !row.sku.trim() || !row.name.trim()) && <div role="alert" style={{ padding: 16, color: "#991b1b", background: "#fef2f2" }}>
        These rows are missing Product ID or Product Name and will be skipped: {rows.filter(row => !row.sku.trim() || !row.name.trim()).map(row => row.source?.row || row.tempId).join(", ")}. All other valid products will still import; optional blank fields remain blank.
      </div>}
      <p style={{ padding: "0 24px", color: "#64748b" }}>Sourcewiz Data Sheet exports are supported with all additional fields and image URLs. Re-importing the same Sourcewiz DBID reuses the saved product and adds missing images/details. Existing edited values are preserved.</p>
      {/* Body */}
      <div style={{ padding: 24, overflowY: "auto", flex: 1 }}>
        {busyMsg && (
          <div
            style={{
              background: "#f0fdfa",
              border: "1px solid #99f6e4",
              color: "#0f766e",
              borderRadius: 8,
              padding: "10px 16px",
              fontSize: 13.5,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            {busyMsg}
          </div>
        )}

        {uploadMethod === "excel" ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: 16,
              marginBottom: 22,
            }}
          >
            {/* Card 1: Download Sourcewiz Template */}
            <div style={stepBoxStyle}>
              <div style={stepBadgeStyle}>STEP 1</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                Download Excel Template
              </div>
              <div style={{ fontSize: 12.5, color: "#6b7280", marginBottom: 14, lineHeight: 1.45 }}>
                Download the standard Excel sheet with columns for SKU, Name, Category, Size, Finish, Material, CBM & Price.
              </div>
              <button
                type="button"
                onClick={handleDownloadSampleTemplate}
                style={outlineTealBtn}
              >
                ↓ Download Template (.xlsx)
              </button>
            </div>

            {/* Card 2: Upload Excel / CSV */}
            <div style={stepBoxStyle}>
              <div style={stepBadgeStyle}>STEP 2</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                Upload Filled Excel / CSV
              </div>
              <div style={{ fontSize: 12.5, color: "#6b7280", marginBottom: 14, lineHeight: 1.45 }}>
                Select your filled <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> file to load all products into the preview table.
              </div>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelFileSelect}
                style={{ display: "none" }}
              />
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                style={solidTealBtn}
              >
                Select Excel / CSV File
              </button>
            </div>

            {/* Card 3: Optional Bulk Match Images by SKU */}
            <div style={stepBoxStyle}>
              <div style={{ ...stepBadgeStyle, background: "#f1f5f9", color: "#475569" }}>
                OPTIONAL
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                Match Product Photos by SKU
              </div>
              <div style={{ fontSize: 12.5, color: "#6b7280", marginBottom: 14, lineHeight: 1.45 }}>
                Select multiple photos named after each Product ID / SKU (e.g. <code>123.jpg</code>) to auto-attach images.
              </div>
              <input
                ref={matchPhotosInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleMatchPhotosBySku}
                style={{ display: "none" }}
              />
              <button
                type="button"
                onClick={() => matchPhotosInputRef.current?.click()}
                style={outlineTealBtn}
              >
                Upload & Match Photos
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: 22 }}>
            {/* Batch Defaults Bar */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 12,
                marginBottom: 14,
                background: "#f9fafb",
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                padding: 14,
              }}
            >
              <div>
                <label style={miniLabelStyle}>Default Category</label>
                <input
                  type="text"
                  value={defaultCategory}
                  onChange={(e) => setDefaultCategory(e.target.value)}
                  style={cellInputStyle}
                />
              </div>
              <div>
                <label style={miniLabelStyle}>Default Sub Category</label>
                <input
                  type="text"
                  value={defaultSubCategory}
                  onChange={(e) => setDefaultSubCategory(e.target.value)}
                  style={cellInputStyle}
                />
              </div>
              <div>
                <label style={miniLabelStyle}>Default Collection Name</label>
                <input
                  type="text"
                  value={defaultCollection}
                  onChange={(e) => setDefaultCollection(e.target.value)}
                  style={cellInputStyle}
                />
              </div>
            </div>

            {/* Dropzone for Multiple Product Images */}
            <div
              onClick={() => bulkImagesInputRef.current?.click()}
              style={{
                border: "2px dashed #2dd4bf",
                background: "#f0fdfa",
                borderRadius: 12,
                padding: "28px 20px",
                textAlign: "center",
                cursor: "pointer",
              }}
            >
              <input
                ref={bulkImagesInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleBulkImagesSelect}
                style={{ display: "none" }}
              />
              <div style={{ fontSize: 15.5, fontWeight: 700, color: "#0f766e", marginBottom: 4 }}>
                + Select Multiple Product Photos
              </div>
              <div style={{ fontSize: 13, color: "#4b5563" }}>
                Each uploaded photo creates a product automatically using its filename as Product ID / SKU
              </div>
            </div>
          </div>
        )}

        {/* Preview Table of Staged Bulk Products */}
        {rows.length > 0 && (
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "#111827" }}>
                Preview Products Ready to Upload ({rows.length})
              </div>
              <button
                type="button"
                onClick={() => setRows([])}
                style={{
                  background: "none",
                  border: "none",
                  color: "#dc2626",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Clear All
              </button>
            </div>

            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: 10,
                overflowX: "auto",
                maxHeight: 360,
                overflowY: "auto",
              }}
            >
              <table className="sw-table" data-no-enhance="true">
                <thead>
                  <tr>
                    <th style={{ width: 100, textAlign: "center" }}>Photos</th>
                    <th>Product ID / SKU *</th>
                    <th>Product Name</th>
                    <th>Category</th>
                    <th>Sub Category</th>
                    <th>Material</th>
                    <th>Size (CM)</th>
                    <th style={{ width: 95 }}>CBM</th>
                    <th style={{ width: 110 }}>Price (USD)</th>
                    <th style={{ width: 64, textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.tempId}>
                      <td style={{ textAlign: "center" }}>
                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            width: 46,
                            height: 46,
                            borderRadius: 6,
                            border: "1px dashed #cbd5e1",
                            background: "#f8fafc",
                            overflow: "hidden",
                            cursor: "pointer",
                          }}
                          title="Click to upload/change photo"
                        >
                          {r.image ? (
                            <img
                              src={r.image}
                              alt={r.sku}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                              }}
                            />
                          ) : (
                            <span style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>
                              + Img
                            </span>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={(e) =>
                              handleRowPhotoUpload(r.tempId, e.target.files?.[0])
                            }
                          />
                        </label>
                        <div><small>{new Set([r.image, ...(r.imageUrls || [])].filter(Boolean)).size} photos</small></div>
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-invalid={!r.sku.trim()}
                          value={r.sku}
                          onChange={(e) => updateRowField(r.tempId, "sku", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-invalid={!r.name.trim()}
                          value={r.name}
                          onChange={(e) => updateRowField(r.tempId, "name", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={r.category}
                          onChange={(e) =>
                            updateRowField(r.tempId, "category", e.target.value)
                          }
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={r.subCategory}
                          onChange={(e) =>
                            updateRowField(r.tempId, "subCategory", e.target.value)
                          }
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={r.material}
                          onChange={(e) =>
                            updateRowField(r.tempId, "material", e.target.value)
                          }
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={r.sizeCm}
                          onChange={(e) =>
                            updateRowField(r.tempId, "sizeCm", e.target.value)
                          }
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={r.cbm}
                          onChange={(e) => updateRowField(r.tempId, "cbm", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          title={`Currency: ${r.fullDetails?.sellingPriceCurrency || "not specified"}`}
                          value={r.fobPriceUsd}
                          onChange={(e) =>
                            updateRowField(r.tempId, "fobPriceUsd", e.target.value)
                          }
                          style={cellInputStyle}
                        />
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => removeRow(r.tempId)}
                          style={{
                            background: "#fef2f2",
                            color: "#dc2626",
                            border: "1px solid #fecaca",
                            borderRadius: 6,
                            padding: "4px 9px",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "14px 24px",
          borderTop: "1px solid #e5e7eb",
          background: "#f9fafb",
        }}
      >
        <div style={{ fontSize: 13, color: "#6b7280" }}>
          {rows.length > 0
            ? `${rows.length} ${rows.length === 1 ? "product" : "products"} staged for bulk upload`
            : "No products staged yet"}
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                height: 38,
                padding: "0 18px",
                background: "#ffffff",
                border: "1px solid #d1d5db",
                borderRadius: 8,
                fontSize: 13.5,
                fontWeight: 600,
                color: "#374151",
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={saving || rows.length === 0}
            onClick={handleImportAll}
            style={{
              height: 38,
              padding: "0 22px",
              background: "#115e59",
              color: "#ffffff",
              border: "none",
              borderRadius: 8,
              fontSize: 13.5,
              fontWeight: 700,
              cursor: saving || rows.length === 0 ? "not-allowed" : "pointer",
              opacity: saving || rows.length === 0 ? 0.55 : 1,
            }}
          >
            {saving
              ? "Uploading..."
              : rows.length > 0
              ? `Upload ${rows.length} ${rows.length === 1 ? "Product" : "Products"}`
              : "Upload Products"}
          </button>
        </div>
      </div>
    </div>
  );

  if (!isModal) return content;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.5)",
        backdropFilter: "blur(2px)",
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      {content}
    </div>
  );
}

const stepBoxStyle: React.CSSProperties = {
  background: "#f9fafb",
  border: "1px solid #e5e7eb",
  borderRadius: 12,
  padding: "16px 18px",
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
};

const stepBadgeStyle: React.CSSProperties = {
  display: "inline-block",
  background: "#ccfbf1",
  color: "#0f766e",
  fontSize: 10.5,
  fontWeight: 700,
  letterSpacing: "0.05em",
  padding: "3px 8px",
  borderRadius: 5,
  marginBottom: 8,
};

const outlineTealBtn: React.CSSProperties = {
  marginTop: "auto",
  background: "#ffffff",
  border: "1.5px solid #2dd4bf",
  color: "#0f766e",
  borderRadius: 8,
  padding: "8px 14px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const solidTealBtn: React.CSSProperties = {
  marginTop: "auto",
  background: "#115e59",
  border: "1.5px solid #115e59",
  color: "#ffffff",
  borderRadius: 8,
  padding: "8px 16px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};

const miniLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 600,
  color: "#4b5563",
  marginBottom: 5,
};

const cellInputStyle: React.CSSProperties = {
  width: "100%",
  minWidth: 90,
  height: 34,
  padding: "0 9px",
  border: "1px solid #d1d5db",
  borderRadius: 6,
  fontSize: 13,
  color: "#111827",
  background: "#ffffff",
  outline: "none",
  boxSizing: "border-box",
};
