import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { CatalogProductItem } from "../utils/pptxExport";
import {
  DEFAULT_DETAILS_QR_LABEL_ATTRS,
  DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS,
  generateAndDownloadSourcewizLabelsPdf,
  SourcewizLabelFormat,
} from "../utils/labelPdfGenerator";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  deleteCatalogueProductsEverywhere,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { useIsSystemAdmin, useModuleCrudPermissions } from "../../auth/hooks/usePermissions";

const FALLBACK_IMG = "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=1000&q=80";

// 7 Angles gallery images for signature products matching screenshot
const SIGNATURE_PRODUCT_GALLERIES: Record<string, string[]> = {
  "12834": [
    "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1580481077195-c328a37db729?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1540574163026-643ea20ade25?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=80",
  ],
  "12655": [
    "https://images.unsplash.com/photo-1595428774223-ef52624120d2?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1538688525198-9b88f6f53126?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1594040226829-7f251ab46d80?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=80",
  ],
  "1309": [
    "https://images.unsplash.com/photo-1580481077195-c328a37db729?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1503602642458-232111445657?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1000&q=80",
  ],
  "2702": [
    "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1598300042247-d088f8ab3a91?auto=format&fit=crop&w=1000&q=80",
  ],
};

export default function SourcewizProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isSysAdmin = useIsSystemAdmin();
  const { canEdit: canEditGallery, canDelete: canDeleteGallery } =
    useModuleCrudPermissions("Laxmi Gallery");
  const isAdmin =
    isSysAdmin ||
    (user?.email || "").toLowerCase().trim() === "admin@liinexus.com" ||
    (user?.email || "").toLowerCase().trim() === "admin" ||
    (user?.roles || []).some((r) => r.toLowerCase().includes("admin"));

  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [showBasePrice, setShowBasePrice] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<
    "basic" | "variants" | "packing" | "costing" | "attachments"
  >("basic");

  useEffect(() => {
    setShowBasePrice(false);
  }, [id]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  useEffect(() => {
    setProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((fresh) => {
      setProducts(fresh);
    });
    const onLocalRefresh = () => setProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
    window.addEventListener("storage", onLocalRefresh);
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onLocalRefresh);
    return () => {
      window.removeEventListener("storage", onLocalRefresh);
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onLocalRefresh);
    };
  }, []);

  const currentIndex = products.findIndex(
    (p) => String(p.id) === String(id) || String(p.sku) === String(id)
  );

  const product: CatalogProductItem =
    currentIndex !== -1
      ? products[currentIndex]
      : DEFAULT_SOURCEWIZ_PRODUCTS.find((p) => String(p.id) === String(id)) ||
        products[0] ||
        DEFAULT_SOURCEWIZ_PRODUCTS[0];

  const prevProduct = currentIndex > 0 ? products[currentIndex - 1] : null;
  const nextProduct =
    currentIndex >= 0 && currentIndex < products.length - 1
      ? products[currentIndex + 1]
      : null;

  // Gallery images: Prefer signature 7 angles or product images
  const galleryImages: string[] =
    SIGNATURE_PRODUCT_GALLERIES[String(product.sku || product.id)] ||
    (product.images && product.images.length > 0
      ? product.images
      : product.image
      ? [product.image]
      : [FALLBACK_IMG]);

  const activeImage = galleryImages[selectedImageIndex] || galleryImages[0] || FALLBACK_IMG;

  const handleDelete = async () => {
    if (!isAdmin) {
      alert("Permission denied. Deletion is strictly reserved for Admin.");
      return;
    }
    const updated = products.filter(
      (p) => String(p.id) !== String(product.id) && String(p.sku) !== String(product.sku)
    );
    await deleteCatalogueProductsEverywhere([String(product.id)], updated);
    navigate("/admin/sourcewiz/products");
  };

  const handleShareLink = () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    });
  };

  return (
    <div
      style={{
        padding: "16px 36px 60px",
        maxWidth: "1680px",
        margin: "0 auto",
        fontFamily:
          "var(--sw-font-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
        color: "#111827",
      }}
    >
      {/* PRODUCT TITLE & ACTIONS BAR */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
          marginBottom: "16px",
        }}
      >
        {/* Left: Back Arrow Circle & Product ID */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <button
            type="button"
            onClick={() => navigate("/admin/sourcewiz/products")}
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "#f3f4f6",
              border: "1px solid #e5e7eb",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#374151",
              transition: "all 0.15s ease",
            }}
            title="Back to All Products"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>

          <h1
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "#111827",
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {product.sku || product.id}
          </h1>
        </div>

        {/* Right: Prev/Next Pagers, Trash, Download Label, Edit Mode */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {/* Previous / Next Button Group */}
          <div
            style={{
              display: "inline-flex",
              borderRadius: "8px",
              border: "1px solid #e5e7eb",
              background: "#ffffff",
              overflow: "hidden",
            }}
          >
            <button
              type="button"
              disabled={!prevProduct}
              onClick={() => {
                if (prevProduct) {
                  navigate(`/admin/sourcewiz/products/${prevProduct.id}`);
                  setSelectedImageIndex(0);
                }
              }}
              style={{
                padding: "8px 12px",
                border: "none",
                background: "transparent",
                color: prevProduct ? "#374151" : "#d1d5db",
                cursor: prevProduct ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRight: "1px solid #e5e7eb",
              }}
              title="Previous Product"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
            <button
              type="button"
              disabled={!nextProduct}
              onClick={() => {
                if (nextProduct) {
                  navigate(`/admin/sourcewiz/products/${nextProduct.id}`);
                  setSelectedImageIndex(0);
                }
              }}
              style={{
                padding: "8px 12px",
                border: "none",
                background: "transparent",
                color: nextProduct ? "#374151" : "#d1d5db",
                cursor: nextProduct ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Next Product"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>

          {/* Delete Trash Button */}
          {canDeleteGallery && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              style={{
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid #e5e7eb",
                background: "#ffffff",
                color: "#6b7280",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s ease",
              }}
              title="Delete Product"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
            </button>
          )}

          {/* Download Label Button */}
          <button
            type="button"
            onClick={() => setShowLabelModal(true)}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              border: "1.5px solid #2dd4bf",
              background: "#ffffff",
              color: "#0f766e",
              fontSize: "13.5px",
              fontWeight: 600,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "7px",
              transition: "all 0.15s ease",
            }}
          >
            {/* QR / Barcode Icon */}
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#0f766e"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="6" height="6" x="3" y="3" rx="1" />
              <rect width="6" height="6" x="15" y="3" rx="1" />
              <rect width="6" height="6" x="3" y="15" rx="1" />
              <path d="m15 15 3 3" />
              <path d="m18 15-3 3" />
              <path d="M21 21v-3" />
              <path d="M21 15h-3" />
            </svg>
            <span>Download Label</span>
          </button>

          {/* Edit Mode Button */}
          {canEditGallery && (
            <Link
              to={`/admin/sourcewiz/product-details/edit/${encodeURIComponent(product.id)}/basic`}
              style={{
                padding: "8px 18px",
                borderRadius: "8px",
                border: "none",
                background: "#115e59",
                color: "#ffffff",
                fontSize: "13.5px",
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
                boxShadow: "0 1px 3px rgba(17, 94, 89, 0.2)",
              }}
            >
              <span>Edit Mode</span>
            </Link>
          )}
        </div>
      </div>

      {/* HORIZONTAL DETAIL TABS */}
      <div
        style={{
          display: "flex",
          gap: "28px",
          borderBottom: "1.5px solid #e5e7eb",
          marginBottom: "28px",
        }}
      >
        {[
          { id: "basic", label: "Basic information" },
          { id: "variants", label: "Variants" },
          { id: "packing", label: "Packing & Loadability" },
          { id: "costing", label: "Costing" },
          { id: "attachments", label: "Attachments" },
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                background: "none",
                border: "none",
                padding: "10px 4px 14px",
                fontSize: "14.5px",
                fontWeight: isActive ? 600 : 500,
                color: isActive ? "#0f766e" : "#6b7280",
                cursor: "pointer",
                position: "relative",
              }}
            >
              {tab.label}
              {isActive && (
                <span
                  style={{
                    position: "absolute",
                    bottom: "-1.5px",
                    left: 0,
                    right: 0,
                    height: "2.5px",
                    background: "#0f766e",
                    borderRadius: "2px",
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: BASIC INFORMATION */}
      {activeTab === "basic" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.35fr) minmax(340px, 0.9fr)",
            gap: "44px",
            alignItems: "start",
          }}
        >
          {/* LEFT: IMAGE CAROUSEL & THUMBNAILS GALLERY */}
          <div>
            {/* Counter: "1 of 7" */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                fontSize: "12.5px",
                color: "#6b7280",
                fontWeight: 500,
                marginBottom: "8px",
              }}
            >
              {selectedImageIndex + 1} of {galleryImages.length}
            </div>

            {/* Large Main Image Display */}
            <div
              style={{
                height: "clamp(460px, 64vh, 720px)",
                background: "#ffffff",
                borderRadius: "14px",
                border: "1px solid #f1f5f9",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                padding: "12px",
              }}
            >
              <img
                src={activeImage}
                alt={product.name || `Product ${product.sku}`}
                style={{
                  width: "100%",
                  height: "100%",
                  maxHeight: "100%",
                  maxWidth: "100%",
                  objectFit: "contain",
                  transition: "opacity 0.2s ease",
                }}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = FALLBACK_IMG;
                }}
              />

              {/* Share Icon at Bottom Right */}
              <button
                type="button"
                onClick={handleShareLink}
                style={{
                  position: "absolute",
                  bottom: "16px",
                  right: "16px",
                  background: "#ffffff",
                  border: "1px solid #e5e7eb",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#6b7280",
                  boxShadow: "0 2px 5px rgba(0,0,0,0.06)",
                }}
                title={copyFeedback ? "Copied!" : "Copy Product Link"}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </button>
            </div>

            {/* Carousel Dots */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "8px",
                margin: "14px 0 20px 0",
              }}
            >
              {galleryImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedImageIndex(idx)}
                  style={{
                    width: selectedImageIndex === idx ? "8px" : "6px",
                    height: selectedImageIndex === idx ? "8px" : "6px",
                    borderRadius: "50%",
                    background: selectedImageIndex === idx ? "#6b7280" : "#d1d5db",
                    border: "none",
                    cursor: "pointer",
                    padding: 0,
                    transition: "all 0.15s ease",
                  }}
                />
              ))}
            </div>

            {/* Thumbnails Row */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                overflowX: "auto",
                paddingBottom: "8px",
              }}
            >
              {galleryImages.map((imgUrl, idx) => {
                const isActive = selectedImageIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedImageIndex(idx)}
                    style={{
                      width: "68px",
                      height: "68px",
                      borderRadius: "8px",
                      border: isActive ? "2px solid #111827" : "1px solid #e5e7eb",
                      background: "#ffffff",
                      padding: "4px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      outline: "none",
                    }}
                  >
                    <img
                      src={imgUrl}
                      alt={`Thumb ${idx + 1}`}
                      style={{
                        maxHeight: "100%",
                        maxWidth: "100%",
                        objectFit: "contain",
                      }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = FALLBACK_IMG;
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: DETAILS & SPECS TABLE */}
          <div style={{ paddingTop: "12px" }}>
            {/* Top Summary Block */}
            <div style={{ marginBottom: "24px" }}>
              <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 500, marginBottom: "6px" }}>
                Base selling price
              </div>
              <div style={{ marginBottom: "18px" }}>
                {showBasePrice ? (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
                    <span style={{ fontSize: "16px", fontWeight: 700, color: "#111827" }}>
                      {product.fobPriceUsd ? `$${product.fobPriceUsd.toFixed(2)}` : "-- --"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBasePrice(false)}
                      style={{
                        padding: "3px 10px",
                        borderRadius: "6px",
                        border: "1px solid #d1d5db",
                        background: "#f9fafb",
                        color: "#4b5563",
                        fontSize: "12px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Hide
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowBasePrice(true)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "5px 12px",
                      borderRadius: "6px",
                      border: "1px solid #0d9488",
                      background: "#f0fdfa",
                      color: "#0f766e",
                      fontSize: "12.5px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    View
                  </button>
                )}
              </div>

              <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 500, marginBottom: "4px" }}>
                Category
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#111827", marginBottom: "18px" }}>
                {product.category || "Furniture"}
              </div>

              <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 500, marginBottom: "4px" }}>
                Sub Category
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#111827", marginBottom: "18px" }}>
                {product.subCategory || "Chair"}
              </div>

              <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 500, marginBottom: "4px" }}>
                Product ID
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "#111827" }}>
                {product.sku || product.id}
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: "1px", background: "#e5e7eb", margin: "24px 0" }} />

            {/* Specifications Key-Value List */}
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Collection Name
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.collectionName || "Chair"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Material
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.material || "Wood Plus Leatherette, Iron"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Size (CM)
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.sizeCm || product.dimensions || "80X75X82"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Product Name
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.name || "Chair"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Assembled/KD
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.assembledKd || "FIXED"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  Metal Finish
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.metalFinish || "Black"}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                  CBM
                </span>
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                  {product.cbm || "0.453"}
                </span>
              </div>

              {product.woodFinish && (
                <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                  <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                    Wood Finish
                  </span>
                  <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                    {product.woodFinish}
                  </span>
                </div>
              )}

              {[
                { label: "Color", val: product.color || product.fullDetails?.color },
                { label: "Production Technique", val: product.productionTechnique || product.fullDetails?.productionTechnique },
                { label: "20'ft", val: product.container20ft || product.fullDetails?.ft20 || product.fullDetails?.container20ft },
                { label: "Loadability (40'ft HC)", val: product.loadability40hc || product.fullDetails?.loadability40ftHc },
                { label: "40'ft GP", val: product.gp40ft ? `${product.gp40ft}` : product.fullDetails?.gp40ft },
                { label: "Net Weight (KG)", val: product.netWeight || product.fullDetails?.netWeight },
                { label: "Gross Weight (KG)", val: product.grossWeight || product.fullDetails?.grossWeight },
                { label: "Theme", val: product.theme || product.fullDetails?.theme },
                { label: "Season", val: product.season || product.fullDetails?.season },
                { label: "Product Cost", val: product.productCost || product.fullDetails?.internalCostPriceVal },
                { label: "Search keywords", val: product.searchKeywords || product.fullDetails?.searchKeywords },
                { label: "Vendor Name", val: product.vendorName || product.fullDetails?.vendorName },
                { label: "Price from Vendor", val: product.priceFromVendor || product.fullDetails?.priceFromVendorVal },
                { label: "Exclusive For", val: product.exclusiveFor || product.fullDetails?.exclusiveFor },
                { label: "Sampling Time", val: product.samplingTime || product.fullDetails?.samplingTime },
                { label: "Production Time", val: product.productionTime || product.fullDetails?.productionTime || product.fullDetails?.leadTimeDays },
                { label: "Remarks", val: product.remarks || product.fullDetails?.remarks },
                { label: "Buyer session notes", val: product.buyerSessionNotes || product.fullDetails?.buyerSessionNotes },
              ]
                .filter((row) => row.val !== undefined && row.val !== null && String(row.val).trim() !== "")
                .map((row) => (
                  <div
                    key={row.label}
                    style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}
                  >
                    <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                      {row.label}
                    </span>
                    <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                      {row.val}
                    </span>
                  </div>
                ))}

              {product.moq && (
                <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                  <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                    MOQ
                  </span>
                  <span style={{ fontSize: "14px", fontWeight: 600, color: "#111827" }}>
                    {product.moq} Pcs
                  </span>
                </div>
              )}

              {product.stockStatus && (
                <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", alignItems: "baseline" }}>
                  <span style={{ fontSize: "13px", color: "#6b7280", fontWeight: 500 }}>
                    Stock Availability
                  </span>
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#15803d",
                      background: "#dcfce7",
                      padding: "3px 10px",
                      borderRadius: "9999px",
                      display: "inline-block",
                      width: "fit-content",
                    }}
                  >
                    {product.stockStatus}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: VARIANTS */}
      {activeTab === "variants" && (
        <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e5e7eb", padding: "28px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#111827", margin: "0 0 16px 0" }}>
            Available Color & Material Variants
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "20px" }}>
            {[
              { color: "Cognac Tan", sku: `${product.sku}-CGN`, swatch: "#c2410c", status: "Active" },
              { color: "Charcoal Black", sku: `${product.sku}-BLK`, swatch: "#18181b", status: "Active" },
              { color: "Olive Green", sku: `${product.sku}-OLV`, swatch: "#3f6212", status: "Active" },
              { color: "Cream Boucle", sku: `${product.sku}-CRM`, swatch: "#fef3c7", status: "Made to Order" },
            ].map((variant) => (
              <div
                key={variant.sku}
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "12px",
                  padding: "16px",
                  display: "flex",
                  alignItems: "center",
                  gap: "14px",
                }}
              >
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    background: variant.swatch,
                    border: "2px solid #ffffff",
                    boxShadow: "0 0 0 1px #d1d5db",
                    flexShrink: 0,
                  }}
                />
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "#111827" }}>
                    {variant.color}
                  </div>
                  <div style={{ fontSize: "12px", color: "#6b7280" }}>SKU: {variant.sku}</div>
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "#0f766e" }}>{variant.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: PACKING & LOADABILITY */}
      {activeTab === "packing" && (
        <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e5e7eb", padding: "28px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#111827", margin: "0 0 20px 0" }}>
            Export Packaging & Container Loadability
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "24px" }}>
            <div style={{ background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>
                Package Dimensions
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#0f172a", marginTop: "8px" }}>
                {product.sizeCm || product.dimensions || "85 x 80 x 88 cm"}
              </div>
              <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "4px" }}>
                5-ply corrugated carton with corner protectors
              </div>
            </div>

            <div style={{ background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>
                CBM per Carton
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#0f172a", marginTop: "8px" }}>
                {product.cbm || "0.453"} m³
              </div>
              <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "4px" }}>
                Gross Weight: 18.5 kg / Net: 15.2 kg
              </div>
            </div>

            <div style={{ background: "#f8fafc", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>
                40'ft GP Container Load
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#0f172a", marginTop: "8px" }}>
                {product.gp40ft || "148"} Units
              </div>
              <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "4px" }}>
                40'HC capacity: ~172 Units
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: COSTING */}
      {activeTab === "costing" && (
        <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e5e7eb", padding: "28px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#111827", margin: "0 0 16px 0" }}>
            Commercial Costing & Estimation
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
            <div style={{ border: "1px solid #e5e7eb", borderRadius: "12px", padding: "20px" }}>
              <h4 style={{ margin: "0 0 14px 0", fontSize: "14px", fontWeight: 700, color: "#111827" }}>
                Bill of Materials (BOM)
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Wood & Inner Frame:</span>
                  <span style={{ fontWeight: 600 }}>$45.00</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Leatherette Upholstery:</span>
                  <span style={{ fontWeight: 600 }}>$52.00</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Metal Sled Frame & Powder Coating:</span>
                  <span style={{ fontWeight: 600 }}>$38.00</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>High-Density Foam & Webbing:</span>
                  <span style={{ fontWeight: 600 }}>$18.00</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Labor & Assembly:</span>
                  <span style={{ fontWeight: 600 }}>$20.00</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#6b7280" }}>Packaging & Export Box:</span>
                  <span style={{ fontWeight: 600 }}>$12.00</span>
                </div>
              </div>
            </div>

            <div style={{ background: "#f0fdfa", border: "1.5px solid #2dd4bf", borderRadius: "12px", padding: "20px" }}>
              <h4 style={{ margin: "0 0 8px 0", fontSize: "14px", fontWeight: 700, color: "#0f766e" }}>
                FOB Price Summary
              </h4>
              <div style={{ fontSize: "28px", fontWeight: 800, color: "#0f766e", margin: "12px 0" }}>
                ${product.fobPriceUsd ? product.fobPriceUsd.toFixed(2) : "185.00"}
              </div>
              <p style={{ fontSize: "12.5px", color: "#115e59", margin: "0 0 16px 0" }}>
                FOB Nhava Sheva (Port of Mumbai). Based on standard MOQ of {product.moq || 50} pcs.
              </p>
              <Link
                to="/costing"
                style={{
                  background: "#0f766e",
                  color: "#ffffff",
                  padding: "8px 16px",
                  borderRadius: "8px",
                  fontSize: "12.5px",
                  fontWeight: 600,
                  textDecoration: "none",
                  display: "inline-block",
                }}
              >
                Open Costing Module →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT: ATTACHMENTS */}
      {activeTab === "attachments" && (
        <div style={{ background: "#ffffff", borderRadius: "14px", border: "1px solid #e5e7eb", padding: "28px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#111827", margin: "0 0 16px 0" }}>
            Documents & Digital Assets
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "16px" }}>
            {[
              { name: `${product.sku}_Spec_Sheet.pdf`, size: "1.4 MB", type: "PDF Specification" },
              { name: `${product.sku}_CAD_3D.dwg`, size: "8.2 MB", type: "3D CAD Model" },
              { name: `${product.sku}_Assembly_Guide.pdf`, size: "950 KB", type: "Instruction Manual" },
              { name: `Compliance_Test_Report.pdf`, size: "2.1 MB", type: "EN 12520 Test Report" },
            ].map((file) => (
              <div
                key={file.name}
                style={{
                  border: "1px solid #e5e7eb",
                  borderRadius: "10px",
                  padding: "16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ fontSize: "13px", fontWeight: 700, color: "#111827" }}>
                    {file.name}
                  </div>
                  <div style={{ fontSize: "11.5px", color: "#6b7280" }}>
                    {file.type} • {file.size}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => alert(`Downloading ${file.name}...`)}
                  style={{
                    background: "#f0fdfa",
                    border: "1px solid #99f6e4",
                    color: "#0f766e",
                    borderRadius: "6px",
                    padding: "5px 10px",
                    fontSize: "12px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* DOWNLOAD LABEL MODAL — ALL 3 SOURCEWIZ PDF FORMATS */}
      {showLabelModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.5)",
            backdropFilter: "blur(4px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
          onClick={() => setShowLabelModal(false)}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "12px",
              maxWidth: "480px",
              width: "100%",
              padding: "26px 28px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
              border: "1px solid #e2e8f0",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: "18px", fontWeight: 700, color: "#111827", margin: "0 0 6px 0" }}>
              Download Product Label PDF
            </h3>
            <p style={{ fontSize: "13px", color: "#6b7280", margin: "0 0 18px 0" }}>
              Choose one of the 3 label formats for ID: <strong>{product.sku || product.id}</strong>
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
              {[
                {
                  id: "only_qr" as SourcewizLabelFormat,
                  title: "Only QR Code & ID",
                  desc: "Compact dotted QR grid with Product ID & scannable QR code",
                },
                {
                  id: "image_details_qr" as SourcewizLabelFormat,
                  title: "QR Code, ID, Image & Details",
                  desc: "Laxmi Ideal Interiors card with photo, QR code, ID & attributes",
                },
                {
                  id: "details_qr" as SourcewizLabelFormat,
                  title: "Details with QR Code & ID",
                  desc: "Laxmi Ideal Interiors card with QR code, ID & selected details",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={async () => {
                    let attrs =
                      opt.id === "details_qr"
                        ? DEFAULT_DETAILS_QR_LABEL_ATTRS
                        : opt.id === "image_details_qr"
                        ? DEFAULT_IMAGE_DETAILS_QR_LABEL_ATTRS
                        : [];
                    try {
                      const saved = localStorage.getItem("lii_sourcewiz_label_default_v1");
                      if (saved) {
                        const parsed = JSON.parse(saved);
                        if (opt.id === "details_qr" && Array.isArray(parsed.detailsQrAttrs) && parsed.detailsQrAttrs.length > 0) {
                          attrs = parsed.detailsQrAttrs;
                        }
                        if (opt.id === "image_details_qr" && Array.isArray(parsed.imageDetailsQrAttrs) && parsed.imageDetailsQrAttrs.length > 0) {
                          attrs = parsed.imageDetailsQrAttrs;
                        }
                      }
                    } catch {
                      // ignore
                    }
                    await generateAndDownloadSourcewizLabelsPdf([product], {
                      format: opt.id,
                      attributes: attrs,
                      companyName: "Laxmi Ideal Interiors",
                    });
                    setShowLabelModal(false);
                  }}
                  style={{
                    textAlign: "left",
                    padding: "13px 16px",
                    borderRadius: 8,
                    border: "1px solid #d1d5db",
                    background: "#ffffff",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 700, color: "#111827" }}>{opt.title}</div>
                    <div style={{ fontSize: 12.5, color: "#6b7280", marginTop: 3 }}>{opt.desc}</div>
                  </div>
                  <span
                    style={{
                      background: "#EFF8F6",
                      color: "#1E6F5F",
                      border: "1px solid #237868",
                      borderRadius: 6,
                      padding: "6px 12px",
                      fontSize: 12.5,
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    Download PDF
                  </span>
                </button>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setShowLabelModal(false)}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#475569",
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION DIALOG */}
      {showDeleteConfirm && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.5)",
            backdropFilter: "blur(4px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
          onClick={() => setShowDeleteConfirm(false)}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              maxWidth: "420px",
              width: "100%",
              padding: "24px 28px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
              border: "1px solid #e2e8f0",
              textAlign: "center",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: "#ffe4e6",
                color: "#e11d48",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 14px auto",
              }}
            >
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 6h18" />
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
              </svg>
            </div>

            <h3 style={{ fontSize: "17px", fontWeight: 700, color: "#111827", margin: "0 0 8px 0" }}>
              Delete Product {product.sku || product.id}?
            </h3>
            <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 20px 0" }}>
              This will remove this product from your catalogue permanently. This action cannot be undone.
            </p>

            <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                style={{
                  background: "#f1f5f9",
                  border: "none",
                  padding: "9px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#475569",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                style={{
                  background: "#e11d48",
                  border: "none",
                  padding: "9px 20px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#ffffff",
                  cursor: "pointer",
                }}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

