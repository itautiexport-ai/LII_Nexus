import React, { useEffect, useMemo, useRef, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { CatalogProductItem } from "../utils/pptxExport";

type DocTypeKey = "technical_drawing" | "cutting_list" | "qc_points" | "callout_points";

interface DocEntry {
  url: string;
  name: string;
}

interface ProductTechDocs {
  productId: string;
  technical_drawing: DocEntry | null;
  cutting_list: DocEntry | null;
  qc_points: DocEntry | null;
  callout_points: DocEntry | null;
}

const DOC_COLUMNS: Array<{
  key: DocTypeKey;
  label: string;
  viewLabel: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
}> = [
  {
    key: "technical_drawing",
    label: "Technical Drawing",
    viewLabel: "View Technical Drawing",
    accentBg: "#EFF6FF",
    accentBorder: "#BFDBFE",
    accentText: "#1D4ED8",
  },
  {
    key: "cutting_list",
    label: "Cutting List",
    viewLabel: "View Cutting List",
    accentBg: "#ECFDF5",
    accentBorder: "#A7F3D0",
    accentText: "#047857",
  },
  {
    key: "qc_points",
    label: "QC Points",
    viewLabel: "View QC Points",
    accentBg: "#FFFBEB",
    accentBorder: "#FDE68A",
    accentText: "#B45309",
  },
  {
    key: "callout_points",
    label: "Call Out Points",
    viewLabel: "View Call Out Points",
    accentBg: "#F5F3FF",
    accentBorder: "#DDD6FE",
    accentText: "#6D28D9",
  },
];

function isImageFile(url: string, fileName?: string): boolean {
  const target = `${url} ${fileName || ""}`.toLowerCase();
  return /\.(png|jpe?g|gif|webp|bmp|svg)(\?|$|\s)/i.test(target) || url.startsWith("data:image/");
}

function isPdfFile(url: string, fileName?: string): boolean {
  const target = `${url} ${fileName || ""}`.toLowerCase();
  return /\.pdf(\?|$|\s)/i.test(target) || url.startsWith("data:application/pdf");
}

export default function ProductTechnicalLibraryPage() {
  const [products, setProducts] = useState<CatalogProductItem[]>(() =>
    readCachedCatalogueProducts([])
  );
  const [docsMap, setDocsMap] = useState<Record<string, ProductTechDocs>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [uploadingCell, setUploadingCell] = useState<string>("");
  const [toast, setToast] = useState("");
  const [preview, setPreview] = useState<{
    productName: string;
    sku: string;
    docLabel: string;
    url: string;
    fileName: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadRef = useRef<{ productId: string; docType: DocTypeKey } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [prods, libRes] = await Promise.all([
        fetchCatalogueProductsFromDb(readCachedCatalogueProducts([])),
        axiosInstance.get("/catalogue/technical-library"),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setDocsMap(libRes.data?.data && typeof libRes.data.data === "object" ? libRes.data.data : {});
    } catch (err) {
      console.error("Failed to load Product Technical Library:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const triggerUpload = (productId: string, docType: DocTypeKey) => {
    pendingUploadRef.current = { productId, docType };
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = pendingUploadRef.current;
    if (!file || !target) return;

    const cellKey = `${target.productId}:${target.docType}`;
    setUploadingCell(cellKey);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const uploadRes = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const fileUrl = uploadRes.data?.data?.fileUrl;
      if (!fileUrl) {
        throw new Error("File upload did not return a URL.");
      }

      const saveRes = await axiosInstance.put(
        `/catalogue/technical-library/${encodeURIComponent(target.productId)}`,
        {
          docType: target.docType,
          url: String(fileUrl),
          fileName: file.name,
        }
      );

      if (saveRes.data?.data) {
        setDocsMap((prev) => ({
          ...prev,
          [target.productId]: saveRes.data.data,
        }));
      }
      const colMeta = DOC_COLUMNS.find((c) => c.key === target.docType);
      showToast(`${colMeta?.label || "Document"} uploaded successfully!`);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || err?.message || "Failed to upload document.");
    } finally {
      setUploadingCell("");
      pendingUploadRef.current = null;
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveDoc = async (productId: string, docType: DocTypeKey, label: string) => {
    if (!window.confirm(`Remove uploaded ${label}?`)) return;
    const cellKey = `${productId}:${docType}`;
    setUploadingCell(cellKey);
    try {
      const saveRes = await axiosInstance.put(
        `/catalogue/technical-library/${encodeURIComponent(productId)}`,
        { docType, url: null, fileName: null }
      );
      if (saveRes.data?.data) {
        setDocsMap((prev) => ({
          ...prev,
          [productId]: saveRes.data.data,
        }));
      }
      showToast(`${label} removed.`);
    } catch {
      alert(`Failed to remove ${label}.`);
    } finally {
      setUploadingCell("");
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1480,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.xlsx,.xls,.csv,.doc,.docx,.dwg,.dxf"
        style={{ display: "none" }}
        onChange={handleFileSelected}
      />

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
          gap: 14,
          marginBottom: 22,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Laxmi Gallery / Product Technical Library
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0F172A" }}>
            Product Technical Library ({filteredProducts.length})
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU code or product name..."
            style={{
              height: 38,
              width: 260,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 13,
              outline: "none",
            }}
          />
          <button
            type="button"
            onClick={loadData}
            style={{
              height: 38,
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
            ↻ Refresh
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        {loading && products.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No products found. Add products from <strong>Add Products</strong> to manage technical files here.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1120 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Photo</th>
                  <th style={thStyle}>SKU Code</th>
                  <th style={thStyle}>Product Name</th>
                  {DOC_COLUMNS.map((col) => (
                    <th key={col.key} style={{ ...thStyle, textAlign: "center" }}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => {
                  const pid = String(product.id);
                  const photo =
                    product.image ||
                    (Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : "");
                  const photoUrl = typeof photo === "string" ? photo : photo.url;
                  const rowDocs = docsMap[pid];

                  return (
                    <tr key={pid} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={tdStyle}>
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={product.name}
                            style={{
                              width: 56,
                              height: 56,
                              objectFit: "cover",
                              borderRadius: 8,
                              border: "1px solid #E2E8F0",
                              background: "#F8FAFC",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 56,
                              height: 56,
                              borderRadius: 8,
                              border: "1px dashed #CBD5E1",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 10.5,
                              color: "#94A3B8",
                            }}
                          >
                            No Photo
                          </div>
                        )}
                      </td>

                      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            background: "#F1F5F9",
                            color: "#0F172A",
                            padding: "4px 9px",
                            borderRadius: 6,
                            fontFamily: "monospace",
                            fontSize: 12.5,
                            fontWeight: 700,
                          }}
                        >
                          {product.sku || "—"}
                        </span>
                      </td>

                      <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A", maxWidth: 240 }}>
                        {product.name}
                      </td>

                      {DOC_COLUMNS.map((col) => {
                        const doc = rowDocs ? rowDocs[col.key] : null;
                        const cellKey = `${pid}:${col.key}`;
                        const isBusy = uploadingCell === cellKey;

                        return (
                          <td key={col.key} style={{ ...tdStyle, textAlign: "center" }}>
                            {doc ? (
                              <div
                                style={{
                                  display: "inline-flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 6,
                                }}
                              >
                                <div style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreview({
                                        productName: product.name,
                                        sku: product.sku || "",
                                        docLabel: col.label,
                                        url: doc.url,
                                        fileName: doc.name,
                                      })
                                    }
                                    style={{
                                      padding: "6px 11px",
                                      borderRadius: 7,
                                      border: `1px solid ${col.accentBorder}`,
                                      background: col.accentBg,
                                      color: col.accentText,
                                      fontSize: 12,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {col.viewLabel}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    title={`Replace ${col.label}`}
                                    onClick={() => triggerUpload(pid, col.key)}
                                    style={{
                                      width: 26,
                                      height: 26,
                                      borderRadius: 6,
                                      border: "1px solid #CBD5E1",
                                      background: "#FFFFFF",
                                      color: "#475569",
                                      fontSize: 12,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    ↻
                                  </button>

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    title={`Remove ${col.label}`}
                                    onClick={() => handleRemoveDoc(pid, col.key, col.label)}
                                    style={{
                                      width: 26,
                                      height: 26,
                                      borderRadius: 6,
                                      border: "1px solid #FECACA",
                                      background: "#FEF2F2",
                                      color: "#DC2626",
                                      fontSize: 13,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                    }}
                                  >
                                    ×
                                  </button>
                                </div>
                                <span
                                  title={doc.name}
                                  style={{
                                    fontSize: 10.5,
                                    color: "#64748B",
                                    maxWidth: 165,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {doc.name}
                                </span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => triggerUpload(pid, col.key)}
                                style={{
                                  padding: "7px 13px",
                                  borderRadius: 7,
                                  border: "1px dashed #94A3B8",
                                  background: "#F8FAFC",
                                  color: "#334155",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: isBusy ? "wait" : "pointer",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {isBusy ? "Uploading..." : `+ Upload ${col.label}`}
                              </button>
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

      {/* Document Viewer Modal */}
      {preview && (
        <div
          onClick={() => setPreview(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            zIndex: 1300,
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
              maxWidth: 960,
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.3)",
            }}
          >
            <div
              style={{
                padding: "16px 22px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#0F766E", textTransform: "uppercase" }}>
                  {preview.docLabel}
                </div>
                <h2 style={{ margin: "2px 0 0", fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                  {preview.productName} {preview.sku ? `(${preview.sku})` : ""}
                </h2>
                <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>{preview.fileName}</div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <a
                  href={preview.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #CBD5E1",
                    background: "#F8FAFC",
                    color: "#0F172A",
                    fontSize: 12.5,
                    fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  Open in New Tab
                </a>
                <a
                  href={preview.url}
                  download={preview.fileName}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "none",
                    background: "#0F766E",
                    color: "#FFFFFF",
                    fontSize: 12.5,
                    fontWeight: 700,
                    textDecoration: "none",
                  }}
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #CBD5E1",
                    background: "#FFFFFF",
                    color: "#334155",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>
            </div>

            <div
              style={{
                flex: 1,
                overflow: "auto",
                background: "#F8FAFC",
                padding: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 420,
              }}
            >
              {isImageFile(preview.url, preview.fileName) ? (
                <img
                  src={preview.url}
                  alt={preview.docLabel}
                  style={{
                    maxWidth: "100%",
                    maxHeight: "72vh",
                    objectFit: "contain",
                    borderRadius: 8,
                    boxShadow: "0 4px 16px rgba(15, 23, 42, 0.1)",
                  }}
                />
              ) : isPdfFile(preview.url, preview.fileName) ? (
                <iframe
                  src={preview.url}
                  title={preview.docLabel}
                  style={{
                    width: "100%",
                    height: "72vh",
                    border: "1px solid #E2E8F0",
                    borderRadius: 8,
                    background: "#FFFFFF",
                  }}
                />
              ) : (
                <div style={{ textAlign: "center", padding: 36 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#0F172A", marginBottom: 8 }}>
                    {preview.fileName}
                  </div>
                  <div style={{ fontSize: 13, color: "#64748B", marginBottom: 18 }}>
                    Preview is not available inline for this file format. Click Download to open it.
                  </div>
                  <a
                    href={preview.url}
                    download={preview.fileName}
                    style={{
                      padding: "10px 20px",
                      borderRadius: 8,
                      background: "#0F766E",
                      color: "#FFFFFF",
                      fontSize: 13.5,
                      fontWeight: 700,
                      textDecoration: "none",
                    }}
                  >
                    Download {preview.docLabel}
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "12px 14px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "12px 14px",
  verticalAlign: "middle",
  fontSize: 13,
};
