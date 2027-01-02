import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import { catalogueShareApi } from "../api/catalogueShareApi";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  persistCatalogueProductsEverywhere,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import {
  CatalogProductItem,
  DECK_THEMES,
  generateProductPptx,
} from "../utils/pptxExport";
import {
  applyCatalogueProductAttrEdit,
  CATALOGUE_TABLE_19_ATTRIBUTES,
  DEFAULT_CATALOGUE_TABLE_ATTRIBUTES,
  exportCatalogueWithSelectedAttributesToExcel,
  getCatalogueProductAttrValue,
  mapSelectedAttributesToPptFields,
} from "../utils/excelExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import type { CatalogueRecord } from "./SourcewizCatalogueHistoryPage";

const CATALOGUES_STORAGE_KEY = "lii_created_catalogues";
const DEFAULT_TABLE_ATTRS_STORAGE_KEY = "lii_catalogue_default_table_attrs_v1";
const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=400&q=80";

const FALLBACK_BUYERS = [
  { name: "BARAK 7", email: "" },
  { name: "ELIAS Global Sourcing", email: "elias@sourcing.com" },
  { name: "West Elm Global Sourcing", email: "sourcing@westelm.com" },
  { name: "Pottery Barn Sourcing", email: "buying@potterybarn.com" },
  { name: "Crate & Barrel", email: "vendors@crateandbarrel.com" },
  { name: "CB2 Modern Living", email: "procurement@cb2.com" },
  { name: "Restoration Hardware (RH)", email: "merchandising@rh.com" },
  { name: "Wayfair Global Sourcing", email: "supplier-relations@wayfair.com" },
  { name: "Zara Home International", email: "commercial@zarahome.com" },
];

function loadSavedDefaultAttributes(): string[] {
  try {
    const raw = localStorage.getItem(DEFAULT_TABLE_ATTRS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_CATALOGUE_TABLE_ATTRIBUTES];
}

function loadCatalogueRecords(): CatalogueRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CATALOGUES_STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCatalogueRecords(next: CatalogueRecord[]): void {
  try {
    localStorage.setItem(CATALOGUES_STORAGE_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("Could not save catalogue records to localStorage:", err);
  }
}

function getPrimaryImage(p: CatalogProductItem): string {
  if (typeof p.image === "string" && p.image.trim()) return p.image;
  if (Array.isArray(p.images) && p.images.length > 0) {
    const first = p.images[0];
    if (typeof first === "string" && first.trim()) return first;
    if (first?.previewUrl) return first.previewUrl;
    if (first?.url) return first.url;
  }
  return FALLBACK_IMG;
}

/* ── Crisp Vector Icons ── */
function IconCloudSaved() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
      <path d="m9.5 13.5 1.8 1.8 3.4-3.6" />
    </svg>
  );
}

function IconTrash({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function IconFilterFunnel() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#6B7280" strokeWidth="2.2" strokeLinecap="round">
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="7" y1="12" x2="17" y2="12" />
      <line x1="10" y1="18" x2="14" y2="18" />
    </svg>
  );
}

function IconDragBars() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2.2" strokeLinecap="round">
      <line x1="5" y1="9" x2="19" y2="9" />
      <line x1="5" y1="15" x2="19" y2="15" />
    </svg>
  );
}

export default function SourcewizEditCataloguePage() {
  const { id: routeCatalogueId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();

  const initialView = searchParams.get("view") === "generated" ? "generated" : "editor";
  const [view, setView] = useState<"editor" | "generated">(initialView);

  // All master products in Product Catalogue 2.0
  const [allCatalogProducts, setAllCatalogProducts] = useState<CatalogProductItem[]>(() =>
    readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS)
  );

  // Current Catalogue state
  const [catalogueId, setCatalogueId] = useState<string>(routeCatalogueId || `cat-${Date.now()}`);
  const [catalogueName, setCatalogueName] = useState<string>("New Product Catalogue");
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [buyerCompany, setBuyerCompany] = useState<string>("");
  const [buyerEmail, setBuyerEmail] = useState<string>("");
  const [themeId, setThemeId] = useState<string>("custom");
  const [shareToken, setShareToken] = useState<string>("");
  const [approvalStatus, setApprovalStatus] = useState<string>("");
  const [linkDeactivated, setLinkDeactivated] = useState<boolean>(false);
  const [linkExpiryDate, setLinkExpiryDate] = useState<string>("");
  const [linkPasscode, setLinkPasscode] = useState<string>("");

  // Ordered products inside this catalogue
  const [catalogueProducts, setCatalogueProducts] = useState<CatalogProductItem[]>([]);
  const [selectedAttributes, setSelectedAttributes] = useState<string[]>(() =>
    loadSavedDefaultAttributes()
  );

  // Table selection, hover, drag & per-column filter states
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  // Popovers & Modals
  const [showContinueMenu, setShowContinueMenu] = useState<boolean>(false);
  const continueWrapRef = useRef<HTMLDivElement | null>(null);

  const [showCustomizeModal, setShowCustomizeModal] = useState<boolean>(false);
  const [draftAttributes, setDraftAttributes] = useState<string[]>([]);
  const [saveAttrsAsDefault, setSaveAttrsAsDefault] = useState<boolean>(false);

  const [showAddProductsModal, setShowAddProductsModal] = useState<boolean>(false);
  const [addSearch, setAddSearch] = useState<string>("");
  const [addCategoryFilter, setAddCategoryFilter] = useState<string>("All");
  const [pendingAddIds, setPendingAddIds] = useState<string[]>([]);

  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [confirmBuyerCompany, setConfirmBuyerCompany] = useState<string>("");
  const [confirmBuyerEmail, setConfirmBuyerEmail] = useState<string>("");
  const [confirmCatalogueName, setConfirmCatalogueName] = useState<string>("");
  const [confirmErrors, setConfirmErrors] = useState<{ buyer?: string; name?: string }>({});
  const [showBuyerDropdown, setShowBuyerDropdown] = useState<boolean>(false);
  const [buyerOptions, setBuyerOptions] = useState<Array<{ name: string; email: string }>>(
    FALLBACK_BUYERS
  );
  const buyerDropdownRef = useRef<HTMLDivElement | null>(null);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSendingApproval, setIsSendingApproval] = useState<boolean>(false);
  const [isDownloadingPpt, setIsDownloadingPpt] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Generated Page Modals: Update Link Settings & Update PPT Template
  const [showLinkSettingsModal, setShowLinkSettingsModal] = useState<boolean>(false);
  const [draftExpiryDate, setDraftExpiryDate] = useState<string>("");
  const [draftPasscode, setDraftPasscode] = useState<string>("");
  const [draftDeactivated, setDraftDeactivated] = useState<boolean>(false);

  const [showTemplateModal, setShowTemplateModal] = useState<boolean>(false);
  const [draftThemeId, setDraftThemeId] = useState<string>("studio");

  // Toast feedback
  const [toastMsg, setToastMsg] = useState<string>("");
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3200);
  };

  // Load master buyers from Manage Buyers
  useEffect(() => {
    let active = true;
    masterDataApi
      .getBuyers()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        if (list.length > 0) {
          const mapped = list
            .map((b: any) => ({
              name: String(b.alias_name || b.buyer_name || b.company_name || b.name || "").trim(),
              email: String(b.email || b.contact_email || "").trim(),
            }))
            .filter((b: { name: string }) => Boolean(b.name));

          const seen = new Set<string>();
          const merged: Array<{ name: string; email: string }> = [];
          for (const item of [...mapped, ...FALLBACK_BUYERS]) {
            const key = item.name.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(item);
            }
          }
          setBuyerOptions(merged);
        }
      })
      .catch(() => {
        // fallback buyers remain available
      });
    return () => {
      active = false;
    };
  }, []);

  // Load master products from MySQL + local cache
  useEffect(() => {
    let mounted = true;
    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((items) => {
      if (mounted) setAllCatalogProducts(items);
    });
    const handleSync = () => {
      setAllCatalogProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
    };
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, handleSync);
    return () => {
      mounted = false;
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, handleSync);
    };
  }, []);

  // Hydrate the specific catalogue record
  useEffect(() => {
    if (!routeCatalogueId) return;
    setCatalogueId(routeCatalogueId);
    const records = loadCatalogueRecords();
    const rec = records.find((r) => r.id === routeCatalogueId);
    const masterList = readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS);
    const byId = new Map<string, CatalogProductItem>();
    for (const p of masterList) {
      byId.set(String(p.id), p);
      if (p.sku) byId.set(String(p.sku), p);
    }

    if (rec) {
      setCatalogueName(rec.catalogueName || "Untitled Catalogue");
      setBuyerCompany(rec.buyerCompany || "");
      setBuyerEmail(rec.buyerEmail || "");
      setThemeId(rec.themeId || "custom");
      setShareToken(rec.token || "");
      setApprovalStatus((rec as any).approvalStatus || "");
      setLinkDeactivated(Boolean(rec.linkDeactivated));
      setLinkExpiryDate(rec.linkExpiryDate || "");
      setLinkPasscode(rec.linkPasscode || "");

      if (Array.isArray((rec as any).selectedAttributes) && (rec as any).selectedAttributes.length > 0) {
        setSelectedAttributes((rec as any).selectedAttributes);
      }

      const resolved: CatalogProductItem[] = [];
      const seenIds = new Set<string>();

      if (Array.isArray(rec.productIds) && rec.productIds.length > 0) {
        for (const pid of rec.productIds) {
          const found = byId.get(String(pid));
          if (found && !seenIds.has(found.id)) {
            seenIds.add(found.id);
            resolved.push(found);
          }
        }
      }

      if (Array.isArray(rec.productSummaries)) {
        for (const sum of rec.productSummaries) {
          const found = byId.get(String(sum.id)) || (sum.sku ? byId.get(String(sum.sku)) : undefined);
          if (found) {
            if (!seenIds.has(found.id)) {
              seenIds.add(found.id);
              resolved.push(found);
            }
          } else if (sum.id && !seenIds.has(sum.id)) {
            seenIds.add(sum.id);
            resolved.push({
              id: sum.id,
              sku: sum.sku || sum.id,
              name: sum.name || sum.sku || "Product",
              category: sum.category || "Furniture",
              subCategory: sum.subCategory || "",
              material: sum.material || "",
              sizeCm: sum.sizeCm || "",
              woodFinish: sum.woodFinish || "",
              cbm: Number(sum.cbm) || 0,
              fobPriceUsd: Number(sum.fobPriceUsd) || 0,
              moq: 1,
              image: sum.image || FALLBACK_IMG,
            });
          }
        }
      }

      setCatalogueProducts(resolved);
    }
  }, [routeCatalogueId]);

  // Keep catalogueProducts refreshed if master DB finishes loading fuller product records
  useEffect(() => {
    if (allCatalogProducts.length === 0) return;
    setCatalogueProducts((prev) => {
      if (prev.length === 0) return prev;
      const byId = new Map<string, CatalogProductItem>();
      for (const p of allCatalogProducts) {
        byId.set(String(p.id), p);
        if (p.sku) byId.set(String(p.sku), p);
      }
      return prev.map((item) => {
        const fresh = byId.get(String(item.id)) || (item.sku ? byId.get(String(item.sku)) : undefined);
        return fresh ? { ...fresh, ...item, fullDetails: { ...(fresh.fullDetails || {}), ...(item.fullDetails || {}) } } : item;
      });
    });
  }, [allCatalogProducts]);

  // Outside click handlers for Continue menu & Buyer dropdown
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (continueWrapRef.current && !continueWrapRef.current.contains(e.target as Node)) {
        setShowContinueMenu(false);
      }
      if (buyerDropdownRef.current && !buyerDropdownRef.current.contains(e.target as Node)) {
        setShowBuyerDropdown(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  // Persist helper to `lii_created_catalogues`
  const persistCurrentCatalogue = (overrides?: Partial<CatalogueRecord> & {
    selectedAttributes?: string[];
    approvalStatus?: string;
    productsOverride?: CatalogProductItem[];
  }) => {
    const existing = loadCatalogueRecords();
    const prev = existing.find((r) => r.id === catalogueId);
    const now = new Date().toISOString();
    const prods = overrides?.productsOverride ?? catalogueProducts;
    const attrs = overrides?.selectedAttributes ?? selectedAttributes;

    const updatedRec: CatalogueRecord & {
      selectedAttributes?: string[];
      approvalStatus?: string;
    } = {
      ...(prev || {
        id: catalogueId,
        createdAt: now,
      }),
      id: catalogueId,
      catalogueName: (overrides?.catalogueName ?? catalogueName).trim() || "Untitled Catalogue",
      buyerCompany: overrides?.buyerCompany ?? buyerCompany,
      buyerEmail: overrides?.buyerEmail ?? buyerEmail,
      status: overrides?.status ?? prev?.status ?? "Draft",
      formatType: overrides?.formatType ?? prev?.formatType ?? "Draft",
      token: overrides?.token !== undefined ? overrides.token : shareToken,
      themeId: overrides?.themeId ?? (themeId === "custom" ? "studio" : themeId),
      createdBy: prev?.createdBy || user?.fullName || "System Admin",
      createdByEmail: prev?.createdByEmail || user?.email || "admin@liinexus.com",
      productCount: prods.length,
      productIds: prods.map((p) => p.id),
      productSummaries: prods.map((p) => ({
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
            : Array.isArray(p.images)
            ? p.images.find((im) => typeof im === "string" && !im.startsWith("data:")) || ""
            : "",
      })),
      selectedAttributes: attrs,
      approvalStatus: overrides?.approvalStatus ?? approvalStatus,
      linkDeactivated:
        overrides?.linkDeactivated !== undefined ? overrides.linkDeactivated : linkDeactivated,
      linkExpiryDate:
        overrides?.linkExpiryDate !== undefined ? overrides.linkExpiryDate : linkExpiryDate,
      linkPasscode:
        overrides?.linkPasscode !== undefined ? overrides.linkPasscode : linkPasscode,
      updatedAt: now,
    };

    const nextList = prev
      ? existing.map((r) => (r.id === catalogueId ? updatedRec : r))
      : [updatedRec, ...existing];

    saveCatalogueRecords(nextList);
    return updatedRec;
  };

  // Filtered rows in table based on per-column filter inputs
  const filteredProducts = useMemo(() => {
    const activeEntries = Object.entries(columnFilters).filter(([, val]) => val.trim() !== "");
    if (activeEntries.length === 0) return catalogueProducts;

    return catalogueProducts.filter((prod) =>
      activeEntries.every(([col, query]) => {
        const val = getCatalogueProductAttrValue(prod, col).toLowerCase();
        return val.includes(query.trim().toLowerCase());
      })
    );
  }, [catalogueProducts, columnFilters]);

  // Master checkbox state
  const allFilteredSelected =
    filteredProducts.length > 0 && filteredProducts.every((p) => checkedIds.includes(p.id));
  const someSelected = checkedIds.length > 0 && !allFilteredSelected;

  const handleToggleMasterSelect = () => {
    if (checkedIds.length > 0) {
      // Matches Sourcewiz [-] indeterminate square behavior: clicking clears selection, or selects all when none selected
      setCheckedIds([]);
    } else {
      setCheckedIds(filteredProducts.map((p) => p.id));
    }
  };

  const handleToggleRow = (id: string) => {
    setFocusedRowId(id);
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Delete single product from catalogue
  const handleDeleteSingleRow = (id: string) => {
    const nextProds = catalogueProducts.filter((p) => p.id !== id);
    setCatalogueProducts(nextProds);
    setCheckedIds((prev) => prev.filter((x) => x !== id));
    persistCurrentCatalogue({ productsOverride: nextProds });
    showToast("Product removed from catalogue");
  };

  // Bulk delete selected products from catalogue
  const handleBulkDeleteSelected = () => {
    if (checkedIds.length === 0) {
      showToast("Select at least one row to delete");
      return;
    }
    const removeSet = new Set(checkedIds);
    const nextProds = catalogueProducts.filter((p) => !removeSet.has(p.id));
    const count = checkedIds.length;
    setCatalogueProducts(nextProds);
    setCheckedIds([]);
    persistCurrentCatalogue({ productsOverride: nextProds });
    showToast(`Removed ${count} product${count > 1 ? "s" : ""} from catalogue`);
  };

  // Drag & drop reorder rows
  const handleDropRow = (targetIdx: number) => {
    if (draggedIdx === null || draggedIdx === targetIdx) {
      setDraggedIdx(null);
      return;
    }
    const copy = [...catalogueProducts];
    const [moved] = copy.splice(draggedIdx, 1);
    copy.splice(targetIdx, 0, moved);
    setCatalogueProducts(copy);
    setDraggedIdx(null);
    persistCurrentCatalogue({ productsOverride: copy });
  };

  // Inline cell edit (updates catalogue table immediately & syncs product details to MySQL + cache on blur)
  const handleCellChange = (productId: string, attr: string, nextVal: string) => {
    setCatalogueProducts((prev) =>
      prev.map((item) =>
        item.id === productId ? applyCatalogueProductAttrEdit(item, attr, nextVal) : item
      )
    );
  };

  const handleCellBlur = (productId: string) => {
    const editedProd = catalogueProducts.find((p) => p.id === productId);
    persistCurrentCatalogue({ productsOverride: catalogueProducts });
    if (editedProd) {
      const mergedAll = allCatalogProducts.some((p) => p.id === editedProd.id)
        ? allCatalogProducts.map((p) => (p.id === editedProd.id ? editedProd : p))
        : [editedProd, ...allCatalogProducts];
      setAllCatalogProducts(mergedAll);
      persistCatalogueProductsEverywhere(mergedAll, [editedProd]).catch(() => {});
    }
  };

  // Open Customize Details modal
  const handleOpenCustomizeModal = () => {
    setDraftAttributes([...selectedAttributes]);
    setSaveAttrsAsDefault(false);
    setShowCustomizeModal(true);
  };

  const handleToggleDraftAttribute = (attr: string) => {
    setDraftAttributes((prev) => {
      if (prev.includes(attr)) {
        return prev.filter((a) => a !== attr);
      }
      // Keep canonical 19-attribute ordering
      const nextSet = new Set([...prev, attr]);
      return CATALOGUE_TABLE_19_ATTRIBUTES.filter((a) => nextSet.has(a));
    });
  };

  const all19Checked =
    CATALOGUE_TABLE_19_ATTRIBUTES.every((a) => draftAttributes.includes(a));

  const handleToggleAll19 = () => {
    if (all19Checked) {
      setDraftAttributes([]);
    } else {
      setDraftAttributes([...CATALOGUE_TABLE_19_ATTRIBUTES]);
    }
  };

  const handleApplyCustomizeDetails = () => {
    setSelectedAttributes(draftAttributes);
    if (saveAttrsAsDefault) {
      try {
        localStorage.setItem(DEFAULT_TABLE_ATTRS_STORAGE_KEY, JSON.stringify(draftAttributes));
      } catch {
        // ignore
      }
    }
    persistCurrentCatalogue({ selectedAttributes: draftAttributes });
    setShowCustomizeModal(false);
    showToast("Table columns updated");
  };

  // Add Products Modal
  const existingIdsSet = useMemo(
    () => new Set(catalogueProducts.map((p) => p.id)),
    [catalogueProducts]
  );

  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    for (const p of allCatalogProducts) {
      if (p.category) cats.add(p.category);
    }
    return ["All", ...Array.from(cats)];
  }, [allCatalogProducts]);

  const availableProductsToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return allCatalogProducts.filter((p) => {
      if (existingIdsSet.has(p.id)) return false;
      if (addCategoryFilter !== "All" && p.category !== addCategoryFilter) return false;
      if (!q) return true;
      return (
        (p.sku || "").toLowerCase().includes(q) ||
        (p.name || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q) ||
        (p.subCategory || "").toLowerCase().includes(q) ||
        (p.collectionName || "").toLowerCase().includes(q) ||
        (p.material || "").toLowerCase().includes(q)
      );
    });
  }, [allCatalogProducts, existingIdsSet, addCategoryFilter, addSearch]);

  const handleOpenAddProducts = () => {
    setAddSearch("");
    setAddCategoryFilter("All");
    setPendingAddIds([]);
    setShowAddProductsModal(true);
  };

  const handleConfirmAddProducts = () => {
    if (pendingAddIds.length === 0) {
      setShowAddProductsModal(false);
      return;
    }
    const addSet = new Set(pendingAddIds);
    const toAppend = allCatalogProducts.filter((p) => addSet.has(p.id) && !existingIdsSet.has(p.id));
    const nextProds = [...catalogueProducts, ...toAppend];
    setCatalogueProducts(nextProds);
    persistCurrentCatalogue({ productsOverride: nextProds });
    setShowAddProductsModal(false);
    showToast(`Added ${toAppend.length} product${toAppend.length > 1 ? "s" : ""} to catalogue`);
  };

  // Continue -> Send for Approval
  const handleSendForApproval = async () => {
    setShowContinueMenu(false);
    if (catalogueProducts.length === 0) {
      alert("Please add at least 1 product to send this catalogue for approval.");
      return;
    }
    setIsSendingApproval(true);
    try {
      await catalogueShareApi.requestCatalogueApproval({
        catalogueId,
        catalogueName,
        buyerCompany,
        productCount: catalogueProducts.length,
      });
    } catch {
      // Non-blocking fallback if offline
    } finally {
      setIsSendingApproval(false);
    }
    setApprovalStatus("Pending Approval");
    persistCurrentCatalogue({ approvalStatus: "Pending Approval" });
    showToast("Catalogue sent to Admin for approval!");
  };

  // Continue -> Open Confirm all details modal
  const handleOpenConfirmGenerateModal = () => {
    setShowContinueMenu(false);
    if (catalogueProducts.length === 0) {
      alert("Please add at least 1 product before generating the catalogue.");
      return;
    }
    setConfirmBuyerCompany(buyerCompany || "");
    setConfirmBuyerEmail(buyerEmail || "");
    setConfirmCatalogueName(catalogueName || "");
    setConfirmErrors({});
    setShowConfirmModal(true);
  };

  // Filtered buyer suggestions in Confirm all details modal
  const filteredBuyerOptions = useMemo(() => {
    const q = confirmBuyerCompany.trim().toLowerCase();
    if (!q) return buyerOptions;
    const matches = buyerOptions.filter((b) => b.name.toLowerCase().includes(q));
    return matches.length > 0 ? matches : buyerOptions;
  }, [buyerOptions, confirmBuyerCompany]);

  // Preview button inside Confirm all details modal
  const handlePreviewCatalogue = () => {
    const trimmedName = confirmCatalogueName.trim() || catalogueName;
    const trimmedBuyer = confirmBuyerCompany.trim() || buyerCompany;
    persistCurrentCatalogue({
      catalogueName: trimmedName,
      buyerCompany: trimmedBuyer,
      buyerEmail: confirmBuyerEmail.trim(),
    });
    window.open(
      `/catalogue-preview/${encodeURIComponent(catalogueId)}?type=PREVIEW`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  // Generate Catalogue action inside Confirm all details modal
  const handleConfirmAndGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { buyer?: string; name?: string } = {};
    if (!confirmBuyerCompany.trim()) {
      errs.buyer = "Buyer Company is required";
    }
    if (!confirmCatalogueName.trim()) {
      errs.name = "Catalogue name is required";
    }
    if (Object.keys(errs).length > 0) {
      setConfirmErrors(errs);
      return;
    }

    const finalBuyer = confirmBuyerCompany.trim();
    const finalEmail = confirmBuyerEmail.trim(); // Strictly optional!
    const finalName = confirmCatalogueName.trim();

    setIsGenerating(true);
    let nextToken = shareToken;
    const mappedFields = mapSelectedAttributesToPptFields(selectedAttributes);
    const effectiveTheme = themeId === "custom" ? "studio" : themeId;

    try {
      const res = await catalogueShareApi.createSharedDeck({
        title: finalName,
        customerName: finalBuyer,
        themeId: effectiveTheme,
        includePricing: mappedFields.includePricing,
        fieldsConfig: {
          ...mappedFields,
          selectedAttributes,
        } as any,
        products: catalogueProducts,
      });
      if (res?.token) {
        nextToken = res.token;
      }
    } catch {
      // Fallback to local preview URL if backend share endpoint fails
    } finally {
      setIsGenerating(false);
    }

    setBuyerCompany(finalBuyer);
    setBuyerEmail(finalEmail);
    setCatalogueName(finalName);
    setShareToken(nextToken);

    persistCurrentCatalogue({
      catalogueName: finalName,
      buyerCompany: finalBuyer,
      buyerEmail: finalEmail,
      status: "Active",
      formatType: "Active",
      token: nextToken,
      selectedAttributes,
    });

    setShowConfirmModal(false);
    setView("generated");
  };

  // Generated Share URL
  const generatedShareUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
    if (shareToken) {
      return `${origin}/view-deck/${shareToken}`;
    }
    return `${origin}/catalogue-preview/${encodeURIComponent(catalogueId)}`;
  }, [shareToken, catalogueId]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(generatedShareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
      showToast("Catalogue link copied to clipboard!");
    } catch {
      showToast("Could not copy automatically — please copy the link manually.");
    }
  };

  // Download PPT from Generated screen
  const handleDownloadGeneratedPpt = async () => {
    if (catalogueProducts.length === 0) return;
    setIsDownloadingPpt(true);
    try {
      const fields = mapSelectedAttributesToPptFields(selectedAttributes);
      const effectiveTheme = themeId === "custom" ? "studio" : themeId;
      await generateProductPptx(catalogueProducts, {
        themeId: effectiveTheme,
        customerName: buyerCompany || "Valued Partner",
        deckTitle: catalogueName || "Product Catalogue",
        includePricing: fields.includePricing,
        fields,
        selectedAttributes,
      });
      showToast("Presentation (.pptx) downloaded!");
    } catch (err: any) {
      alert("Failed to generate presentation: " + (err?.message || "Unknown error"));
    } finally {
      setIsDownloadingPpt(false);
    }
  };

  // Download Excel with ONLY selected attributes from Generated screen
  const handleDownloadGeneratedExcel = () => {
    if (catalogueProducts.length === 0) return;
    exportCatalogueWithSelectedAttributesToExcel(catalogueProducts, selectedAttributes, {
      deckTitle: catalogueName || "Product_Catalogue",
      customerName: buyerCompany || "",
    });
    showToast("Excel sheet downloaded with selected attributes!");
  };

  // Save Link Settings
  const handleSaveLinkSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkExpiryDate(draftExpiryDate);
    setLinkPasscode(draftPasscode);
    setLinkDeactivated(draftDeactivated);
    persistCurrentCatalogue({
      linkExpiryDate: draftExpiryDate || undefined,
      linkPasscode: draftPasscode || undefined,
      linkDeactivated: draftDeactivated,
    });
    setShowLinkSettingsModal(false);
    showToast("Link settings updated!");
  };

  // Save PPT Template choice
  const handleSaveTemplateChoice = (e: React.FormEvent) => {
    e.preventDefault();
    setThemeId(draftThemeId);
    persistCurrentCatalogue({ themeId: draftThemeId === "custom" ? "studio" : draftThemeId });
    setShowTemplateModal(false);
    showToast("Presentation template updated!");
  };

  const displayTemplateLabel =
    themeId === "custom"
      ? "Custom Template"
      : DECK_THEMES[themeId]?.name || "Custom Template";

  // Fixed + Dynamic table columns
  const dynamicColumns = useMemo(() => selectedAttributes, [selectedAttributes]);

  return (
    <div
      className="sw-edit-catalogue-root"
      data-no-enhance="true"
      style={{
        minHeight: "calc(100vh - 64px)",
        background: "#FFFFFF",
        padding: view === "generated" ? "24px 36px 64px" : "24px 28px 40px",
        fontFamily:
          "var(--sw-font-sans, 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",
        color: "#111827",
      }}
    >
      <style>{`
        .sw-edit-catalogue-root table.sw-exact-table {
          width: max-content !important;
          min-width: 100% !important;
          border-collapse: collapse !important;
          border: none !important;
          box-shadow: none !important;
        }
        .sw-edit-catalogue-root table.sw-exact-table th,
        .sw-edit-catalogue-root table.sw-exact-table td {
          border-left: none !important;
          border-right: none !important;
          border-top: none !important;
        }
        .sw-edit-catalogue-root .sw-cell-input {
          width: 100%;
          border: 1px solid transparent;
          background: transparent;
          text-align: center;
          font-size: 13.5px;
          color: #1F2937;
          padding: 6px 8px;
          border-radius: 4px;
          outline: none;
          transition: border-color 0.15s, background 0.15s;
        }
        .sw-edit-catalogue-root .sw-cell-input:hover {
          border-color: #D1D5DB;
          background: rgba(255,255,255,0.75);
        }
        .sw-edit-catalogue-root .sw-cell-input:focus {
          border-color: #1E7A68;
          background: #FFFFFF;
          box-shadow: 0 0 0 2px rgba(30, 122, 104, 0.12);
        }
      `}</style>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 26,
            right: 28,
            zIndex: 9999,
            background: "#182220",
            color: "#FFFFFF",
            padding: "12px 20px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 10,
            boxShadow: "0 10px 25px rgba(0,0,0,0.18)",
          }}
        >
          <span style={{ color: "#84CC16", fontWeight: 800 }}>✓</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* =====================================================================
          VIEW 1: CATALOGUE TABLE EDITOR (SCREENSHOTS 1, 2, 3, 4)
         ===================================================================== */}
      {view === "editor" ? (
        <div>
          {/* Top Header Row */}
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 16,
              marginBottom: 20,
              flexWrap: "wrap",
            }}
          >
            {/* Left: Catalogue Title + Cloud Saved Icon + Product Count */}
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => navigate("/admin/sourcewiz/catalogue-history")}
                  title="Back to All Catalogues"
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    border: "1px solid #E5E7EB",
                    background: "#F9FAFB",
                    color: "#374151",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    marginRight: 2,
                  }}
                >
                  ‹
                </button>

                {isEditingTitle ? (
                  <input
                    type="text"
                    autoFocus
                    value={catalogueName}
                    onChange={(e) => setCatalogueName(e.target.value)}
                    onBlur={() => {
                      setIsEditingTitle(false);
                      persistCurrentCatalogue({ catalogueName });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setIsEditingTitle(false);
                        persistCurrentCatalogue({ catalogueName });
                      }
                    }}
                    style={{
                      fontSize: 22,
                      fontWeight: 700,
                      color: "#111827",
                      border: "1.5px solid #1E7A68",
                      borderRadius: 6,
                      padding: "3px 10px",
                      outline: "none",
                    }}
                  />
                ) : (
                  <h1
                    onClick={() => setIsEditingTitle(true)}
                    title="Click to rename catalogue"
                    style={{
                      margin: 0,
                      fontSize: 22,
                      fontWeight: 700,
                      color: "#111827",
                      cursor: "pointer",
                      letterSpacing: "-0.01em",
                    }}
                  >
                    {catalogueName}
                  </h1>
                )}

                <span title="All changes saved" style={{ display: "inline-flex", alignItems: "center" }}>
                  <IconCloudSaved />
                </span>

                {approvalStatus === "Pending Approval" && (
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: "#FEF3C7",
                      color: "#92400E",
                      border: "1px solid #FDE68A",
                      padding: "2px 9px",
                      borderRadius: 999,
                    }}
                  >
                    Pending Admin Approval
                  </span>
                )}
              </div>

              <div
                style={{
                  fontSize: 13.5,
                  color: "#6B7280",
                  marginTop: 4,
                  paddingLeft: 40,
                }}
              >
                {catalogueProducts.length}{" "}
                {catalogueProducts.length === 1 ? "Product" : "Products"}
              </div>
            </div>

            {/* Right Buttons: Add products | Customize table | Continue */}
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="button"
                onClick={handleOpenAddProducts}
                style={{
                  background: "#FFFFFF",
                  color: "#1F2937",
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "9px 18px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Add products
              </button>

              <button
                type="button"
                onClick={handleOpenCustomizeModal}
                style={{
                  background: "#EDF7F4",
                  color: "#176B5B",
                  border: "1px solid #1E7A68",
                  borderRadius: 6,
                  padding: "9px 18px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Customize table
              </button>

              {/* Continue Button + Floating Dropdown Popover */}
              <div ref={continueWrapRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  disabled={isSendingApproval}
                  onClick={() => setShowContinueMenu((prev) => !prev)}
                  style={{
                    background: "#182220",
                    color: "#FFFFFF",
                    border: "1px solid #182220",
                    borderRadius: 6,
                    padding: "9px 22px",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {isSendingApproval ? "Sending..." : "Continue"}
                </button>

                {showContinueMenu && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 10px)",
                      right: 0,
                      width: 392,
                      background: "#FFFFFF",
                      borderRadius: 8,
                      border: "1px solid #E5E7EB",
                      boxShadow: "0 14px 36px rgba(15, 23, 42, 0.14)",
                      zIndex: 120,
                      overflow: "hidden",
                    }}
                  >
                    {/* Option 1: Send for Approval */}
                    <button
                      type="button"
                      onClick={handleSendForApproval}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 16,
                        padding: "20px 22px",
                        background: "#FFFFFF",
                        border: "none",
                        borderBottom: "1px solid #F1F3F2",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#F9FAFB")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
                    >
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                          Send for Approval
                        </div>
                        <div style={{ fontSize: 13.5, color: "#8C8C8C", fontWeight: 400 }}>
                          Get this catalogue approved by admin
                        </div>
                      </div>
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 8,
                          background: "#ECF6C8",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="#7CB518">
                          <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                        </svg>
                      </div>
                    </button>

                    {/* Option 2: Generate Catalogue */}
                    <button
                      type="button"
                      onClick={handleOpenConfirmGenerateModal}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 16,
                        padding: "20px 22px",
                        background: "#FFFFFF",
                        border: "none",
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = "#F9FAFB")}
                      onMouseLeave={(e) => (e.currentTarget.style.background = "#FFFFFF")}
                    >
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 4 }}>
                          Generate Catalogue
                        </div>
                        <div style={{ fontSize: 13.5, color: "#8C8C8C", fontWeight: 400 }}>
                          Create catalogue for a buyer
                        </div>
                      </div>
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 8,
                          background: "#D9E6FC",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
                          <path d="m14.5 3.5 6 6-8.5 8.5H6v-6l8.5-8.5Z" />
                        </svg>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Spreadsheet Table Container */}
          <div
            style={{
              border: "1px solid #E5E7EB",
              borderRadius: 4,
              background: "#FFFFFF",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                overflowX: "auto",
                minHeight: 420,
              }}
            >
              <table className="sw-exact-table" data-no-enhance="true">
                <thead>
                  {/* Row 1: Alternating Mint / Grey Column Headers */}
                  <tr>
                    {/* Col 1: Master Checkbox + Bulk Delete Trash */}
                    <th
                      style={{
                        background: "#E4F1EC",
                        padding: "16px 18px",
                        width: 130,
                        minWidth: 130,
                        textAlign: "left",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                        <button
                          type="button"
                          onClick={handleToggleMasterSelect}
                          title={
                            checkedIds.length > 0
                              ? "Clear selected rows"
                              : "Select all rows"
                          }
                          style={{
                            width: 19,
                            height: 19,
                            borderRadius: 3,
                            border:
                              allFilteredSelected || someSelected
                                ? "1.5px solid #262B2A"
                                : "1.5px solid #4B5563",
                            background:
                              allFilteredSelected || someSelected ? "#262B2A" : "#FFFFFF",
                            color: "#FFFFFF",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            padding: 0,
                          }}
                        >
                          {allFilteredSelected ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          ) : someSelected ? (
                            <span style={{ width: 9, height: 2, background: "#FFFFFF", display: "block" }} />
                          ) : null}
                        </button>

                        <button
                          type="button"
                          onClick={handleBulkDeleteSelected}
                          title={
                            checkedIds.length > 0
                              ? `Delete ${checkedIds.length} selected product(s) from catalogue`
                              : "Select rows to delete"
                          }
                          style={{
                            border: "none",
                            background: "transparent",
                            padding: 2,
                            cursor: checkedIds.length > 0 ? "pointer" : "default",
                            color: checkedIds.length > 0 ? "#DC2626" : "#78807E",
                            display: "inline-flex",
                            alignItems: "center",
                          }}
                        >
                          <IconTrash size={16} color={checkedIds.length > 0 ? "#DC2626" : "#78807E"} />
                        </button>
                      </div>
                    </th>

                    {/* Col 2: Image */}
                    <th
                      style={{
                        background: "#F1F3F2",
                        padding: "16px 16px",
                        width: 145,
                        minWidth: 145,
                        textAlign: "center",
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#111827",
                      }}
                    >
                      Image
                    </th>

                    {/* Col 3: Category */}
                    <th
                      style={{
                        background: "#E4F1EC",
                        padding: "16px 18px",
                        minWidth: 175,
                        textAlign: "center",
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#111827",
                      }}
                    >
                      Category
                    </th>

                    {/* Col 4: Sub Category */}
                    <th
                      style={{
                        background: "#F1F3F2",
                        padding: "16px 18px",
                        minWidth: 180,
                        textAlign: "center",
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#111827",
                      }}
                    >
                      Sub Category
                    </th>

                    {/* Dynamic Customized Attribute Columns */}
                    {dynamicColumns.map((attr, idx) => (
                      <th
                        key={attr}
                        style={{
                          background: idx % 2 === 0 ? "#E4F1EC" : "#F1F3F2",
                          padding: "16px 18px",
                          minWidth: 180,
                          textAlign: "center",
                          fontSize: 13,
                          fontWeight: 700,
                          color: "#111827",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {attr}
                      </th>
                    ))}
                  </tr>

                  {/* Row 2: Per-Column Filter Inputs */}
                  <tr style={{ background: "#FFFFFF", borderBottom: "1px solid #E5E7EB" }}>
                    <th style={{ background: "#FFFFFF", padding: "8px 14px" }} />
                    <th style={{ background: "#FFFFFF", padding: "8px 14px" }} />
                    {["Category", "Sub Category", ...dynamicColumns].map((col) => (
                      <th
                        key={`filter-${col}`}
                        style={{
                          background: "#FFFFFF",
                          padding: "10px 18px",
                          fontWeight: 400,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <input
                            type="text"
                            value={columnFilters[col] || ""}
                            onChange={(e) =>
                              setColumnFilters((prev) => ({
                                ...prev,
                                [col]: e.target.value,
                              }))
                            }
                            aria-label={`Filter ${col}`}
                            style={{
                              flex: 1,
                              minWidth: 80,
                              border: "none",
                              borderBottom: "1px solid #D1D5DB",
                              background: "transparent",
                              fontSize: 12.5,
                              color: "#374151",
                              padding: "3px 4px",
                              outline: "none",
                            }}
                          />
                          <IconFilterFunnel />
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4 + dynamicColumns.length}
                        style={{
                          padding: "56px 24px",
                          textAlign: "center",
                          color: "#6B7280",
                        }}
                      >
                        <div style={{ fontSize: 15, fontWeight: 600, color: "#111827", marginBottom: 6 }}>
                          {catalogueProducts.length === 0
                            ? "No products in this catalogue yet"
                            : "No products match your column filters"}
                        </div>
                        <div style={{ fontSize: 13.5, marginBottom: 16 }}>
                          {catalogueProducts.length === 0
                            ? "Click 'Add products' to select items from Laxmi Gallery."
                            : "Clear the filter text above to view all products."}
                        </div>
                        {catalogueProducts.length === 0 && (
                          <button
                            type="button"
                            onClick={handleOpenAddProducts}
                            style={{
                              background: "#1E7A68",
                              color: "#FFFFFF",
                              border: "none",
                              borderRadius: 6,
                              padding: "9px 18px",
                              fontSize: 13.5,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            + Add products
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((prod, idx) => {
                      const isChecked = checkedIds.includes(prod.id);
                      const isHovered = hoveredRowId === prod.id;
                      const isFocused = focusedRowId === prod.id;
                      const rowBg = isChecked ? "#EAECEB" : "#FFFFFF";

                      return (
                        <tr
                          key={prod.id}
                          draggable
                          onDragStart={() => setDraggedIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropRow(idx)}
                          onMouseEnter={() => setHoveredRowId(prod.id)}
                          onMouseLeave={() =>
                            setHoveredRowId((prev) => (prev === prod.id ? null : prev))
                          }
                          style={{
                            background: rowBg,
                            borderBottom: "1px solid #ECEEED",
                            transition: "background 0.12s",
                          }}
                        >
                          {/* Col 1: Drag Handle + Checkbox + Row Number / Hover Delete Trash */}
                          <td
                            style={{
                              padding: "8px 16px",
                              background: rowBg,
                              outline: isFocused ? "1px solid #4A9382" : "none",
                              outlineOffset: -1,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 14,
                              }}
                            >
                              <span
                                title="Drag to reorder"
                                style={{
                                  cursor: "grab",
                                  display: "inline-flex",
                                  alignItems: "center",
                                }}
                              >
                                <IconDragBars />
                              </span>

                              <button
                                type="button"
                                onClick={() => handleToggleRow(prod.id)}
                                style={{
                                  width: 18,
                                  height: 18,
                                  borderRadius: 3,
                                  border: isChecked
                                    ? "1.5px solid #1B836B"
                                    : "1.5px solid #374151",
                                  background: isChecked ? "#1B836B" : "#FFFFFF",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  cursor: "pointer",
                                  padding: 0,
                                  flexShrink: 0,
                                }}
                              >
                                {isChecked && (
                                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                )}
                              </button>

                              {isHovered ? (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleRow(prod.id)}
                                  title="Remove product from catalogue"
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    padding: 0,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    color: "#1F2937",
                                    minWidth: 18,
                                  }}
                                >
                                  <IconTrash size={14} color="#111827" />
                                </button>
                              ) : (
                                <span
                                  style={{
                                    fontSize: 13.5,
                                    color: "#1F2937",
                                    minWidth: 18,
                                  }}
                                >
                                  {idx + 1}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Col 2: Product Thumbnail */}
                          <td
                            style={{
                              padding: "6px 14px",
                              textAlign: "center",
                              background: rowBg,
                            }}
                          >
                            <img
                              src={getPrimaryImage(prod)}
                              alt={prod.name || prod.sku}
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                              }}
                              style={{
                                width: 42,
                                height: 42,
                                objectFit: "cover",
                                borderRadius: 2,
                                display: "inline-block",
                                verticalAlign: "middle",
                                border: "1px solid #E5E7EB",
                              }}
                            />
                          </td>

                          {/* Col 3: Category (Inline Editable) */}
                          <td style={{ padding: "6px 12px", background: rowBg }}>
                            <input
                              type="text"
                              className="sw-cell-input"
                              value={getCatalogueProductAttrValue(prod, "Category")}
                              onChange={(e) =>
                                handleCellChange(prod.id, "Category", e.target.value)
                              }
                              onBlur={() => handleCellBlur(prod.id)}
                            />
                          </td>

                          {/* Col 4: Sub Category (Inline Editable) */}
                          <td style={{ padding: "6px 12px", background: rowBg }}>
                            <input
                              type="text"
                              className="sw-cell-input"
                              value={getCatalogueProductAttrValue(prod, "Sub Category")}
                              onChange={(e) =>
                                handleCellChange(prod.id, "Sub Category", e.target.value)
                              }
                              onBlur={() => handleCellBlur(prod.id)}
                            />
                          </td>

                          {/* Dynamic Attribute Cells (Inline Editable) */}
                          {dynamicColumns.map((attr) => (
                            <td key={`${prod.id}-${attr}`} style={{ padding: "6px 12px", background: rowBg }}>
                              <input
                                type="text"
                                className="sw-cell-input"
                                placeholder="-"
                                value={getCatalogueProductAttrValue(prod, attr)}
                                onChange={(e) =>
                                  handleCellChange(prod.id, attr, e.target.value)
                                }
                                onBlur={() => handleCellBlur(prod.id)}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Status Footer Bar */}
            <div
              style={{
                borderTop: "1px solid #E5E7EB",
                padding: "12px 24px",
                background: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                gap: 20,
                fontSize: 13,
                fontWeight: 700,
                color: "#111827",
              }}
            >
              <span>Total Rows: {filteredProducts.length}</span>
              <span>Selected: {checkedIds.length}</span>
            </div>
          </div>
        </div>
      ) : (
        /* ===================================================================
            VIEW 2: CATALOGUE GENERATED SUCCESSFULLY (SCREENSHOT 5)
           =================================================================== */
        <div style={{ maxWidth: 1220, margin: "0 auto" }}>
          {/* Breadcrumb: Dashboard / Generate Catalogue link */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 22,
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13.5,
                color: "#6B7280",
              }}
            >
              <Link
                to="/admin/sourcewiz"
                style={{ color: "#9CA3AF", textDecoration: "none", fontWeight: 500 }}
              >
                Dashboard
              </Link>
              <span style={{ color: "#9CA3AF" }}>/</span>
              <span style={{ color: "#1F2937", fontWeight: 600 }}>
                Generate Catalogue link
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                onClick={() => setView("editor")}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "7px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#374151",
                  cursor: "pointer",
                }}
              >
                ← Edit Catalogue Table
              </button>
              <button
                type="button"
                onClick={() => navigate("/admin/sourcewiz/catalogue-history")}
                style={{
                  background: "#EDF7F4",
                  border: "1px solid #1E7A68",
                  borderRadius: 6,
                  padding: "7px 14px",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#176B5B",
                  cursor: "pointer",
                }}
              >
                All Catalogues
              </button>
            </div>
          </div>

          {/* Main Soft Grey Outer Panel */}
          <div
            style={{
              background: "#F6F7F6",
              borderRadius: 12,
              padding: "48px 52px",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
              gap: 48,
              alignItems: "center",
            }}
          >
            {/* LEFT COLUMN: Success Checkmark + Title + Share Link + Update Link Settings */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
              }}
            >
              {/* Lime Green Checkmark Circle */}
              <div
                style={{
                  width: 78,
                  height: 78,
                  borderRadius: "50%",
                  background: "#7AB800",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 24,
                }}
              >
                <svg
                  width="40"
                  height="40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>

              <h2
                style={{
                  margin: 0,
                  fontSize: 22,
                  fontWeight: 700,
                  color: "#111827",
                }}
              >
                Catalogue generated successfully
              </h2>

              <div
                style={{
                  marginTop: 10,
                  fontSize: 15,
                  color: "#52525B",
                }}
              >
                {catalogueName}
                {buyerCompany ? ` for ${buyerCompany}` : ""}
              </div>

              {/* Copyable Share Link Box */}
              <button
                type="button"
                onClick={handleCopyShareLink}
                title="Click to copy shareable catalogue link"
                style={{
                  marginTop: 28,
                  width: "100%",
                  maxWidth: 420,
                  background: "#FFFFFF",
                  border: "1px solid #E4E4E7",
                  borderRadius: 6,
                  padding: "14px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  cursor: "pointer",
                  fontSize: 14,
                  color: "#3F3F46",
                }}
              >
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {copiedLink ? "Copied to clipboard!" : generatedShareUrl}
                </span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#137963"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ flexShrink: 0 }}
                >
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </button>

              {/* Update link settings */}
              <button
                type="button"
                onClick={() => {
                  setDraftExpiryDate(linkExpiryDate);
                  setDraftPasscode(linkPasscode);
                  setDraftDeactivated(linkDeactivated);
                  setShowLinkSettingsModal(true);
                }}
                style={{
                  marginTop: 22,
                  background: "transparent",
                  border: "none",
                  color: "#137963",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Update link settings
              </button>
            </div>

            {/* RIGHT COLUMN: White Card with Both Presentation & Excel Downloads */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 12,
                padding: "32px 34px",
                boxShadow: "0 2px 14px rgba(0,0,0,0.03)",
              }}
            >
              {/* 1. Get presentation file */}
              <div>
                <h3
                  style={{
                    margin: "0 0 16px 0",
                    fontSize: 16.5,
                    fontWeight: 700,
                    color: "#111827",
                  }}
                >
                  Get presentation file
                </h3>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 22,
                    flexWrap: "wrap",
                  }}
                >
                  {/* Miniature Presentation Slide Preview Graphic */}
                  <div
                    style={{
                      width: 172,
                      height: 112,
                      background: "#F4F5F4",
                      borderRadius: 8,
                      padding: 8,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        background: "#FFFFFF",
                        borderRadius: 4,
                        padding: 6,
                        display: "grid",
                        gridTemplateColumns: "1fr 1.1fr 0.9fr",
                        gap: 4,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                        overflow: "hidden",
                      }}
                    >
                      <img
                        src={
                          catalogueProducts[0]
                            ? getPrimaryImage(catalogueProducts[0])
                            : FALLBACK_IMG
                        }
                        alt=""
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          borderRadius: 2,
                        }}
                      />
                      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                        <img
                          src={
                            catalogueProducts[1]
                              ? getPrimaryImage(catalogueProducts[1])
                              : catalogueProducts[0]
                              ? getPrimaryImage(catalogueProducts[0])
                              : FALLBACK_IMG
                          }
                          alt=""
                          style={{
                            width: "100%",
                            height: 44,
                            objectFit: "cover",
                            borderRadius: 2,
                          }}
                        />
                        <div style={{ fontSize: 6.5, color: "#374151", lineHeight: 1.35, textAlign: "left" }}>
                          <div style={{ fontWeight: 700 }}>
                            Product ID: {catalogueProducts[0]?.sku || "2456"}
                          </div>
                          <div>Material: {catalogueProducts[0]?.material || "Wood / Metal"}</div>
                          <div>MOQ: {catalogueProducts[0]?.moq || 100} pcs</div>
                        </div>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <img
                          src={
                            catalogueProducts[2]
                              ? getPrimaryImage(catalogueProducts[2])
                              : catalogueProducts[0]
                              ? getPrimaryImage(catalogueProducts[0])
                              : FALLBACK_IMG
                          }
                          alt=""
                          style={{
                            width: "100%",
                            height: 40,
                            objectFit: "cover",
                            borderRadius: 2,
                          }}
                        />
                        <div
                          style={{
                            flex: 1,
                            background: "#F3F4F6",
                            borderRadius: 2,
                            display: "flex",
                            alignItems: "flex-end",
                            justifyContent: "flex-end",
                            padding: 3,
                            fontSize: 5.5,
                            color: "#6B7280",
                          }}
                        >
                          LII Deck
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right controls: Custom Template + Update + Download */}
                  <div>
                    <div style={{ fontSize: 14, color: "#1F2937", fontWeight: 500 }}>
                      {displayTemplateLabel}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftThemeId(themeId === "custom" ? "studio" : themeId);
                        setShowTemplateModal(true);
                      }}
                      style={{
                        marginTop: 5,
                        padding: 0,
                        background: "transparent",
                        border: "none",
                        color: "#137963",
                        fontSize: 13.5,
                        fontWeight: 700,
                        cursor: "pointer",
                        display: "block",
                      }}
                    >
                      Update
                    </button>

                    <button
                      type="button"
                      disabled={isDownloadingPpt}
                      onClick={handleDownloadGeneratedPpt}
                      style={{
                        marginTop: 18,
                        background: "#0E7A64",
                        color: "#FFFFFF",
                        border: "none",
                        borderRadius: 6,
                        padding: "10px 24px",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: isDownloadingPpt ? "wait" : "pointer",
                      }}
                    >
                      {isDownloadingPpt ? "Generating..." : "Download"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Dashed Divider */}
              <div
                style={{
                  borderTop: "1.5px dashed #E5E7EB",
                  margin: "26px 0",
                }}
              />

              {/* 2. Get excel sheet */}
              <div>
                <h3
                  style={{
                    margin: "0 0 16px 0",
                    fontSize: 16.5,
                    fontWeight: 700,
                    color: "#111827",
                  }}
                >
                  Get excel sheet
                </h3>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 22,
                    flexWrap: "wrap",
                  }}
                >
                  {/* Excel Sheet Graphic Card */}
                  <div
                    style={{
                      width: 172,
                      height: 112,
                      background: "#F4F5F4",
                      borderRadius: 8,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: 78,
                        height: 78,
                        background: "#FFFFFF",
                        borderRadius: 10,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
                      }}
                    >
                      <svg width="46" height="46" viewBox="0 0 48 48" fill="none">
                        <path
                          d="M14 6H30L38 14V40C38 41.1 37.1 42 36 42H14C12.9 42 12 41.1 12 40V8C12 6.9 12.9 6 14 6Z"
                          fill="#DCECE7"
                        />
                        <path d="M30 6V14H38L30 6Z" fill="#B5D8CD" />
                        <rect x="20" y="20" width="13" height="14" rx="1.5" fill="#FFFFFF" opacity="0.85" />
                        <line x1="26.5" y1="20" x2="26.5" y2="34" stroke="#B5D8CD" strokeWidth="1.5" />
                        <line x1="20" y1="27" x2="33" y2="27" stroke="#B5D8CD" strokeWidth="1.5" />
                        <rect x="8" y="24" width="13" height="13" rx="2" fill="#0E7A64" />
                        <path
                          d="M12 27.5L17 33.5M17 27.5L12 33.5"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Right controls: Description + Download */}
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        color: "#374151",
                        lineHeight: 1.48,
                      }}
                    >
                      Excel sheet will be downloaded with selected attributes
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadGeneratedExcel}
                      style={{
                        marginTop: 18,
                        background: "#0E7A64",
                        color: "#FFFFFF",
                        border: "none",
                        borderRadius: 6,
                        padding: "10px 24px",
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Download
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: CUSTOMIZE DETAILS (SCREENSHOT 2 — EXACT 19 ATTRIBUTES)
         ===================================================================== */}
      {showCustomizeModal && (
        <div
          onClick={() => setShowCustomizeModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 650,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "28px 34px 24px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
              position: "relative",
              maxHeight: "90vh",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Top-right X */}
            <button
              type="button"
              onClick={() => setShowCustomizeModal(false)}
              style={{
                position: "absolute",
                top: 18,
                right: 22,
                background: "transparent",
                border: "none",
                fontSize: 18,
                fontWeight: 600,
                color: "#111827",
                cursor: "pointer",
              }}
            >
              X
            </button>

            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#111827" }}>
              Customize details
            </h2>
            <p style={{ margin: "6px 0 18px", fontSize: 14, color: "#52525B" }}>
              Select the details you want to show in this catalogue
            </p>

            {/* Select all 19 attributes */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                paddingBottom: 16,
                borderBottom: "1px solid #ECEEED",
                cursor: "pointer",
                fontSize: 14,
                color: "#1F2937",
              }}
            >
              <input
                type="checkbox"
                checked={all19Checked}
                onChange={handleToggleAll19}
                style={{ width: 18, height: 18, accentColor: "#1B836B", cursor: "pointer" }}
              />
              <span>Select all 19 attributes</span>
            </label>

            {/* 2-Column Grid of 19 Attributes */}
            <div
              style={{
                padding: "20px 0",
                overflowY: "auto",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                rowGap: 16,
                columnGap: 28,
              }}
            >
              {CATALOGUE_TABLE_19_ATTRIBUTES.map((attr) => {
                const checked = draftAttributes.includes(attr);
                return (
                  <label
                    key={attr}
                    onClick={() => handleToggleDraftAttribute(attr)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      cursor: "pointer",
                      fontSize: 14,
                      color: "#1F2937",
                      userSelect: "none",
                    }}
                  >
                    <span
                      style={{
                        width: 21,
                        height: 21,
                        borderRadius: 4,
                        border: checked ? "1.5px solid #1B836B" : "1.5px solid #E5E7EB",
                        background: checked ? "#1B836B" : "#FFFFFF",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {checked && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                    <span>{attr}</span>
                  </label>
                );
              })}
            </div>

            {/* Footer: Set selection as default + Done */}
            <div
              style={{
                borderTop: "1px solid #ECEEED",
                paddingTop: 18,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 14,
                  color: "#1F2937",
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={saveAttrsAsDefault}
                  onChange={(e) => setSaveAttrsAsDefault(e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: "#1B836B", cursor: "pointer" }}
                />
                <span>Set selection as default</span>
              </label>

              <button
                type="button"
                onClick={handleApplyCustomizeDetails}
                style={{
                  background: "#182220",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "11px 44px",
                  fontSize: 14.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: ADD PRODUCTS TO CATALOGUE
         ===================================================================== */}
      {showAddProductsModal && (
        <div
          onClick={() => setShowAddProductsModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 780,
              maxHeight: "86vh",
              background: "#FFFFFF",
              borderRadius: 10,
              padding: "24px 28px",
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#111827" }}>
                  Add products to {catalogueName}
                </h2>
                <div style={{ fontSize: 13.5, color: "#6B7280", marginTop: 4 }}>
                  Select products from Laxmi Gallery to include in this catalogue
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddProductsModal(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  fontSize: 20,
                  color: "#6B7280",
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>

            {/* Search & Category Filter */}
            <div style={{ display: "flex", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
              <input
                type="text"
                placeholder="Search by Product ID, Name, Category, Collection, Material..."
                value={addSearch}
                onChange={(e) => setAddSearch(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: 240,
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "9px 14px",
                  fontSize: 13.5,
                  outline: "none",
                }}
              />
              <select
                data-no-enhance="true"
                value={addCategoryFilter}
                onChange={(e) => setAddCategoryFilter(e.target.value)}
                style={{
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "9px 14px",
                  fontSize: 13.5,
                  background: "#FFFFFF",
                }}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "All" ? "All Categories" : cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Product Grid */}
            <div
              style={{
                flex: 1,
                overflowY: "auto",
                border: "1px solid #E5E7EB",
                borderRadius: 8,
                padding: 12,
                background: "#F9FAFB",
              }}
            >
              {availableProductsToAdd.length === 0 ? (
                <div style={{ padding: "40px 20px", textAlign: "center", color: "#6B7280", fontSize: 14 }}>
                  No additional products found matching your search.
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
                    gap: 12,
                  }}
                >
                  {availableProductsToAdd.map((prod) => {
                    const isPicked = pendingAddIds.includes(prod.id);
                    return (
                      <div
                        key={prod.id}
                        onClick={() =>
                          setPendingAddIds((prev) =>
                            prev.includes(prod.id)
                              ? prev.filter((x) => x !== prod.id)
                              : [...prev, prod.id]
                          )
                        }
                        style={{
                          background: "#FFFFFF",
                          border: isPicked ? "2px solid #1B836B" : "1px solid #E5E7EB",
                          borderRadius: 8,
                          padding: 10,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isPicked}
                          onChange={() => {}}
                          style={{ width: 16, height: 16, accentColor: "#1B836B", flexShrink: 0 }}
                        />
                        <img
                          src={getPrimaryImage(prod)}
                          alt={prod.name}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                          }}
                          style={{
                            width: 46,
                            height: 46,
                            objectFit: "cover",
                            borderRadius: 4,
                            flexShrink: 0,
                            border: "1px solid #F3F4F6",
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: "#111827",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            ID: {prod.sku || prod.id}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "#4B5563",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {prod.name || prod.subCategory || prod.category}
                          </div>
                          <div style={{ fontSize: 11, color: "#9CA3AF" }}>
                            {prod.category}
                            {prod.subCategory ? ` • ${prod.subCategory}` : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 16,
              }}
            >
              <span style={{ fontSize: 13.5, color: "#4B5563", fontWeight: 600 }}>
                {pendingAddIds.length} selected
              </span>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowAddProductsModal(false)}
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #D1D5DB",
                    borderRadius: 6,
                    padding: "9px 18px",
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={pendingAddIds.length === 0}
                  onClick={handleConfirmAddProducts}
                  style={{
                    background: pendingAddIds.length > 0 ? "#182220" : "#9CA3AF",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: 6,
                    padding: "9px 22px",
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: pendingAddIds.length > 0 ? "pointer" : "not-allowed",
                  }}
                >
                  Add {pendingAddIds.length > 0 ? `(${pendingAddIds.length})` : ""} Products
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: CONFIRM ALL DETAILS (SCREENSHOT 4)
         ===================================================================== */}
      {showConfirmModal && (
        <div
          onClick={() => setShowConfirmModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <form
            onSubmit={handleConfirmAndGenerate}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "30px 32px 28px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
              position: "relative",
            }}
          >
            {/* Top-right Close × */}
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              style={{
                position: "absolute",
                top: 16,
                right: 18,
                background: "transparent",
                border: "none",
                fontSize: 22,
                color: "#9CA3AF",
                cursor: "pointer",
                lineHeight: 1,
              }}
            >
              ×
            </button>

            <h2
              style={{
                margin: "0 0 24px 0",
                fontSize: 25,
                fontWeight: 700,
                color: "#0F172A",
                letterSpacing: "-0.01em",
              }}
            >
              Confirm all details
            </h2>

            {/* 1. * Buyer Company (Required) */}
            <div style={{ marginBottom: 20 }} ref={buyerDropdownRef}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#111827",
                  marginBottom: 8,
                }}
              >
                <span style={{ color: "#EF4444" }}>*</span>
                <span>Buyer Company</span>
                <span
                  title="Select an existing buyer company or type a new buyer name"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 15,
                    height: 15,
                    borderRadius: "50%",
                    border: "1.3px solid #374151",
                    fontSize: 10,
                    fontWeight: 700,
                    color: "#374151",
                    cursor: "help",
                  }}
                >
                  i
                </span>
              </label>

              <div style={{ position: "relative" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    border: confirmErrors.buyer
                      ? "1.5px solid #EF4444"
                      : "1px solid #D1D5DB",
                    borderRadius: 6,
                    background: "#FFFFFF",
                    padding: "0 10px 0 12px",
                    height: 42,
                  }}
                >
                  <input
                    type="text"
                    placeholder="Select or enter buyer company"
                    value={confirmBuyerCompany}
                    onFocus={() => setShowBuyerDropdown(true)}
                    onChange={(e) => {
                      setConfirmBuyerCompany(e.target.value);
                      setConfirmErrors((prev) => ({ ...prev, buyer: undefined }));
                      setShowBuyerDropdown(true);
                    }}
                    style={{
                      flex: 1,
                      border: "none",
                      outline: "none",
                      fontSize: 14,
                      color: "#111827",
                      background: "transparent",
                    }}
                  />

                  {confirmBuyerCompany && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmBuyerCompany("");
                        setShowBuyerDropdown(true);
                      }}
                      title="Clear buyer"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#9CA3AF",
                        fontSize: 16,
                        cursor: "pointer",
                        padding: "0 6px",
                      }}
                    >
                      ×
                    </button>
                  )}

                  <span
                    style={{
                      width: 1,
                      height: 20,
                      background: "#E5E7EB",
                      margin: "0 6px",
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => setShowBuyerDropdown((prev) => !prev)}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 2,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      color: "#9CA3AF",
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                </div>

                {showBuyerDropdown && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      left: 0,
                      right: 0,
                      maxHeight: 190,
                      overflowY: "auto",
                      background: "#FFFFFF",
                      border: "1px solid #E5E7EB",
                      borderRadius: 6,
                      boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
                      zIndex: 50,
                    }}
                  >
                    {filteredBuyerOptions.map((b) => (
                      <button
                        key={b.name}
                        type="button"
                        onClick={() => {
                          setConfirmBuyerCompany(b.name);
                          if (b.email && !confirmBuyerEmail) {
                            setConfirmBuyerEmail(b.email);
                          }
                          setConfirmErrors((prev) => ({ ...prev, buyer: undefined }));
                          setShowBuyerDropdown(false);
                        }}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "9px 12px",
                          background:
                            confirmBuyerCompany === b.name ? "#EFF8F6" : "#FFFFFF",
                          border: "none",
                          borderBottom: "1px solid #F3F4F6",
                          fontSize: 13.5,
                          color: "#111827",
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontWeight: 500 }}>{b.name}</span>
                        {b.email && (
                          <span style={{ fontSize: 11.5, color: "#9CA3AF" }}>{b.email}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {confirmErrors.buyer && (
                <div style={{ color: "#EF4444", fontSize: 12, marginTop: 5 }}>
                  {confirmErrors.buyer}
                </div>
              )}
            </div>

            {/* 2. Buyer Email ID (optional) — STRICTLY OPTIONAL */}
            <div style={{ marginBottom: 20 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#111827",
                  marginBottom: 8,
                }}
              >
                Buyer Email ID (optional)
              </label>
              <input
                type="email"
                placeholder="Enter buyer email"
                value={confirmBuyerEmail}
                onChange={(e) => setConfirmBuyerEmail(e.target.value)}
                style={{
                  width: "100%",
                  height: 42,
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "0 12px",
                  fontSize: 14,
                  color: "#111827",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            {/* 3. * Catalogue name (Required) */}
            <div style={{ marginBottom: 28 }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#111827",
                  marginBottom: 8,
                }}
              >
                <span style={{ color: "#EF4444" }}>*</span>
                <span>Catalogue name</span>
              </label>
              <input
                type="text"
                placeholder="Enter catalogue name"
                value={confirmCatalogueName}
                onChange={(e) => {
                  setConfirmCatalogueName(e.target.value);
                  setConfirmErrors((prev) => ({ ...prev, name: undefined }));
                }}
                style={{
                  width: "100%",
                  height: 42,
                  border: confirmErrors.name
                    ? "1.5px solid #EF4444"
                    : "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "0 12px",
                  fontSize: 14,
                  color: "#111827",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              {confirmErrors.name && (
                <div style={{ color: "#EF4444", fontSize: 12, marginTop: 5 }}>
                  {confirmErrors.name}
                </div>
              )}
            </div>

            {/* Footer Actions: Preview (left) | Generate Catalogue (right) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <button
                type="button"
                onClick={handlePreviewCatalogue}
                style={{
                  background: "#FFFFFF",
                  color: "#1F2937",
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "10px 22px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Preview
              </button>

              <button
                type="submit"
                disabled={isGenerating}
                style={{
                  background: "#182220",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "11px 24px",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: isGenerating ? "wait" : "pointer",
                }}
              >
                {isGenerating ? "Generating..." : "Generate Catalogue"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: UPDATE LINK SETTINGS (FROM GENERATED SCREEN)
         ===================================================================== */}
      {showLinkSettingsModal && (
        <div
          onClick={() => setShowLinkSettingsModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <form
            onSubmit={handleSaveLinkSettings}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "26px 28px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
            }}
          >
            <h3 style={{ margin: "0 0 18px 0", fontSize: 19, fontWeight: 700, color: "#111827" }}>
              Update link settings
            </h3>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 13.5, fontWeight: 600, marginBottom: 6 }}>
                Link Expiry Date (optional)
              </label>
              <input
                type="date"
                value={draftExpiryDate}
                onChange={(e) => setDraftExpiryDate(e.target.value)}
                style={{
                  width: "100%",
                  height: 40,
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "0 12px",
                  fontSize: 13.5,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 13.5, fontWeight: 600, marginBottom: 6 }}>
                Passcode Protection (optional)
              </label>
              <input
                type="text"
                placeholder="Leave blank for open buyer access"
                value={draftPasscode}
                onChange={(e) => setDraftPasscode(e.target.value)}
                style={{
                  width: "100%",
                  height: 40,
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "0 12px",
                  fontSize: 13.5,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 13.5,
                color: "#374151",
                marginBottom: 22,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={draftDeactivated}
                onChange={(e) => setDraftDeactivated(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: "#DC2626" }}
              />
              <span>Deactivate shareable buyer link</span>
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowLinkSettingsModal(false)}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "9px 18px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  background: "#0E7A64",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "9px 20px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Save Settings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: UPDATE PRESENTATION TEMPLATE (FROM GENERATED SCREEN)
         ===================================================================== */}
      {showTemplateModal && (
        <div
          onClick={() => setShowTemplateModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(17, 24, 39, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: 20,
          }}
        >
          <form
            onSubmit={handleSaveTemplateChoice}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 480,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "26px 28px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.22)",
            }}
          >
            <h3 style={{ margin: "0 0 6px 0", fontSize: 19, fontWeight: 700, color: "#111827" }}>
              Select Presentation Template
            </h3>
            <p style={{ margin: "0 0 16px 0", fontSize: 13.5, color: "#6B7280" }}>
              Choose the slide design for your PowerPoint download
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 22 }}>
              {Object.values(DECK_THEMES).map((th) => {
                const active = draftThemeId === th.id;
                return (
                  <label
                    key={th.id}
                    onClick={() => setDraftThemeId(th.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: active ? "2px solid #0E7A64" : "1px solid #E5E7EB",
                      background: active ? "#EFF8F6" : "#FFFFFF",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 6,
                          background: th.swatch.primary,
                          border: `2px solid ${th.swatch.accent}`,
                          display: "inline-block",
                        }}
                      />
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>
                          {th.name}
                        </div>
                        <div style={{ fontSize: 12, color: "#6B7280" }}>{th.tagline}</div>
                      </div>
                    </div>
                    <input
                      type="radio"
                      checked={active}
                      onChange={() => setDraftThemeId(th.id)}
                      style={{ accentColor: "#0E7A64" }}
                    />
                  </label>
                );
              })}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #D1D5DB",
                  borderRadius: 6,
                  padding: "9px 18px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  background: "#0E7A64",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 6,
                  padding: "9px 20px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Apply Template
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
