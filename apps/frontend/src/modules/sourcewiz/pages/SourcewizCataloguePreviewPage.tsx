import React, { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CatalogProductItem } from "../utils/pptxExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import { CatalogueRecord } from "./SourcewizCatalogueHistoryPage";

const STORAGE_KEY = "lii_created_catalogues";

function loadAllCatalogProducts(): CatalogProductItem[] {
  try {
    const saved =
      localStorage.getItem("lii_product_catalogue_items") ||
      localStorage.getItem("lii_product_catalog_items");
    if (saved) {
      const parsed: CatalogProductItem[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_SOURCEWIZ_PRODUCTS;
}

export default function SourcewizCataloguePreviewPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isPreviewMode = searchParams.get("type") === "PREVIEW";

  const [record, setRecord] = useState<CatalogueRecord | null>(null);
  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [showCoverBanner, setShowCoverBanner] = useState(true);
  const [shortlistIds, setShortlistIds] = useState<string[]>([]);
  const [showShortlistOnly, setShowShortlistOnly] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<CatalogProductItem | null>(null);
  const [enteredPasscode, setEnteredPasscode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [passcodeError, setPasscodeError] = useState("");

  useEffect(() => {
    try {
      const list: CatalogueRecord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const found = Array.isArray(list) ? list.find((r) => r.id === id || r.token === id) : null;
      if (!found) return;
      setRecord(found);

      const allProds = loadAllCatalogProducts();
      const byId = new Map<string, CatalogProductItem>();
      allProds.forEach((p) => byId.set(p.id, p));

      const resolved: CatalogProductItem[] = [];
      (found.productIds || []).forEach((pid) => {
        const full = byId.get(pid);
        if (full) {
          resolved.push(full);
        } else {
          const sum = found.productSummaries?.find((s) => s.id === pid);
          if (sum) {
            resolved.push({
              id: sum.id,
              sku: sum.sku || sum.id,
              name: sum.name || "Product",
              category: sum.category || "Furniture",
              subCategory: sum.subCategory,
              material: sum.material,
              sizeCm: sum.sizeCm,
              woodFinish: sum.woodFinish,
              cbm: sum.cbm || 0,
              fobPriceUsd: sum.fobPriceUsd || 0,
              moq: 1,
              image: sum.image,
            });
          }
        }
      });
      setProducts(resolved);
    } catch {
      // ignore
    }
  }, [id]);

  const toggleShortlist = (pid: string) => {
    setShortlistIds((prev) => (prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]));
  };

  const visibleProducts = useMemo(() => {
    if (!showShortlistOnly) return products;
    return products.filter((p) => shortlistIds.includes(p.id));
  }, [products, showShortlistOnly, shortlistIds]);

  const getImg = (p: CatalogProductItem) => p.image || p.images?.[0] || "";

  if (!record) {
    return (
      <div style={{ padding: 64, textAlign: "center", fontFamily: "'Inter', sans-serif", color: "#6b7280" }}>
        Catalogue not found.
      </div>
    );
  }

  if (!isPreviewMode && record.linkDeactivated) {
    return (
      <div style={{ padding: 72, textAlign: "center", fontFamily: "'Inter', sans-serif", color: "#374151" }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Catalogue Link Deactivated</h2>
        <p style={{ color: "#6b7280", fontSize: 14 }}>
          This catalogue link is currently inactive. Please contact the sender for an updated link.
        </p>
      </div>
    );
  }

  if (
    !isPreviewMode &&
    record.linkExpiryDate &&
    new Date(record.linkExpiryDate + "T23:59:59").getTime() < Date.now()
  ) {
    return (
      <div style={{ padding: 72, textAlign: "center", fontFamily: "'Inter', sans-serif", color: "#374151" }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Catalogue Link Expired</h2>
        <p style={{ color: "#6b7280", fontSize: 14 }}>
          This catalogue link expired on {record.linkExpiryDate}. Please request a new link.
        </p>
      </div>
    );
  }

  if (!isPreviewMode && record.linkPasscode && !unlocked) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#F9FAF8",
          fontFamily: "'Inter', sans-serif",
          padding: 20,
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (enteredPasscode.trim() === record.linkPasscode) {
              setUnlocked(true);
              setPasscodeError("");
            } else {
              setPasscodeError("Incorrect password. Please try again.");
            }
          }}
          style={{
            width: "100%",
            maxWidth: 380,
            background: "#ffffff",
            border: "1px solid #ECEEE9",
            borderRadius: 10,
            padding: "28px 26px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
          }}
        >
          <h2 style={{ margin: "0 0 6px", fontSize: 19, fontWeight: 700, color: "#111827" }}>
            Password Protected Catalogue
          </h2>
          <p style={{ margin: "0 0 18px", fontSize: 13.5, color: "#6b7280" }}>
            Enter the password to view <strong>{record.catalogueName}</strong>.
          </p>
          <input
            type="password"
            required
            value={enteredPasscode}
            onChange={(e) => setEnteredPasscode(e.target.value)}
            style={{
              width: "100%",
              height: 40,
              padding: "0 12px",
              border: "1px solid #D9D9D9",
              borderRadius: 6,
              fontSize: 14,
              marginBottom: 10,
              boxSizing: "border-box",
            }}
          />
          {passcodeError && (
            <div style={{ color: "#dc2626", fontSize: 12.5, marginBottom: 10 }}>{passcodeError}</div>
          )}
          <button
            type="submit"
            style={{
              width: "100%",
              height: 40,
              background: "#1B836B",
              color: "#ffffff",
              border: "none",
              borderRadius: 6,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            View Catalogue
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#ffffff", fontFamily: "'Inter', -apple-system, sans-serif", color: "#111111" }}>
      {/* Top Seller Navbar — Exact Sourcewiz Preview Header */}
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "14px 36px",
          borderBottom: "1px solid #EFEFEF",
          background: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 8,
              border: "1px solid #f1f5f9",
              background: "#f8fafc",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 9,
              fontWeight: 800,
              color: "#0284c7",
              lineHeight: 1.1,
            }}
          >
            <span style={{ color: "#16a34a", fontSize: 13 }}>🌳</span>
            <span>laxmi ideal</span>
          </div>
          <span style={{ fontSize: 21, fontWeight: 800, color: "#111111", letterSpacing: "-0.02em" }}>
            Laxmi Ideal Interiors
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowShortlistOnly((v) => !v)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            background: showShortlistOnly ? "#f0fdf4" : "transparent",
            border: showShortlistOnly ? "1px solid #86efac" : "none",
            borderRadius: 6,
            padding: "6px 12px",
            fontSize: 13.5,
            fontWeight: 500,
            color: "#1F2937",
            cursor: "pointer",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill={shortlistIds.length > 0 ? "#115e59" : "none"} stroke="#374151" strokeWidth="1.8">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
          <span>My Shortlist{shortlistIds.length > 0 ? ` (${shortlistIds.length})` : ""}</span>
        </button>
      </header>

      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "14px 36px 64px" }}>
        {/* Pink Preview Alert Banner — Exact Match to step 62 */}
        {isPreviewMode && (
          <div
            style={{
              background: "#FCE8E8",
              padding: "13px 20px",
              borderRadius: 4,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              marginBottom: 22,
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#EF4444">
              <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z" />
            </svg>
            <span style={{ fontSize: 16, fontWeight: 400, color: "#111111" }}>
              This is a preview of the catalogue. Do not share this link with the buyer.
            </span>
          </div>
        )}

        {/* Catalogue Title & Product Count */}
        <div style={{ marginBottom: 16 }}>
          <h1 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: "#111111" }}>
            {record.catalogueName}
          </h1>
          <div style={{ fontSize: 13, color: "#4B5563", marginTop: 4 }}>
            {visibleProducts.length} {visibleProducts.length === 1 ? "Product" : "Products"}
          </div>
        </div>

        {/* Dismissible Company Cover Banner Card */}
        {showCoverBanner && (
          <div
            style={{
              position: "relative",
              background: "linear-gradient(135deg, #f5f6f4 0%, #eceee9 100%)",
              borderRadius: 12,
              padding: "24px 28px",
              marginBottom: 24,
              display: "grid",
              gridTemplateColumns: "2.1fr 1fr",
              gap: 28,
              alignItems: "center",
              border: "1px solid #e5e7eb",
            }}
          >
            <button
              type="button"
              onClick={() => setShowCoverBanner(false)}
              title="Dismiss cover"
              style={{
                position: "absolute",
                top: 14,
                right: 14,
                width: 26,
                height: 26,
                borderRadius: "50%",
                border: "none",
                background: "#ffffff",
                color: "#9ca3af",
                fontSize: 15,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ×
            </button>

            <div
              style={{
                background: "#ffffff",
                borderRadius: 10,
                padding: 12,
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 10,
              }}
            >
              {products.slice(0, 3).map((p, idx) => {
                const im = getImg(p);
                return (
                  <div
                    key={p.id || idx}
                    style={{
                      height: 185,
                      borderRadius: 6,
                      background: "#f8fafc",
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {im ? (
                      <img src={im} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <span style={{ fontSize: 12, color: "#94a3b8" }}>LII</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ textAlign: "center", padding: "0 16px" }}>
              <div
                style={{
                  fontFamily: "Georgia, 'Times New Roman', serif",
                  fontSize: 34,
                  fontWeight: 700,
                  color: "#111111",
                  paddingBottom: 12,
                  borderBottom: "1px solid #6b7280",
                  marginBottom: 12,
                }}
              >
                Laxmi Ideal
              </div>
              <div style={{ fontSize: 18, color: "#4b5563", fontWeight: 300 }}>
                www.laxmiexport.com
              </div>
            </div>
          </div>
        )}

        {/* 4-Column Product Cards Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: 20,
          }}
        >
          {visibleProducts.map((p) => {
            const img = getImg(p);
            const shortlisted = shortlistIds.includes(p.id);
            return (
              <div
                key={p.id}
                onClick={() => setSelectedProduct(p)}
                style={{
                  background: "#ffffff",
                  border: "1px solid #E5E7EB",
                  borderRadius: 10,
                  padding: 16,
                  cursor: "pointer",
                  position: "relative",
                  transition: "box-shadow 0.15s ease",
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleShortlist(p.id);
                  }}
                  title="Shortlist product"
                  style={{
                    position: "absolute",
                    top: 12,
                    right: 12,
                    background: "#ffffff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "50%",
                    width: 30,
                    height: 30,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill={shortlisted ? "#115e59" : "none"} stroke="#374151" strokeWidth="2">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                </button>

                <div
                  style={{
                    height: 220,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 14,
                  }}
                >
                  {img ? (
                    <img src={img} alt={p.name} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
                  ) : (
                    <span style={{ color: "#9ca3af", fontSize: 13 }}>No image</span>
                  )}
                </div>

                <div style={{ borderTop: "1px solid #f3f4f6", paddingTop: 12 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: "#111827" }}>
                    ID - {p.sku || p.id}
                  </div>
                  {p.name && (
                    <div style={{ fontSize: 13, color: "#6b7280", marginTop: 3 }}>
                      {p.name}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Product Detail Lightbox Modal */}
      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              borderRadius: 12,
              maxWidth: 820,
              width: "100%",
              display: "grid",
              gridTemplateColumns: "1.1fr 1fr",
              overflow: "hidden",
              position: "relative",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              style={{
                position: "absolute",
                top: 12,
                right: 14,
                background: "none",
                border: "none",
                fontSize: 22,
                color: "#6b7280",
                cursor: "pointer",
              }}
            >
              ×
            </button>
            <div style={{ background: "#f9fafb", padding: 28, display: "flex", alignItems: "center", justifyContent: "center", minHeight: 340 }}>
              {getImg(selectedProduct) ? (
                <img src={getImg(selectedProduct)} alt="" style={{ maxWidth: "100%", maxHeight: 300, objectFit: "contain" }} />
              ) : (
                <span style={{ color: "#9ca3af" }}>No image</span>
              )}
            </div>
            <div style={{ padding: "28px 26px" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#111827" }}>
                ID: {selectedProduct.sku || selectedProduct.id}
              </div>
              <div style={{ fontSize: 14, color: "#4b5563", marginTop: 4, marginBottom: 18 }}>
                {selectedProduct.name}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
                {selectedProduct.category && (
                  <div><strong style={{ color: "#6b7280" }}>Category:</strong> {selectedProduct.category}</div>
                )}
                {selectedProduct.subCategory && (
                  <div><strong style={{ color: "#6b7280" }}>Sub Category:</strong> {selectedProduct.subCategory}</div>
                )}
                {selectedProduct.material && (
                  <div><strong style={{ color: "#6b7280" }}>Material:</strong> {selectedProduct.material}</div>
                )}
                {(selectedProduct.sizeCm || selectedProduct.dimensions) && (
                  <div><strong style={{ color: "#6b7280" }}>Size (CM):</strong> {selectedProduct.sizeCm || selectedProduct.dimensions}</div>
                )}
                {selectedProduct.woodFinish && (
                  <div><strong style={{ color: "#6b7280" }}>Wood Finish:</strong> {selectedProduct.woodFinish}</div>
                )}
                {Boolean(selectedProduct.cbm) && (
                  <div><strong style={{ color: "#6b7280" }}>CBM:</strong> {Number(selectedProduct.cbm).toFixed(3)}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
