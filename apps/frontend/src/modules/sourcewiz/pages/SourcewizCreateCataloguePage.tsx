import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import {
  generateProductPptx,
  DECK_THEMES,
  ThemeId,
  CatalogProductItem,
  PresentationFieldsConfig,
  DEFAULT_PRESENTATION_FIELDS,
} from "../utils/pptxExport";
import { exportProductsToExcel } from "../utils/excelExport";
import { catalogueShareApi, SharedDeckData } from "../api/catalogueShareApi";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";

const FALLBACK_IMG = "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=800&q=80";

const DEFAULT_BUYERS = [
  { name: "ELIAS Global Sourcing", email: "elias@sourcing.com" },
  { name: "West Elm Global Sourcing", email: "sourcing@westelm.com" },
  { name: "Pottery Barn Sourcing", email: "buying@potterybarn.com" },
  { name: "Crate & Barrel", email: "vendors@crateandbarrel.com" },
  { name: "CB2 Modern Living", email: "procurement@cb2.com" },
  { name: "Target Global Sourcing", email: "furniture-sourcing@target.com" },
  { name: "Restoration Hardware (RH)", email: "merchandising@rh.com" },
  { name: "Wayfair Global Sourcing", email: "supplier-relations@wayfair.com" },
  { name: "Zara Home International", email: "commercial@zarahome.com" },
  { name: "Marks & Spencer Home", email: "home-sourcing@marksandspencer.com" },
];

function formatProductDate(dateStr?: string, defaultFallback = "Nov 13, 26"): string {
  if (!dateStr) return defaultFallback;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return defaultFallback;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const month = months[d.getMonth()];
    const day = String(d.getDate()).padStart(2, "0");
    const year = String(d.getFullYear()).slice(-2);
    return `${month} ${day}, ${year}`;
  } catch {
    return defaultFallback;
  }
}

/* ==========================================================================
   Lucide-grade vector SVG Icons
   ========================================================================== */
function IconSearch({ size = 15, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function IconChevronDown({ size = 13, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconArrowUpDown({ size = 13, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m7 15 5 5 5-5" />
      <path d="m7 9 5-5 5 5" />
    </svg>
  );
}

function IconSparkles({ size = 14, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
    </svg>
  );
}

function IconFilterBars({ size = 13, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="6" y1="12" x2="18" y2="12" />
      <line x1="8" y1="18" x2="16" y2="18" />
    </svg>
  );
}

function IconClose({ size = 14, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export default function SourcewizCreateCataloguePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);

  // Wizard: Step 1 = buyer details form, Step 2 = select products.
  // Opening a saved catalogue from history (?id=...) jumps straight to Step 2.
  const editingCatalogueId = searchParams.get("id") || "";
  const initialStep = editingCatalogueId || searchParams.get("step") === "2" ? 2 : 1;
  const [step, setStep] = useState<1 | 2>(initialStep);
  const [catalogueId, setCatalogueId] = useState<string>(editingCatalogueId);

  // Step 1 Form Fields
  const [buyerCompany, setBuyerCompany] = useState(searchParams.get("buyer") || "");
  const [buyerEmail, setBuyerEmail] = useState(searchParams.get("email") || "");
  const [catalogueName, setCatalogueName] = useState(searchParams.get("name") || "");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [buyerOptions, setBuyerOptions] = useState<{ name: string; email?: string }[]>(DEFAULT_BUYERS);
  const [isBuyerDropdownOpen, setIsBuyerDropdownOpen] = useState(false);
  const [formError, setFormError] = useState("");

  // Hover & Click Card Overlay State (Select Product / View details)
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  // Step 2 Products & Selection State
  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [subCategoryFilter, setSubCategoryFilter] = useState("All");
  const [collectionFilter, setCollectionFilter] = useState("All");
  const [materialFilter, setMaterialFilter] = useState("All");
  const [stockFilter, setStockFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState<"recent" | "oldest" | "id-asc" | "price-asc" | "price-desc">("recent");

  // Dropdowns
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [isSubCategoryDropdownOpen, setIsSubCategoryDropdownOpen] = useState(false);
  const [isCollectionDropdownOpen, setIsCollectionDropdownOpen] = useState(false);
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false);
  const [isSmartSearchOpen, setIsSmartSearchOpen] = useState(false);
  const [smartSearchQuery, setSmartSearchQuery] = useState("");
  const [isReviewDrawerOpen, setIsReviewDrawerOpen] = useState(false);

  // Presentation Settings & Export
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId>("obsidian");
  const [fieldsConfig, setFieldsConfig] = useState<PresentationFieldsConfig>(DEFAULT_PRESENTATION_FIELDS);
  const [isExportingPpt, setIsExportingPpt] = useState(false);
  const [exportProgressMsg, setExportProgressMsg] = useState("");
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [generatedDeck, setGeneratedDeck] = useState<SharedDeckData | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  // Load buyers from master data
  useEffect(() => {
    masterDataApi
      .getBuyers()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const combined = [
            ...data.map((b: any) => ({ name: b.name, email: b.email || "" })),
            ...DEFAULT_BUYERS.filter((db) => !data.some((b: any) => b.name?.toLowerCase() === db.name.toLowerCase())),
          ];
          setBuyerOptions(combined);
        }
      })
      .catch(() => {
        // Fallback to default buyers
      });
  }, []);

  // Re-open a saved catalogue from Catalogue History
  useEffect(() => {
    if (!editingCatalogueId) return;
    try {
      const list = JSON.parse(localStorage.getItem("lii_created_catalogues") || "[]");
      const rec = Array.isArray(list) ? list.find((r: any) => r.id === editingCatalogueId) : null;
      if (rec) {
        setBuyerCompany(rec.buyerCompany || "");
        setBuyerEmail(rec.buyerEmail || "");
        setCatalogueName(rec.catalogueName || "");
        setSelectedProductIds(Array.isArray(rec.productIds) ? rec.productIds : []);
      }
    } catch {
      // ignore corrupt history
    }
  }, [editingCatalogueId]);

  // Load products from MySQL database + synced local cache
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

  const allCategories = useMemo(() => {
    const set = new Set(["All", "Chairs", "Tables", "Storage", "Sofas", "Outdoor", "Decor"]);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const allSubCategories = useMemo(() => {
    const set = new Set(["All", "Lounge Chairs", "Dining Chairs", "Accent Chairs", "Sideboards", "Coffee Tables", "Dining Tables"]);
    products.forEach((p) => {
      if (p.subCategory) set.add(p.subCategory);
    });
    return Array.from(set);
  }, [products]);

  const allCollections = useMemo(() => {
    const set = new Set(["All", "Nordic Haven", "Heritage Oak", "Modern Minimal", "Artisan Atelier", "Coastal Retreat"]);
    products.forEach((p) => {
      if (p.collectionName) set.add(p.collectionName);
    });
    return Array.from(set);
  }, [products]);

  // Filtering
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== "All" && (p.category || "").toLowerCase() !== categoryFilter.toLowerCase()) {
        return false;
      }
      if (subCategoryFilter !== "All" && (p.subCategory || "").toLowerCase() !== subCategoryFilter.toLowerCase()) {
        return false;
      }
      if (collectionFilter !== "All" && (p.collectionName || "").toLowerCase() !== collectionFilter.toLowerCase()) {
        return false;
      }
      if (materialFilter !== "All" && !(p.material || "").toLowerCase().includes(materialFilter.toLowerCase())) {
        return false;
      }
      if (stockFilter !== "All" && (p.stockStatus || "").toLowerCase() !== stockFilter.toLowerCase()) {
        return false;
      }
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const matches =
          (p.name || "").toLowerCase().includes(q) ||
          (p.sku || "").toLowerCase().includes(q) ||
          (p.id || "").toLowerCase().includes(q) ||
          (p.material || "").toLowerCase().includes(q) ||
          (p.collectionName || "").toLowerCase().includes(q) ||
          (p.category || "").toLowerCase().includes(q) ||
          (p.subCategory || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [products, categoryFilter, subCategoryFilter, collectionFilter, materialFilter, stockFilter, searchQuery]);

  // Sorting
  const displayedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortOrder === "recent") {
      return list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } else if (sortOrder === "oldest") {
      return list.sort((a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime());
    } else if (sortOrder === "id-asc") {
      return list.sort((a, b) => String(a.sku || a.id).localeCompare(String(b.sku || b.id)));
    } else if (sortOrder === "price-asc") {
      return list.sort((a, b) => (Number(a.fobPriceUsd) || 0) - (Number(b.fobPriceUsd) || 0));
    } else if (sortOrder === "price-desc") {
      return list.sort((a, b) => (Number(b.fobPriceUsd) || 0) - (Number(a.fobPriceUsd) || 0));
    }
    return list;
  }, [filteredProducts, sortOrder]);

  const selectedProducts = products.filter((p) => selectedProductIds.includes(p.id));

  const handleSelectBuyer = (name: string, email?: string) => {
    setBuyerCompany(name);
    if (email && !buyerEmail) {
      setBuyerEmail(email);
    }
    setIsBuyerDropdownOpen(false);
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerCompany.trim()) {
      setFormError("Please select or enter the Buyer Company.");
      return;
    }
    if (!catalogueName.trim()) {
      setFormError("Please enter a name for the catalogue.");
      return;
    }
    setFormError("");
    saveCatalogueRecord("Draft", undefined, { silent: true, statusOverride: "Draft" });
    setStep(2);
  };

  const toggleProductSelect = (id: string) => {
    setSelectedProductIds((prev) => {
      const next = prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id];
      saveCatalogueRecord("Draft", undefined, {
        silent: true,
        statusOverride: "Draft",
        productIdsOverride: next,
      });
      return next;
    });
  };

  const handleSelectAll = () => {
    if (selectedProductIds.length === displayedProducts.length && displayedProducts.length > 0) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(displayedProducts.map((p) => p.id));
    }
  };

  // PowerPoint Deck Export
  const handleDownloadPptx = async () => {
    if (selectedProducts.length === 0) {
      alert("Please select at least 1 product to include in the presentation deck.");
      return;
    }
    setIsExportingPpt(true);
    try {
      const thObj = DECK_THEMES[selectedThemeId] || DECK_THEMES.obsidian;
      await generateProductPptx(selectedProducts, {
        themeId: selectedThemeId,
        customTheme: thObj,
        customerName: buyerCompany || "Global Sourcing Partner",
        deckTitle: catalogueName || "Curated Product Catalogue Deck",
        includePricing: fieldsConfig.includePricing,
        fields: fieldsConfig,
        onProgress: (_curr, _tot, msg) => setExportProgressMsg(msg),
      });
      saveCatalogueRecord("Exported PPTX");
    } catch (err: any) {
      console.error("PPT generation error:", err);
      alert("Failed to create PowerPoint presentation: " + (err?.message || "Unknown error"));
    } finally {
      setIsExportingPpt(false);
      setExportProgressMsg("");
    }
  };

  // Excel (.xlsx) Export
  const handleExportExcel = () => {
    if (selectedProducts.length === 0) {
      alert("Please select at least 1 product to export.");
      return;
    }
    exportProductsToExcel(selectedProducts, {
      deckTitle: catalogueName || "LII_Product_Catalogue",
      customerName: buyerCompany || "",
      includePricing: fieldsConfig.includePricing,
      fields: fieldsConfig,
    });
    saveCatalogueRecord("Exported Excel");
  };

  // Share Presentation Web Link
  const handleGenerateShareLink = async () => {
    if (selectedProducts.length === 0) {
      alert("Please select at least 1 product to generate a share link.");
      return;
    }
    setIsGeneratingLink(true);
    try {
      const result = await catalogueShareApi.createSharedDeck({
        title: catalogueName || "Curated Product Presentation Deck",
        customerName: buyerCompany || "",
        themeId: selectedThemeId,
        includePricing: fieldsConfig.includePricing,
        fieldsConfig,
        products: selectedProducts,
      });
      setGeneratedDeck(result);
      setCopySuccess(false);
      saveCatalogueRecord("Generated Web Link", result.token);
    } catch (err: any) {
      console.error("Failed to generate share link:", err);
      alert("Failed to create presentation link: " + (err?.response?.data?.error?.message || err?.message));
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const handleCopyLink = () => {
    if (!generatedDeck) return;
    const fullUrl = `${window.location.origin}/view-deck/${generatedDeck.token}`;
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    });
  };

  // Save (or update) the catalogue record in history
  const saveCatalogueRecord = (
    formatType: string,
    token?: string,
    opts?: { silent?: boolean; statusOverride?: "Active" | "Draft"; productIdsOverride?: string[] }
  ) => {
    try {
      const parsed = JSON.parse(localStorage.getItem("lii_created_catalogues") || "[]");
      const existing: any[] = Array.isArray(parsed) ? parsed : [];
      const id = catalogueId || "cat-" + Date.now();
      const prev = existing.find((r) => r.id === id);
      const now = new Date().toISOString();
      const idsToSave = opts?.productIdsOverride ?? selectedProductIds;
      const prodsToSave = products.filter((p) => idsToSave.includes(p.id));
      const nextStatus: "Active" | "Draft" =
        opts?.statusOverride ||
        (formatType === "Draft" ? "Draft" : "Active");

      const record = {
        ...(prev || {}),
        id,
        buyerCompany,
        buyerEmail,
        catalogueName,
        status: nextStatus,
        formatType,
        token: token || prev?.token || "",
        createdBy: prev?.createdBy || user?.fullName || "Admin",
        createdByEmail: prev?.createdByEmail || user?.email || "admin@liinexus.com",
        productCount: prodsToSave.length,
        productIds: idsToSave,
        productSummaries: prodsToSave.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          subCategory: p.subCategory,
          material: p.material,
          sizeCm: p.sizeCm || p.dimensions,
          woodFinish: p.woodFinish,
          cbm: p.cbm,
          fobPriceUsd: p.fobPriceUsd,
          image:
            typeof p.image === "string" && !p.image.startsWith("data:")
              ? p.image
              : p.images?.find((im) => typeof im === "string" && !im.startsWith("data:")) || "",
        })),
        themeId: selectedThemeId,
        createdAt: prev?.createdAt || now,
        updatedAt: now,
      };
      localStorage.setItem(
        "lii_created_catalogues",
        JSON.stringify([record, ...existing.filter((r) => r.id !== id)])
      );
      if (!catalogueId) setCatalogueId(id);
      if (!opts?.silent) {
        setSaveSuccessMsg(`Catalogue "${catalogueName}" saved successfully!`);
        setTimeout(() => setSaveSuccessMsg(""), 4000);
      }
      return id;
    } catch (e) {
      console.error("Failed to save catalogue record:", e);
      if (!opts?.silent) {
        alert("Could not save catalogue (browser storage full?). Try selecting fewer products.");
      }
      return catalogueId || "";
    }
  };

  const handleSaveAsDraft = () => {
    saveCatalogueRecord("Draft", undefined, { statusOverride: "Draft" });
    navigate("/admin/sourcewiz/catalogue-history?tab=drafts");
  };

  // Finalize catalogue (creates live share token if backend succeeds, marks ACTIVE, and opens All Catalogues)
  const handleAddToCatalogue = async () => {
    if (selectedProducts.length === 0) {
      alert("Please select at least 1 product to add to the catalogue.");
      return;
    }
    setIsGeneratingLink(true);
    let token = "";
    try {
      const result = await catalogueShareApi.createSharedDeck({
        title: catalogueName || "Catalogue",
        customerName: buyerCompany || "",
        themeId: selectedThemeId,
        includePricing: fieldsConfig.includePricing,
        fieldsConfig,
        products: selectedProducts,
      });
      token = result.token || "";
    } catch {
      // still save locally as Active even if share API fails
    } finally {
      setIsGeneratingLink(false);
    }
    const savedId = saveCatalogueRecord("Active", token || undefined, { statusOverride: "Active" });
    if (savedId) {
      navigate(`/admin/sourcewiz/edit-catalogue/${encodeURIComponent(savedId)}`);
    } else {
      navigate("/admin/sourcewiz/catalogue-history");
    }
  };

  return (
    <div
      style={{
        padding: "20px 36px 80px",
        maxWidth: 1440,
        margin: "0 auto",
        fontFamily: "var(--sw-font-sans, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
        color: "#111827",
      }}
    >
      {saveSuccessMsg && (
        <div
          style={{
            background: "#f0fdf4",
            border: "1.5px solid #86efac",
            color: "#15803d",
            padding: "12px 20px",
            borderRadius: "10px",
            fontSize: "14px",
            fontWeight: 600,
            marginBottom: "20px",
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span>✓</span>
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* ── STEP 1: CREATE A NEW CATALOGUE FORM ── */}
      {step === 1 ? (
        <div>
          {/* Breadcrumb */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "13px",
              color: "#6b7280",
              marginBottom: 20,
            }}
          >
            <Link
              to="/admin/sourcewiz"
              style={{
                color: "#6b7280",
                textDecoration: "none",
                transition: "color 0.15s ease",
              }}
            >
              Dashboard
            </Link>
            <span>/</span>
            <span style={{ fontWeight: 600, color: "#111827" }}>Create Catalogues</span>
          </div>

          <div style={{ maxWidth: 560, margin: "28px auto 0" }}>
            {/* Title & Subtitle */}
            <h1
              style={{
                fontSize: "30px",
                fontWeight: 700,
                color: "#111827",
                margin: "0 0 6px 0",
                letterSpacing: "-0.025em",
              }}
            >
              Create a new catalogue
            </h1>
            <p
              style={{
                fontSize: "14.5px",
                color: "#6b7280",
                margin: "0 0 36px 0",
              }}
            >
              Enter the following details
            </p>

            {formError && (
              <div
                style={{
                  background: "#fff1f2",
                  border: "1px solid #fecdd3",
                  color: "#e11d48",
                  padding: "10px 16px",
                  borderRadius: "8px",
                  fontSize: "13.5px",
                  marginBottom: "20px",
                }}
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleNextStep}>
              {/* Field 1: Buyer Company */}
              <div style={{ marginBottom: 24, position: "relative" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "#111827",
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: "#e11d48", fontWeight: 700 }}>*</span>
                  <span>Buyer Company</span>
                  <span
                    title="Select registered client company or enter full agency name"
                    style={{
                      color: "#9ca3af",
                      cursor: "pointer",
                      fontSize: "13px",
                      marginLeft: 2,
                    }}
                  >
                    ⓘ
                  </span>
                </label>

                <div style={{ position: "relative" }}>
                  <input
                    type="text"
                    placeholder="Full name of buying company/agency"
                    value={buyerCompany}
                    onChange={(e) => {
                      setBuyerCompany(e.target.value);
                      setIsBuyerDropdownOpen(true);
                    }}
                    onFocus={() => setIsBuyerDropdownOpen(true)}
                    style={{
                      width: "100%",
                      padding: "12px 40px 12px 16px",
                      borderRadius: "8px",
                      border: "1.5px solid #e5e7eb",
                      fontSize: "14px",
                      outline: "none",
                      background: "#ffffff",
                      color: "#111827",
                      boxSizing: "border-box",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setIsBuyerDropdownOpen(!isBuyerDropdownOpen)}
                    style={{
                      position: "absolute",
                      right: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      borderLeft: "1px solid #d1d5db",
                      cursor: "pointer",
                      color: "#9ca3af",
                      display: "flex",
                      alignItems: "center",
                      padding: "2px 2px 2px 10px",
                    }}
                  >
                    <IconChevronDown size={15} color="#9ca3af" />
                  </button>
                </div>

                {isBuyerDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      left: 0,
                      right: 0,
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                      maxHeight: "220px",
                      overflowY: "auto",
                      zIndex: 50,
                    }}
                  >
                    {buyerOptions
                      .filter((b) =>
                        !buyerCompany ||
                        b.name.toLowerCase().includes(buyerCompany.toLowerCase())
                      )
                      .map((b) => (
                        <div
                          key={b.name}
                          onClick={() => handleSelectBuyer(b.name, b.email)}
                          style={{
                            padding: "10px 16px",
                            fontSize: "13.5px",
                            cursor: "pointer",
                            borderBottom: "1px solid #f8fafc",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            color: "#1e293b",
                          }}
                          onMouseEnter={(e) =>
                            ((e.currentTarget as HTMLElement).style.background = "#f0fdfa")
                          }
                          onMouseLeave={(e) =>
                            ((e.currentTarget as HTMLElement).style.background = "#ffffff")
                          }
                        >
                          <span style={{ fontWeight: 500 }}>{b.name}</span>
                          {b.email && (
                            <span style={{ fontSize: "12px", color: "#94a3b8" }}>{b.email}</span>
                          )}
                        </div>
                      ))}
                    <div
                      onClick={() => setIsBuyerDropdownOpen(false)}
                      style={{
                        padding: "8px 16px",
                        fontSize: "12px",
                        color: "#0f766e",
                        fontWeight: 600,
                        cursor: "pointer",
                        textAlign: "center",
                        background: "#f8fafc",
                      }}
                    >
                      Close Dropdown
                    </div>
                  </div>
                )}
              </div>

              {/* Field 2: Buyer Email ID */}
              <div style={{ marginBottom: 24 }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "#111827",
                    marginBottom: 8,
                  }}
                >
                  Buyer Email ID (optional)
                </label>
                <input
                  type="email"
                  placeholder="Enter buyer email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    border: "1.5px solid #e5e7eb",
                    fontSize: "14px",
                    outline: "none",
                    background: "#ffffff",
                    color: "#111827",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Field 3: Name of the catalogue */}
              <div style={{ marginBottom: 36 }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "#111827",
                    marginBottom: 8,
                  }}
                >
                  <span style={{ color: "#e11d48", fontWeight: 700 }}>*</span>
                  <span>Name of the catalogue</span>
                </label>
                <input
                  type="text"
                  placeholder="Catalogue name"
                  value={catalogueName}
                  onChange={(e) => setCatalogueName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: "8px",
                    border: "1.5px solid #e5e7eb",
                    fontSize: "14px",
                    outline: "none",
                    background: "#ffffff",
                    color: "#111827",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Action Button: Next */}
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="submit"
                  style={{
                    background: "#1B836B",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "10px 44px",
                    fontSize: "15px",
                    fontWeight: 600,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  Next
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        /* ── STEP 2: SELECT PRODUCTS (MATCHING EXACT SOURCEWIZ SCREENSHOT) ── */
        <div>
          {/* Breadcrumb: Dashboard / Create Catalogues / Select Products */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: "13px",
              color: "#6b7280",
              marginBottom: 18,
            }}
          >
            <Link
              to="/admin/sourcewiz"
              style={{
                color: "#6b7280",
                textDecoration: "none",
                transition: "color 0.15s ease",
              }}
            >
              Dashboard
            </Link>
            <span>/</span>
            <button
              type="button"
              onClick={() => setStep(1)}
              style={{
                background: "none",
                border: "none",
                color: "#6b7280",
                cursor: "pointer",
                padding: 0,
                fontSize: "13px",
              }}
            >
              Create Catalogues
            </button>
            <span>/</span>
            <span style={{ fontWeight: 600, color: "#111827" }}>Select Products</span>
          </div>

          {/* Big Title: Catalogue Name (e.g. test for test) */}
          <div style={{ margin: "0 0 24px 0" }}>
            {isEditingTitle ? (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <input
                  type="text"
                  value={catalogueName}
                  onChange={(e) => setCatalogueName(e.target.value)}
                  onBlur={() => setIsEditingTitle(false)}
                  onKeyDown={(e) => e.key === "Enter" && setIsEditingTitle(false)}
                  autoFocus
                  style={{
                    fontSize: "26px",
                    fontWeight: 700,
                    color: "#111827",
                    letterSpacing: "-0.02em",
                    padding: "4px 12px",
                    borderRadius: "8px",
                    border: "2px solid #0d7a5f",
                    outline: "none",
                    background: "#ffffff",
                  }}
                />
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(false)}
                  style={{
                    background: "#0d7a5f",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "7px 16px",
                    fontSize: "13px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Save
                </button>
              </div>
            ) : (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <h1
                  style={{
                    fontSize: "23px",
                    fontWeight: 600,
                    color: "#1A1A1A",
                    margin: 0,
                    letterSpacing: "-0.015em",
                    cursor: "pointer",
                  }}
                  onClick={() => setIsEditingTitle(true)}
                  title="Click to edit catalogue name"
                >
                  {catalogueName || "Catalogue"}
                  {buyerCompany ? ` for ${buyerCompany}` : ""}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#9ca3af",
                    cursor: "pointer",
                    padding: "4px",
                    display: "inline-flex",
                    alignItems: "center",
                    borderRadius: "4px",
                  }}
                  title="Rename Catalogue"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Control Row 1: Search here, Smart Search, Select all checkbox */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 14,
              marginBottom: 16,
            }}
          >
            {/* Left: Search capsule & Smart Search */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                <input
                  type="text"
                  placeholder="Search here"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: 270,
                    padding: "9px 36px 9px 18px",
                    borderRadius: "9999px",
                    border: "1.5px solid #e5e7eb",
                    fontSize: "13.5px",
                    outline: "none",
                    background: "#ffffff",
                    color: "#111827",
                  }}
                />
                <span style={{ position: "absolute", right: 13, color: "#9ca3af", pointerEvents: "none", display: "flex" }}>
                  <IconSearch size={16} />
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsSmartSearchOpen(true)}
                style={{
                  background: "linear-gradient(135deg, #dbe4ff 0%, #ede9fe 100%)",
                  border: "1px solid #c7d2fe",
                  color: "#4338ca",
                  fontSize: "13px",
                  fontWeight: 600,
                  padding: "8px 20px",
                  borderRadius: "9999px",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow: "0 1px 2px rgba(99, 102, 241, 0.08)",
                }}
              >
                <IconSparkles size={14} color="#4338ca" />
                <span>Smart Search</span>
              </button>
            </div>

            {/* Right: Select all checkbox */}
            <div>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  userSelect: "none",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "#111827",
                }}
              >
                <input
                  type="checkbox"
                  checked={
                    selectedProductIds.length === displayedProducts.length &&
                    displayedProducts.length > 0
                  }
                  onChange={handleSelectAll}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 4,
                    cursor: "pointer",
                    accentColor: "#115e59",
                  }}
                />
                <span>Select all</span>
              </label>
            </div>
          </div>

          {/* Control Row 2: Category, Sub Category, Collection, More Filters, Recent first */}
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
            {/* Filter Dropdown Pills */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {/* Category Dropdown Pill */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsCategoryDropdownOpen(!isCategoryDropdownOpen);
                    setIsSubCategoryDropdownOpen(false);
                    setIsCollectionDropdownOpen(false);
                    setIsSortDropdownOpen(false);
                  }}
                  style={{
                    background: categoryFilter !== "All" ? "#f0fdfa" : "#ffffff",
                    border: categoryFilter !== "All" ? "1.5px solid #0f766e" : "1px solid #e5e7eb",
                    borderRadius: "9999px",
                    padding: "7px 16px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: categoryFilter !== "All" ? "#0f766e" : "#374151",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{categoryFilter === "All" ? "Category" : categoryFilter}</span>
                  <IconChevronDown size={13} color={categoryFilter !== "All" ? "#0f766e" : "#6b7280"} />
                </button>

                {isCategoryDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      zIndex: 40,
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "10px",
                      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                      minWidth: "160px",
                      padding: "6px 0",
                    }}
                  >
                    {allCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat);
                          setIsCategoryDropdownOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 16px",
                          textAlign: "left",
                          background: categoryFilter === cat ? "#f0fdfa" : "none",
                          border: "none",
                          fontSize: "13px",
                          color: categoryFilter === cat ? "#0f766e" : "#374151",
                          fontWeight: categoryFilter === cat ? 600 : 400,
                          cursor: "pointer",
                        }}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Sub Category Dropdown Pill */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsSubCategoryDropdownOpen(!isSubCategoryDropdownOpen);
                    setIsCategoryDropdownOpen(false);
                    setIsCollectionDropdownOpen(false);
                    setIsSortDropdownOpen(false);
                  }}
                  style={{
                    background: subCategoryFilter !== "All" ? "#f0fdfa" : "#ffffff",
                    border: subCategoryFilter !== "All" ? "1.5px solid #0f766e" : "1px solid #e5e7eb",
                    borderRadius: "9999px",
                    padding: "7px 16px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: subCategoryFilter !== "All" ? "#0f766e" : "#374151",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{subCategoryFilter === "All" ? "Sub Category" : subCategoryFilter}</span>
                  <IconChevronDown size={13} color={subCategoryFilter !== "All" ? "#0f766e" : "#6b7280"} />
                </button>

                {isSubCategoryDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      zIndex: 40,
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "10px",
                      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                      minWidth: "170px",
                      padding: "6px 0",
                    }}
                  >
                    {allSubCategories.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setSubCategoryFilter(sub);
                          setIsSubCategoryDropdownOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 16px",
                          textAlign: "left",
                          background: subCategoryFilter === sub ? "#f0fdfa" : "none",
                          border: "none",
                          fontSize: "13px",
                          color: subCategoryFilter === sub ? "#0f766e" : "#374151",
                          fontWeight: subCategoryFilter === sub ? 600 : 400,
                          cursor: "pointer",
                        }}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Collection Name Dropdown Pill */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsCollectionDropdownOpen(!isCollectionDropdownOpen);
                    setIsCategoryDropdownOpen(false);
                    setIsSubCategoryDropdownOpen(false);
                    setIsSortDropdownOpen(false);
                  }}
                  style={{
                    background: collectionFilter !== "All" ? "#f0fdfa" : "#ffffff",
                    border: collectionFilter !== "All" ? "1.5px solid #0f766e" : "1px solid #e5e7eb",
                    borderRadius: "9999px",
                    padding: "7px 16px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: collectionFilter !== "All" ? "#0f766e" : "#374151",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span>{collectionFilter === "All" ? "Collection N..." : collectionFilter}</span>
                  <IconChevronDown size={13} color={collectionFilter !== "All" ? "#0f766e" : "#6b7280"} />
                </button>

                {isCollectionDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      left: 0,
                      zIndex: 40,
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "10px",
                      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                      minWidth: "170px",
                      padding: "6px 0",
                    }}
                  >
                    {allCollections.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          setCollectionFilter(col);
                          setIsCollectionDropdownOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 16px",
                          textAlign: "left",
                          background: collectionFilter === col ? "#f0fdfa" : "none",
                          border: "none",
                          fontSize: "13px",
                          color: collectionFilter === col ? "#0f766e" : "#374151",
                          fontWeight: collectionFilter === col ? 600 : 400,
                          cursor: "pointer",
                        }}
                      >
                        {col}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: More Filters & Recent first */}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                onClick={() => setIsMoreFiltersOpen(!isMoreFiltersOpen)}
                style={{
                  background: isMoreFiltersOpen || materialFilter !== "All" || stockFilter !== "All" ? "#f0fdfa" : "#ffffff",
                  border: isMoreFiltersOpen || materialFilter !== "All" || stockFilter !== "All" ? "1.5px solid #0f766e" : "1px solid #e5e7eb",
                  borderRadius: "9999px",
                  padding: "7px 16px",
                  fontSize: "13px",
                  fontWeight: 500,
                  color: isMoreFiltersOpen || materialFilter !== "All" || stockFilter !== "All" ? "#0f766e" : "#374151",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <IconFilterBars size={13} color="#374151" />
                <span>More Filters</span>
              </button>

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsSortDropdownOpen(!isSortDropdownOpen);
                    setIsCategoryDropdownOpen(false);
                    setIsSubCategoryDropdownOpen(false);
                    setIsCollectionDropdownOpen(false);
                  }}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "9999px",
                    padding: "7px 16px",
                    fontSize: "13px",
                    fontWeight: 500,
                    color: "#374151",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <IconArrowUpDown size={13} color="#374151" />
                  <span>
                    {sortOrder === "recent"
                      ? "Recent first"
                      : sortOrder === "oldest"
                      ? "Oldest first"
                      : sortOrder === "price-asc"
                      ? "Price: Low to High"
                      : sortOrder === "price-desc"
                      ? "Price: High to Low"
                      : "ID / SKU (A-Z)"}
                  </span>
                </button>

                {isSortDropdownOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 6px)",
                      right: 0,
                      zIndex: 40,
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: "10px",
                      boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)",
                      minWidth: "170px",
                      padding: "6px 0",
                    }}
                  >
                    {[
                      { id: "recent", label: "Recent first" },
                      { id: "oldest", label: "Oldest first" },
                      { id: "id-asc", label: "ID / SKU (A-Z)" },
                      { id: "price-asc", label: "Price: Low to High" },
                      { id: "price-desc", label: "Price: High to Low" },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSortOrder(item.id as any);
                          setIsSortDropdownOpen(false);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 16px",
                          textAlign: "left",
                          background: sortOrder === item.id ? "#f0fdfa" : "none",
                          border: "none",
                          fontSize: "13px",
                          color: sortOrder === item.id ? "#0f766e" : "#374151",
                          fontWeight: sortOrder === item.id ? 600 : 400,
                          cursor: "pointer",
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* More Filters Popover Drawer */}
          {isMoreFiltersOpen && (
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                padding: "16px 20px",
                marginBottom: "20px",
                display: "flex",
                flexWrap: "wrap",
                gap: "24px",
                alignItems: "center",
              }}
            >
              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "6px" }}>
                  Material
                </label>
                <select
                  value={materialFilter}
                  onChange={(e) => setMaterialFilter(e.target.value)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    fontSize: "13px",
                    color: "#334155",
                  }}
                >
                  <option value="All">All Materials</option>
                  <option value="Wood">Solid Wood / Acacia / Ash</option>
                  <option value="Leather">Top Grain Leather</option>
                  <option value="Boucle">Textured Boucle</option>
                  <option value="Fabric">Woven Fabric / Velvet</option>
                  <option value="Metal">Steel / Brass / Metal</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#64748b", marginBottom: "6px" }}>
                  Stock Status
                </label>
                <select
                  value={stockFilter}
                  onChange={(e) => setStockFilter(e.target.value)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    fontSize: "13px",
                    color: "#334155",
                  }}
                >
                  <option value="All">All Availability</option>
                  <option value="In Stock">In Stock Only</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Made to Order">Made to Order</option>
                </select>
              </div>

              {(materialFilter !== "All" || stockFilter !== "All" || categoryFilter !== "All" || subCategoryFilter !== "All" || collectionFilter !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setMaterialFilter("All");
                    setStockFilter("All");
                    setCategoryFilter("All");
                    setSubCategoryFilter("All");
                    setCollectionFilter("All");
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#e11d48",
                    fontSize: "12.5px",
                    fontWeight: 600,
                    cursor: "pointer",
                    textDecoration: "underline",
                    alignSelf: "flex-end",
                    marginBottom: "6px",
                  }}
                >
                  Reset All Filters
                </button>
              )}
            </div>
          )}

          {/* Sourcewiz Blue Selection Bar (Exact match to step 113) */}
          {selectedProductIds.length > 0 && (
            <div
              style={{
                background: "#BDD3F7",
                borderRadius: 6,
                padding: "10px 18px",
                marginTop: 18,
                display: "flex",
                alignItems: "center",
                gap: 32,
                fontSize: 13.5,
                color: "#1F2937",
              }}
            >
              <span style={{ fontWeight: 500 }}>
                {selectedProductIds.length} {selectedProductIds.length === 1 ? "product" : "products"} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedProductIds([]);
                  saveCatalogueRecord("Draft", undefined, {
                    silent: true,
                    statusOverride: "Draft",
                    productIdsOverride: [],
                  });
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  background: "none",
                  border: "none",
                  color: "#1F2937",
                  fontSize: 13.5,
                  fontWeight: 500,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: "50%",
                    background: "#111827",
                    color: "#ffffff",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11,
                    lineHeight: 1,
                  }}
                >
                  ×
                </span>
                <span>Clear selection</span>
              </button>
            </div>
          )}

          {/* Showing Counter: Showing 1-99 of 2151 Products */}
          <div style={{ fontSize: "13px", color: "#6b7280", fontWeight: 400, margin: "16px 0 14px 0" }}>
            Showing 1-{displayedProducts.length} of {products.length} Products
          </div>

          {/* ── 4-COLUMN PRODUCT CARDS GRID (EXACT SOURCEWIZ SCREENSHOT LAYOUT) ── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: 20,
            }}
          >
            {displayedProducts.map((product) => {
              const isSelected = selectedProductIds.includes(product.id);
              const imgUrl = product.images?.[0] || product.image || FALLBACK_IMG;
              const isOverlayVisible = hoveredCardId === product.id || activeCardId === product.id;

              return (
                <div
                  key={product.id}
                  onMouseEnter={() => setHoveredCardId(product.id)}
                  onMouseLeave={() => setHoveredCardId(null)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #e5e7eb",
                    borderRadius: "10px",
                    padding: "16px",
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    boxShadow: isOverlayVisible
                      ? "0 6px 18px rgba(0,0,0,0.06)"
                      : "none",
                    transition: "all 0.18s ease",
                  }}
                >
                  {/* Top-Left Soft Mint Square Checkmark Badge when Selected (exact match to step 113) */}
                  {isSelected && (
                    <div
                      style={{
                        position: "absolute",
                        top: 14,
                        left: 14,
                        zIndex: 4,
                        background: "#BDD3CC",
                        color: "#ffffff",
                        width: 22,
                        height: 22,
                        borderRadius: 4,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      title="Product Selected"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                  )}

                  {/* Centered Image Box with Click/Hover Action Overlay */}
                  <div
                    onClick={() => {
                      setActiveCardId((prev) => (prev === product.id ? null : product.id));
                    }}
                    style={{
                      height: 220,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 8,
                      position: "relative",
                      overflow: "hidden",
                      borderRadius: 8,
                      background: "#ffffff",
                      cursor: "pointer",
                    }}
                  >
                    <img
                      src={imgUrl}
                      alt={product.name || `Product ${product.sku || product.id}`}
                      style={{
                        maxHeight: "100%",
                        maxWidth: "100%",
                        objectFit: "contain",
                        opacity: isSelected && isOverlayVisible ? 0.35 : isSelected ? 0.55 : 1,
                        transition: "opacity 0.2s ease",
                      }}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = FALLBACK_IMG;
                      }}
                    />

                    {/* Action Overlay: Select/Deselect product & View details (matching step 96 & step 113) */}
                    {isOverlayVisible && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: "absolute",
                          inset: 0,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 10,
                          background: "rgba(255, 255, 255, 0.52)",
                          padding: "0 18px",
                          zIndex: 10,
                        }}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleProductSelect(product.id);
                          }}
                          style={{
                            width: "100%",
                            maxWidth: "215px",
                            padding: "9px 14px",
                            background: isSelected ? "#ffffff" : "#1B836B",
                            color: isSelected ? "#EF4444" : "#ffffff",
                            border: isSelected ? "1px solid #F87171" : "none",
                            borderRadius: "4px",
                            fontSize: "13.5px",
                            fontWeight: 500,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <span>{isSelected ? "Deselect product" : "Select product"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/admin/sourcewiz/products/${product.sku || product.id}`);
                          }}
                          style={{
                            width: "100%",
                            maxWidth: "215px",
                            padding: "9px 14px",
                            background: "#ffffff",
                            color: "#1F2937",
                            border: "1px solid #D1D5DB",
                            borderRadius: "4px",
                            fontSize: "13.5px",
                            fontWeight: 500,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <span>View details</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Bottom Metadata Info */}
                  <div style={{ marginTop: 14, paddingTop: 10 }}>
                    <div
                      style={{
                        fontSize: "15px",
                        fontWeight: 600,
                        color: isSelected ? "#9CA3AF" : "#111827",
                        letterSpacing: "-0.01em",
                      }}
                    >
                      ID : {product.sku || product.id}
                    </div>
                    <div
                      style={{
                        fontSize: "12.5px",
                        color: isSelected ? "#D1D5DB" : "#6b7280",
                        marginTop: 4,
                      }}
                    >
                      Added on {formatProductDate(product.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── BOTTOM-RIGHT FLOATING DARK CATALOGUE TRAY (EXACT MATCH TO STEP 113) ── */}
          {selectedProductIds.length > 0 && (
            <div
              style={{
                position: "fixed",
                bottom: 20,
                right: 24,
                zIndex: 60,
                background: "#262626",
                borderRadius: 8,
                padding: "14px 16px",
                width: 300,
                boxShadow: "0 12px 32px rgba(0, 0, 0, 0.32)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <span
                  style={{
                    color: "#ffffff",
                    fontSize: 16,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: 190,
                  }}
                >
                  {catalogueName || "Catalogue"}
                </span>
                <button
                  type="button"
                  onClick={() => setIsReviewDrawerOpen(true)}
                  style={{
                    background: "#1B836B",
                    color: "#ffffff",
                    border: "none",
                    borderRadius: 4,
                    padding: "5px 14px",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  View
                </button>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, overflowX: "auto" }}>
                {selectedProducts.slice(0, 4).map((sp) => (
                  <div
                    key={sp.id}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 6,
                      background: "#ffffff",
                      flexShrink: 0,
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 2,
                    }}
                  >
                    <img
                      src={sp.images?.[0] || sp.image || FALLBACK_IMG}
                      alt=""
                      style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                    />
                  </div>
                ))}
                {selectedProducts.length > 4 && (
                  <div
                    onClick={() => setIsReviewDrawerOpen(true)}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 6,
                      background: "rgba(255,255,255,0.14)",
                      color: "#ffffff",
                      fontSize: 12,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    +{selectedProducts.length - 4}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── RIGHT SLIDE-OVER REVIEW & GENERATE CATALOGUE DRAWER (OPENS ON CLICKING "View") ── */}
          {isReviewDrawerOpen && (
            <div
              onClick={() => setIsReviewDrawerOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0, 0, 0, 0.45)",
                zIndex: 120,
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  width: 440,
                  maxWidth: "94vw",
                  height: "100vh",
                  background: "#ffffff",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: "-10px 0 30px rgba(0,0,0,0.18)",
                }}
              >
                <div
                  style={{
                    padding: "18px 22px",
                    borderBottom: "1px solid #EFEFEF",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: "#111111" }}>
                      {catalogueName || "Catalogue"}
                    </div>
                    <div style={{ fontSize: 13, color: "#6B7280", marginTop: 2 }}>
                      {selectedProducts.length} {selectedProducts.length === 1 ? "product" : "products"} for {buyerCompany}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsReviewDrawerOpen(false)}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: 22,
                      color: "#6B7280",
                      cursor: "pointer",
                    }}
                  >
                    ×
                  </button>
                </div>

                <div style={{ flex: 1, overflowY: "auto", padding: "14px 22px" }}>
                  {selectedProducts.map((sp) => (
                    <div
                      key={sp.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 0",
                        borderBottom: "1px solid #F3F4F6",
                      }}
                    >
                      <div
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: 6,
                          border: "1px solid #E5E7EB",
                          background: "#ffffff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 3,
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={sp.images?.[0] || sp.image || FALLBACK_IMG}
                          alt=""
                          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                        />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                          ID : {sp.sku || sp.id}
                        </div>
                        <div style={{ fontSize: 12.5, color: "#6B7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {sp.name}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleProductSelect(sp.id)}
                        style={{
                          background: "none",
                          border: "1px solid #FCA5A5",
                          color: "#EF4444",
                          borderRadius: 4,
                          padding: "4px 10px",
                          fontSize: 12,
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    padding: "16px 22px",
                    borderTop: "1px solid #EFEFEF",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <button
                    type="button"
                    disabled={isGeneratingLink || selectedProducts.length === 0}
                    onClick={handleAddToCatalogue}
                    style={{
                      width: "100%",
                      height: 42,
                      background: "#1B836B",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: 6,
                      fontSize: 14.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {isGeneratingLink ? "Generating Catalogue..." : "Generate Catalogue"}
                  </button>

                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      style={{
                        flex: 1,
                        height: 38,
                        background: "#ffffff",
                        color: "#1F2937",
                        border: "1px solid #D1D5DB",
                        borderRadius: 6,
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: "pointer",
                      }}
                    >
                      Download Excel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveAsDraft}
                      style={{
                        flex: 1,
                        height: 38,
                        background: "#ffffff",
                        color: "#1F2937",
                        border: "1px solid #D1D5DB",
                        borderRadius: 6,
                        fontSize: 13,
                        fontWeight: 500,
                        cursor: "pointer",
                      }}
                    >
                      Save as Draft
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AI SMART SEARCH POPUP MODAL */}
          {isSmartSearchOpen && (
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
                padding: 20,
              }}
              onClick={() => setIsSmartSearchOpen(false)}
            >
              <div
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  maxWidth: "560px",
                  width: "100%",
                  padding: "24px 28px",
                  boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
                  border: "1px solid #e2e8f0",
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      style={{
                        background: "linear-gradient(135deg, #c7d2fe 0%, #e0e7ff 100%)",
                        color: "#4338ca",
                        padding: "4px 10px",
                        borderRadius: "9999px",
                        fontSize: "11px",
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                      }}
                    >
                      AI SEARCH
                    </span>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "#111827", margin: 0 }}>
                      Smart Search Catalogue
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSmartSearchOpen(false)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af" }}
                  >
                    <IconClose size={18} />
                  </button>
                </div>

                <p style={{ fontSize: "13px", color: "#64748b", margin: "0 0 16px 0" }}>
                  Describe what you are looking for in natural language to quickly filter matching products.
                </p>

                <div style={{ position: "relative", marginBottom: 16 }}>
                  <input
                    type="text"
                    placeholder="e.g. Tan leather armchair with metal sled legs..."
                    value={smartSearchQuery}
                    onChange={(e) => setSmartSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setSearchQuery(smartSearchQuery);
                        setIsSmartSearchOpen(false);
                      }
                    }}
                    style={{
                      width: "100%",
                      padding: "12px 16px",
                      borderRadius: "10px",
                      border: "1.5px solid #c7d2fe",
                      fontSize: "14px",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                    autoFocus
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setIsSmartSearchOpen(false)}
                    style={{
                      background: "#f1f5f9",
                      border: "none",
                      color: "#64748b",
                      padding: "8px 16px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery(smartSearchQuery);
                      setIsSmartSearchOpen(false);
                    }}
                    style={{
                      background: "#0f766e",
                      border: "none",
                      color: "#ffffff",
                      padding: "8px 20px",
                      borderRadius: "8px",
                      fontSize: "13px",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Search
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
