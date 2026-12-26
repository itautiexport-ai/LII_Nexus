import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { useModuleCrudPermissions } from "../../auth/hooks/usePermissions";
import { CatalogProductItem } from "../utils/pptxExport";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";

interface ProductApprovalState {
  authorized: boolean;
  authorizedBy?: string | null;
  authorizedAt?: string | null;
  approved: boolean;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

const FALLBACK_IMG =
  "";

function getPrimaryImage(p: CatalogProductItem): string {
  if (p.image) return p.image;
  if (Array.isArray(p.images) && p.images.length > 0) {
    const first = p.images[0];
    if (typeof first === "string") return first;
    if (first?.url) return first.url;
  }
  return FALLBACK_IMG;
}

function getAllImages(p: CatalogProductItem): string[] {
  const urls: string[] = [];
  if (p.image) urls.push(p.image);
  if (Array.isArray(p.images)) {
    p.images.forEach((img) => {
      const u = typeof img === "string" ? img : img?.url || "";
      if (u && !urls.includes(u)) urls.push(u);
    });
  }
  return urls;
}

export default function SourcewizListProductsPage() {
  const navigate = useNavigate();
  const { canRead: canReadGallery, canWrite: canWriteGallery, canEdit: canEditGallery } = useModuleCrudPermissions("Laxmi Gallery");
  const [products, setProducts] = useState<CatalogProductItem[]>(() => readCachedCatalogueProducts([]));
  const [approvals, setApprovals] = useState<Record<string, ProductApprovalState>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>("");
  const [viewingProduct, setViewingProduct] = useState<CatalogProductItem | null>(null);
  const [busyKey, setBusyKey] = useState<string>("");
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [prods, appRes] = await Promise.all([
        fetchCatalogueProductsFromDb().catch(() => readCachedCatalogueProducts([])),
        axiosInstance
          .get("/catalogue/product-approvals")
          .then((r) => r.data?.data || {})
          .catch(() => ({})),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setApprovals(appRes && typeof appRes === "object" ? appRes : {});
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(products.length === 0);
    const onUpdated = () => {
      void loadData(false);
    };
    const onFocus = () => {
      loadData(false);
    };
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onUpdated);
    window.addEventListener("storage", onUpdated);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onUpdated);
      window.removeEventListener("storage", onUpdated);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.sku || "").toLowerCase().includes(q) ||
        String(p.buyerCode || "").toLowerCase().includes(q)
    );
  }, [products, search]);

  const handleAction = async (product: CatalogProductItem, action: "authorize" | "approve") => {
    if (!canEditGallery) { showToast("Editing products is not allowed for your account."); return; }
    const key = `${product.id}:${action}`;
    setBusyKey(key);
    try {
      const res = await axiosInstance.put(`/catalogue/product-approvals/${encodeURIComponent(product.id)}`, {
        action,
      });
      const updated: ProductApprovalState | undefined = res.data?.data;
      if (updated) {
        setApprovals((prev) => ({ ...prev, [product.id]: updated }));
      }
      if (action === "approve") {
        window.dispatchEvent(new Event(CATALOGUE_PRODUCTS_UPDATED_EVENT));
      }
      showToast(action === "authorize" ? `Product "${product.name}" authorized` : `Product "${product.name}" approved and published to Products`);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || `Could not ${action} product.`);
    } finally {
      setBusyKey("");
    }
  };

  const renderDetailRow = (label: string, value?: string | number | null) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ fontSize: 11.5, fontWeight: 600, color: "#64748B" }}>{label}</span>
      <span
        style={{
          fontSize: 13.5,
          fontWeight: 600,
          color: value !== undefined && value !== null && String(value).trim() !== "" ? "#0F172A" : "#94A3B8",
          padding: "8px 10px",
          borderRadius: 7,
          background: "#F8FAFC",
          border: "1px solid #E2E8F0",
          minHeight: 36,
          boxSizing: "border-box",
          whiteSpace: "pre-wrap",
        }}
      >
        {value !== undefined && value !== null && String(value).trim() !== "" ? String(value) : "—"}
      </span>
    </div>
  );

  if (!canReadGallery) return <div role="alert">You do not have permission to view Gallery products.</div>;

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "26px 34px 60px",
        maxWidth: 1320,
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

      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
          marginBottom: 22,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 6 }}>
            Laxmi Gallery <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 500 }}>List Products</span>
          </div>
          <h1 style={{ fontSize: 25, fontWeight: 800, margin: 0, letterSpacing: "-0.02em" }}>
            List Products
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Product Name or SKU Code..."
            style={{
              height: 38,
              width: 260,
              maxWidth: "100%",
              padding: "0 12px",
              border: "1px solid #CBD5E1",
              borderRadius: 8,
              fontSize: 13.5,
              outline: "none",
            }}
          />
          {canWriteGallery && (
            <button
              type="button"
              onClick={() => navigate("/admin/sourcewiz/product-details/add")}
              style={{
                height: 38,
                padding: "0 18px",
                borderRadius: 8,
                border: "none",
                background: "#0F766E",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              + Add Product
            </button>
          )}
        </div>
      </div>

      {/* Clean Products Table: Image | Product Name | SKU Code | View | Authorize | Approve */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
        }}
      >
        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading products...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No products found. Use <strong>Add Products</strong> to add your first product.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ background: "#F8FAFC" }}>
                  <th style={{ padding: "13px 18px", textAlign: "left", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0", width: 92 }}>
                    Image
                  </th>
                  <th style={{ padding: "13px 18px", textAlign: "left", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0" }}>
                    Product Name
                  </th>
                  <th style={{ padding: "13px 18px", textAlign: "left", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0" }}>
                    SKU Code
                  </th>
                  <th style={{ padding: "13px 18px", textAlign: "center", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0", width: 120 }}>
                    View
                  </th>
                  <th style={{ padding: "13px 18px", textAlign: "center", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0", width: 160 }}>
                    Authorize
                  </th>
                  <th style={{ padding: "13px 18px", textAlign: "center", fontSize: 12.5, fontWeight: 700, color: "#475569", borderBottom: "1px solid #E2E8F0", width: 160 }}>
                    Approve
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => {
                  const st = approvals[product.id] || { authorized: false, approved: false };
                  const authBusy = busyKey === `${product.id}:authorize`;
                  const appBusy = busyKey === `${product.id}:approve`;

                  return (
                    <tr key={product.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "12px 18px" }}>
                        <img
                          src={getPrimaryImage(product)}
                          alt={product.name || product.sku}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                          }}
                          style={{
                            width: 54,
                            height: 54,
                            objectFit: "cover",
                            borderRadius: 8,
                            border: "1px solid #E2E8F0",
                            display: "block",
                          }}
                        />
                      </td>
                      <td style={{ padding: "12px 18px", fontWeight: 700, color: "#0F172A" }}>
                        {product.name || "—"}
                      </td>
                      <td style={{ padding: "12px 18px", fontWeight: 600, color: "#334155" }}>
                        {product.sku || product.id}
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => setViewingProduct(product)}
                          style={{
                            height: 34,
                            padding: "0 16px",
                            borderRadius: 7,
                            border: "1px solid #CBD5E1",
                            background: "#FFFFFF",
                            color: "#0F172A",
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          View
                        </button>
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "center" }}>
                        {st.authorized ? (
                          <div>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "5px 12px",
                                borderRadius: 99,
                                background: "#DBEAFE",
                                color: "#1D4ED8",
                                fontSize: 12.5,
                                fontWeight: 700,
                              }}
                            >
                              ✓ Authorized
                            </span>
                            {st.authorizedBy && (
                              <div style={{ fontSize: 11, color: "#64748B", marginTop: 3 }}>by {st.authorizedBy}</div>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => handleAction(product, "authorize")}
                            style={{
                              height: 34,
                              padding: "0 16px",
                              borderRadius: 7,
                              border: "1px solid #93C5FD",
                              background: "#EFF6FF",
                              color: "#1D4ED8",
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: authBusy ? "wait" : "pointer",
                            }}
                          >
                            {authBusy ? "..." : "Authorize"}
                          </button>
                        )}
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "center" }}>
                        {st.approved ? (
                          <div>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "5px 12px",
                                borderRadius: 99,
                                background: "#DCFCE7",
                                color: "#15803D",
                                fontSize: 12.5,
                                fontWeight: 700,
                              }}
                            >
                              ✓ Approved
                            </span>
                            {st.approvedBy && (
                              <div style={{ fontSize: 11, color: "#64748B", marginTop: 3 }}>by {st.approvedBy}</div>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={appBusy || !st.authorized}
                            title={!st.authorized ? "Authorize product first to unlock Approve" : "Approve product"}
                            onClick={() => handleAction(product, "approve")}
                            style={{
                              height: 34,
                              padding: "0 16px",
                              borderRadius: 7,
                              border: !st.authorized ? "1px solid #CBD5E1" : "none",
                              background: !st.authorized ? "#F1F5F9" : "#059669",
                              color: !st.authorized ? "#94A3B8" : "#FFFFFF",
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: !st.authorized ? "not-allowed" : appBusy ? "wait" : "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                            }}
                          >
                            {!st.authorized ? "🔒 Approve" : appBusy ? "..." : "Approve"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Form View Modal */}
      {viewingProduct && (
        <div
          onClick={() => setViewingProduct(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1250,
            background: "rgba(15, 23, 42, 0.55)",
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
              borderRadius: 16,
              width: "100%",
              maxWidth: 940,
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.25)",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                position: "sticky",
                top: 0,
                background: "#FFFFFF",
                padding: "16px 24px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                zIndex: 10,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
                  {viewingProduct.name || "Product Form Details"}
                </h2>
                <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
                  SKU Code: <strong>{viewingProduct.sku || viewingProduct.id}</strong>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/sourcewiz/product-details/edit/${encodeURIComponent(viewingProduct.id)}/basic`)}
                  style={{
                    height: 34,
                    padding: "0 14px",
                    borderRadius: 7,
                    border: "1px solid #C7D2FE",
                    background: "#EEF2FF",
                    color: "#3730A3",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Edit Form
                </button>
                <button
                  type="button"
                  onClick={() => setViewingProduct(null)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    border: "1px solid #E2E8F0",
                    background: "#F8FAFC",
                    color: "#334155",
                    fontSize: 18,
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>
              </div>
            </div>

            {/* Modal Body — Full Product Form */}
            <div style={{ padding: "20px 24px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Product Images */}
              {getAllImages(viewingProduct).length > 0 && (
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", marginBottom: 8 }}>Product Images</div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {getAllImages(viewingProduct).map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt=""
                        style={{
                          width: 96,
                          height: 96,
                          objectFit: "cover",
                          borderRadius: 10,
                          border: "1px solid #E2E8F0",
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* 1. Basic Details */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 700, color: "#0F766E" }}>1. Basic Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
                  {renderDetailRow("Category", viewingProduct.category)}
                  {renderDetailRow("Sub Category", viewingProduct.subCategory)}
                  {renderDetailRow("Product ID / SKU Code", viewingProduct.sku || viewingProduct.id)}
                  {renderDetailRow("Buyer Code", viewingProduct.buyerCode)}
                </div>
              </div>

              {/* 2. Product Info */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 700, color: "#0F766E" }}>2. Product Info</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
                  {renderDetailRow("Product Name", viewingProduct.name)}
                  {renderDetailRow("Collection Name", viewingProduct.collectionName)}
                  {renderDetailRow("Material", viewingProduct.material)}
                  {renderDetailRow("Size (CM)", viewingProduct.sizeCm || viewingProduct.dimensions)}
                  {renderDetailRow("Assembled / KD", viewingProduct.assembledKd)}
                  {renderDetailRow(
                    "Selling Price",
                    viewingProduct.fobPriceUsd ? `$${viewingProduct.fobPriceUsd.toFixed(2)}` : ""
                  )}
                  {renderDetailRow("Metal Finish", viewingProduct.metalFinish)}
                  {renderDetailRow("Wood Finish", viewingProduct.woodFinish)}
                  {renderDetailRow("CBM", viewingProduct.cbm)}
                  {renderDetailRow("Net Weight", viewingProduct.netWeight)}
                  {renderDetailRow("Gross Weight", viewingProduct.grossWeight)}
                  {renderDetailRow("20'ft", viewingProduct.container20ft)}
                  {renderDetailRow("Loadability (40'ft HC)", viewingProduct.loadability40hc)}
                  {renderDetailRow("40'ft GP", viewingProduct.gp40ft)}
                </div>
              </div>

              {/* 3. Internal Details */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 700, color: "#0F766E" }}>3. Internal Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
                  {renderDetailRow("Theme", viewingProduct.theme)}
                  {renderDetailRow("Season", viewingProduct.season)}
                  {renderDetailRow("Product Cost", viewingProduct.productCost)}
                  {renderDetailRow("Search Keywords", viewingProduct.searchKeywords)}
                  {renderDetailRow("Vendor Name", viewingProduct.vendorName)}
                  {renderDetailRow("Exclusive For Buyer", viewingProduct.exclusiveFor)}
                </div>
              </div>

              {/* 4. Production Details */}
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "16px 18px" }}>
                <h3 style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 700, color: "#0F766E" }}>4. Production Details</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 14 }}>
                  {renderDetailRow("Sampling Time", viewingProduct.samplingTime)}
                  {renderDetailRow("Production Time", viewingProduct.productionTime)}
                  {renderDetailRow("MOQ", viewingProduct.moq)}
                  {renderDetailRow("Remarks", viewingProduct.remarks)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
