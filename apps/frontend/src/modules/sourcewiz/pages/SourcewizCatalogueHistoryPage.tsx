import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import {
  CatalogProductItem,
  DECK_THEMES,
  DEFAULT_PRESENTATION_FIELDS,
  generateProductPptx,
} from "../utils/pptxExport";
import {
  exportCatalogueWithSelectedAttributesToExcel,
  exportProductsToExcel,
  mapSelectedAttributesToPptFields,
} from "../utils/excelExport";
import { catalogueShareApi, SharedDeckData } from "../api/catalogueShareApi";
import {
  CATALOGUE_PRODUCTS_UPDATED_EVENT,
  fetchCatalogueProductsFromDb,
  readCachedCatalogueProducts,
} from "../api/catalogueProductsApi";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";

interface CatalogueProductSummary {
  id: string;
  sku?: string;
  name?: string;
  category?: string;
  subCategory?: string;
  material?: string;
  sizeCm?: string;
  woodFinish?: string;
  cbm?: number;
  fobPriceUsd?: number;
  image?: string;
}

export interface CatalogueRecord {
  id: string;
  buyerCompany: string;
  buyerEmail?: string;
  catalogueName: string;
  status?: "Active" | "Draft";
  formatType?: string;
  token?: string;
  createdBy?: string;
  createdByEmail?: string;
  isTradeShow?: boolean;
  productCount: number;
  productIds?: string[];
  productSummaries?: CatalogueProductSummary[];
  themeId?: string;
  selectedAttributes?: string[];
  approvalStatus?: string;
  linkDeactivated?: boolean;
  linkExpiryDate?: string;
  linkPasscode?: string;
  createdAt: string;
  updatedAt?: string;
}

const STORAGE_KEY = "lii_created_catalogues";

function isDraftRecord(rec: CatalogueRecord): boolean {
  if (rec.status === "Draft") return true;
  if (rec.status === "Active") return false;
  return rec.formatType === "Draft" || (rec.productCount || 0) === 0;
}

function loadCatalogueRecords(): CatalogueRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadAllCatalogProducts(): CatalogProductItem[] {
  try {
    const saved =
      localStorage.getItem("lii_product_catalogue_items") ||
      localStorage.getItem("lii_product_catalog_items");
    if (saved) {
      const parsed: CatalogProductItem[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_SOURCEWIZ_PRODUCTS;
}

function getOrdinalDay(day: number): string {
  if (day > 3 && day < 21) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

/** Formats date exactly like Sourcewiz: "14th Dec' 26, 9:31 pm" */
function formatSourcewizTimestamp(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayOrd = getOrdinalDay(d.getDate());
  const mon = months[d.getMonth()];
  const yr = String(d.getFullYear()).slice(-2);
  let hrs = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, "0");
  const ampm = hrs >= 12 ? "pm" : "am";
  hrs = hrs % 12 || 12;
  return `${dayOrd} ${mon}' ${yr}, ${hrs}:${mins} ${ampm}`;
}

function formatExpiryLabel(rec: CatalogueRecord): string {
  if (rec.linkDeactivated) return "Link deactivated";
  if (!rec.linkExpiryDate) return "No expiry on link";
  const d = new Date(rec.linkExpiryDate);
  if (isNaN(d.getTime())) return "No expiry on link";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `Expires ${getOrdinalDay(d.getDate())} ${months[d.getMonth()]}' ${String(d.getFullYear()).slice(-2)}`;
}

function formatTruncatedShareUrl(token?: string, fallbackId?: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://catalogue";
  const prefix = origin.slice(0, 12);
  const slug = (token || fallbackId || "link").replace(/[^a-zA-Z0-9]/g, "");
  const suffix = slug.slice(-6) || "link";
  return `${prefix}....${suffix}`;
}

export default function SourcewizCatalogueHistoryPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);

  const initialStatus =
    searchParams.get("tab") === "drafts"
      ? "Draft"
      : searchParams.get("status") === "Active"
      ? "Active"
      : "All";

  const [records, setRecords] = useState<CatalogueRecord[]>(() => loadCatalogueRecords());
  const [allProducts, setAllProducts] = useState<CatalogProductItem[]>(() => loadAllCatalogProducts());
  const [sharedDecksMap, setSharedDecksMap] = useState<Record<string, SharedDeckData>>({});

  // Exact 6 Sourcewiz filters + Trade Show checkbox
  const [search, setSearch] = useState("");
  const [buyerFilter, setBuyerFilter] = useState("All");
  const [userFilter, setUserFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<"All" | "Active" | "Draft">(initialStatus);
  const [createdOnFilter, setCreatedOnFilter] = useState<"all" | "today" | "7d" | "30d" | "90d">("all");
  const [sortBy, setSortBy] = useState<"recent" | "oldest" | "name" | "products">("recent");
  const [tradeShowOnly, setTradeShowOnly] = useState(false);

  // Cloud Download Popover & Right-Side Catalogue Settings Drawer
  const [openDownloadId, setOpenDownloadId] = useState<string | null>(null);
  const [downloadingPptId, setDownloadingPptId] = useState<string | null>(null);
  const [settingsRecordId, setSettingsRecordId] = useState<string | null>(null);
  const [hoveredSettingKey, setHoveredSettingKey] = useState<string | null>(null);

  // Sub-modals triggered from Catalogue Settings Drawer
  const [linkSettingsRec, setLinkSettingsRec] = useState<CatalogueRecord | null>(null);
  const [expiryInput, setExpiryInput] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");

  const [pptTemplateRec, setPptTemplateRec] = useState<CatalogueRecord | null>(null);
  const [selectedThemeId, setSelectedThemeId] = useState("studio");

  const [sharingId, setSharingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState("");

  useEffect(() => {
    setRecords(loadCatalogueRecords());
    setAllProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
    fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((fresh) => {
      setAllProducts(fresh);
      setRecords(loadCatalogueRecords());
    });

    const onRefresh = () => {
      setAllProducts(readCachedCatalogueProducts(DEFAULT_SOURCEWIZ_PRODUCTS));
      setRecords(loadCatalogueRecords());
    };
    window.addEventListener("storage", onRefresh);
    window.addEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onRefresh);

    catalogueShareApi
      .getMySharedDecks()
      .then((decks) => {
        if (Array.isArray(decks)) {
          const map: Record<string, SharedDeckData> = {};
          decks.forEach((d) => {
            if (d.token) map[d.token] = d;
          });
          setSharedDecksMap(map);
        }
      })
      .catch(() => {
        // non-blocking
      });

    return () => {
      window.removeEventListener("storage", onRefresh);
      window.removeEventListener(CATALOGUE_PRODUCTS_UPDATED_EVENT, onRefresh);
    };
  }, []);

  useEffect(() => {
    const closeDownloadPopover = () => {
      setOpenDownloadId(null);
    };
    window.addEventListener("click", closeDownloadPopover);
    return () => window.removeEventListener("click", closeDownloadPopover);
  }, []);

  const settingsRecord = useMemo(
    () => records.find((r) => r.id === settingsRecordId) || null,
    [records, settingsRecordId]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3000);
  };

  const persistRecords = (next: CatalogueRecord[]) => {
    setRecords(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const resolveCatalogueProducts = (rec: CatalogueRecord): CatalogProductItem[] => {
    const byId = new Map<string, CatalogProductItem>();
    allProducts.forEach((p) => byId.set(p.id, p));

    if (Array.isArray(rec.productIds) && rec.productIds.length > 0) {
      const resolved: CatalogProductItem[] = [];
      rec.productIds.forEach((pid) => {
        const full = byId.get(pid);
        if (full) {
          resolved.push(full);
        } else {
          const sum = rec.productSummaries?.find((s) => s.id === pid);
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
      if (resolved.length > 0) return resolved;
    }

    if (Array.isArray(rec.productSummaries) && rec.productSummaries.length > 0) {
      return rec.productSummaries.map((sum) => {
        const full = byId.get(sum.id);
        if (full) return full;
        return {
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
        };
      });
    }

    return [];
  };

  const getCreatorEmail = (rec: CatalogueRecord): string => {
    return rec.createdByEmail || currentUser?.email || "admin@liinexus.com";
  };

  const uniqueBuyers = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      if (r.buyerCompany?.trim()) set.add(r.buyerCompany.trim());
    });
    return Array.from(set);
  }, [records]);

  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    records.forEach((r) => {
      const em = r.createdByEmail || r.createdBy;
      if (em?.trim()) set.add(em.trim());
    });
    if (currentUser?.email) set.add(currentUser.email);
    return Array.from(set);
  }, [records, currentUser?.email]);

  const displayedRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();

    const filtered = records.filter((r) => {
      const isDraft = isDraftRecord(r);
      if (statusFilter === "Active" && isDraft) return false;
      if (statusFilter === "Draft" && !isDraft) return false;
      if (tradeShowOnly && !r.isTradeShow) return false;

      if (buyerFilter !== "All" && (r.buyerCompany || "").trim() !== buyerFilter) {
        return false;
      }

      if (userFilter !== "All") {
        const creator = (r.createdByEmail || r.createdBy || currentUser?.email || "").trim();
        if (creator !== userFilter) return false;
      }

      if (createdOnFilter !== "all") {
        const createdMs = new Date(r.createdAt).getTime();
        if (!isNaN(createdMs)) {
          const diffDays = (nowMs - createdMs) / (1000 * 60 * 60 * 24);
          if (createdOnFilter === "today" && diffDays > 1) return false;
          if (createdOnFilter === "7d" && diffDays > 7) return false;
          if (createdOnFilter === "30d" && diffDays > 30) return false;
          if (createdOnFilter === "90d" && diffDays > 90) return false;
        }
      }

      if (q) {
        const hay = [r.catalogueName, r.buyerCompany, r.buyerEmail, r.createdByEmail, r.createdBy]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "recent") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "name") {
        return (a.catalogueName || "").localeCompare(b.catalogueName || "");
      }
      if (sortBy === "products") {
        return (b.productCount || 0) - (a.productCount || 0);
      }
      return 0;
    });
  }, [records, search, buyerFilter, userFilter, statusFilter, createdOnFilter, sortBy, tradeShowOnly, currentUser?.email]);

  const handleOpenPreviewNewTab = (rec: CatalogueRecord) => {
    window.open(`/catalogue-preview/${encodeURIComponent(rec.id)}?type=PREVIEW`, "_blank");
  };

  const handleCopyOrGenerateLink = async (rec: CatalogueRecord) => {
    if (rec.linkDeactivated) {
      showToast("Link is deactivated. Activate it from Catalogue Settings first.");
      return;
    }

    if (rec.token) {
      const url = `${window.location.origin}/view-deck/${rec.token}`;
      await navigator.clipboard.writeText(url);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2200);
      showToast("Catalogue link copied to clipboard!");
      return;
    }

    const prods = resolveCatalogueProducts(rec);
    if (prods.length === 0) {
      alert("This catalogue has 0 products. Click the Edit icon to select products first.");
      return;
    }

    setSharingId(rec.id);
    try {
      const deck = await catalogueShareApi.createSharedDeck({
        title: rec.catalogueName || "Product Catalogue",
        customerName: rec.buyerCompany || "",
        themeId: rec.themeId || "studio",
        includePricing: true,
        fieldsConfig: DEFAULT_PRESENTATION_FIELDS,
        products: prods,
      });

      const next = records.map((r) =>
        r.id === rec.id
          ? { ...r, token: deck.token, status: "Active" as const }
          : r
      );
      persistRecords(next);
      setSharedDecksMap((prev) => ({ ...prev, [deck.token]: deck }));

      const url = `${window.location.origin}/view-deck/${deck.token}`;
      await navigator.clipboard.writeText(url);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2200);
      showToast("Catalogue link generated & copied!");
    } catch {
      // Fallback to local buyer preview link if backend share endpoint is unreachable
      const fallbackUrl = `${window.location.origin}/catalogue-preview/${encodeURIComponent(rec.id)}`;
      await navigator.clipboard.writeText(fallbackUrl);
      setCopiedId(rec.id);
      setTimeout(() => setCopiedId(null), 2200);
      showToast("Catalogue link copied to clipboard!");
    } finally {
      setSharingId(null);
    }
  };

  const handleDownloadPpt = async (rec: CatalogueRecord) => {
    const prods = resolveCatalogueProducts(rec);
    if (prods.length === 0) {
      alert("No products in this catalogue yet.");
      return;
    }
    setDownloadingPptId(rec.id);
    showToast(`Preparing PPT for "${rec.catalogueName}"...`);
    try {
      const customFields =
        Array.isArray(rec.selectedAttributes) && rec.selectedAttributes.length > 0
          ? mapSelectedAttributesToPptFields(rec.selectedAttributes)
          : undefined;
      await generateProductPptx(prods, {
        themeId: rec.themeId || "studio",
        customerName: rec.buyerCompany || "Valued Partner",
        deckTitle: rec.catalogueName || "Product Catalogue",
        includePricing: customFields ? customFields.includePricing : true,
        fields: customFields,
      });
      showToast(`PPT downloaded for "${rec.catalogueName}"`);
    } catch (err: any) {
      console.error("Failed to download PPT:", err);
      alert("Failed to generate PPT: " + (err?.message || "Unknown error"));
    } finally {
      setDownloadingPptId(null);
    }
  };

  const handleDownloadExcel = (rec: CatalogueRecord) => {
    const prods = resolveCatalogueProducts(rec);
    if (prods.length === 0) {
      alert("No products in this catalogue yet.");
      return;
    }
    if (Array.isArray(rec.selectedAttributes) && rec.selectedAttributes.length > 0) {
      exportCatalogueWithSelectedAttributesToExcel(prods, rec.selectedAttributes, {
        deckTitle: rec.catalogueName || "Product_Catalogue",
        customerName: rec.buyerCompany || "",
      });
    } else {
      exportProductsToExcel(prods, {
        deckTitle: rec.catalogueName || "Product_Catalogue",
        customerName: rec.buyerCompany || "",
        includePricing: true,
        fields: DEFAULT_PRESENTATION_FIELDS,
      });
    }
    showToast(`Excel downloaded for "${rec.catalogueName}"`);
  };

  const handleDuplicate = (rec: CatalogueRecord) => {
    const now = new Date().toISOString();
    const copy: CatalogueRecord = {
      ...rec,
      id: "cat-" + Date.now(),
      catalogueName: `Copy of ${rec.catalogueName}`,
      token: "",
      linkDeactivated: false,
      createdAt: now,
      updatedAt: now,
    };
    persistRecords([copy, ...records]);
    setSettingsRecordId(null);
    showToast(`Created copy of "${rec.catalogueName}"`);
  };

  const handleToggleDeactivateLink = (rec: CatalogueRecord) => {
    const nextDeactivated = !rec.linkDeactivated;
    const next = records.map((r) =>
      r.id === rec.id
        ? { ...r, linkDeactivated: nextDeactivated, updatedAt: new Date().toISOString() }
        : r
    );
    persistRecords(next);
    setSettingsRecordId(null);
    showToast(
      nextDeactivated
        ? `Catalogue link deactivated for "${rec.catalogueName}"`
        : `Catalogue link activated for "${rec.catalogueName}"`
    );
  };

  const openLinkSettingsModal = (rec: CatalogueRecord) => {
    setLinkSettingsRec(rec);
    setExpiryInput(rec.linkExpiryDate || "");
    setPasscodeInput(rec.linkPasscode || "");
    setSettingsRecordId(null);
  };

  const handleSaveLinkSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkSettingsRec) return;
    const next = records.map((r) =>
      r.id === linkSettingsRec.id
        ? {
            ...r,
            linkExpiryDate: expiryInput.trim() || undefined,
            linkPasscode: passcodeInput.trim() || undefined,
            updatedAt: new Date().toISOString(),
          }
        : r
    );
    persistRecords(next);
    setLinkSettingsRec(null);
    showToast("Catalogue link settings updated!");
  };

  const openChangePptModal = (rec: CatalogueRecord) => {
    setPptTemplateRec(rec);
    setSelectedThemeId(rec.themeId || "studio");
    setSettingsRecordId(null);
  };

  const handleSavePptTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pptTemplateRec) return;
    const next = records.map((r) =>
      r.id === pptTemplateRec.id
        ? { ...r, themeId: selectedThemeId, updatedAt: new Date().toISOString() }
        : r
    );
    persistRecords(next);
    const themeName = DECK_THEMES[selectedThemeId]?.name || selectedThemeId;
    setPptTemplateRec(null);
    showToast(`PPT template set to "${themeName}"`);
  };

  const handleDelete = (rec: CatalogueRecord) => {
    if (!confirm(`Permanently delete catalogue "${rec.catalogueName}"? You cannot restore it later.`)) {
      return;
    }
    const next = records.filter((r) => r.id !== rec.id);
    persistRecords(next);
    setSettingsRecordId(null);
    showToast(`Deleted "${rec.catalogueName}"`);
  };

  return (
    <div className="sw-all-catalogues-page" data-no-enhance="true" style={pageWrap}>
      <style>{`
        .sw-all-catalogues-page select {
          -webkit-appearance: none !important;
          -moz-appearance: none !important;
          appearance: none !important;
          background-image: none !important;
        }
        table.sw-exact-table {
          width: 100% !important;
          border-collapse: collapse !important;
          border: none !important;
          box-shadow: none !important;
        }
        table.sw-exact-table thead tr {
          background-color: #EAEBE4 !important;
          border: none !important;
        }
        table.sw-exact-table th {
          background-color: #EAEBE4 !important;
          border: none !important;
          padding: 15px 16px !important;
          text-align: left !important;
          font-size: 13.5px !important;
          white-space: nowrap !important;
        }
        table.sw-exact-table tbody tr {
          background-color: #ffffff !important;
          border: none !important;
          border-bottom: 1px solid #F0F1EE !important;
        }
        table.sw-exact-table tbody tr:hover td {
          background-color: #ffffff !important;
        }
        table.sw-exact-table td {
          background-color: #ffffff !important;
          border: none !important;
          border-bottom: 1px solid #F0F1EE !important;
          padding: 22px 16px !important;
          vertical-align: middle !important;
        }
      `}</style>

      {/* Toast Notification */}
      {toastMsg && (
        <div style={toastStyle}>
          <span>✓</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Breadcrumb: Dashboard / All Catalogues */}
      <div style={breadcrumbRow}>
        <Link to="/admin/sourcewiz" style={breadcrumbLink}>
          Dashboard
        </Link>
        <span style={{ color: "#9ca3af", margin: "0 4px" }}>/</span>
        <span style={{ fontWeight: 500, color: "#111827" }}>All Catalogues</span>
      </div>

      {/* Heading: All Catalogues (count) */}
      <div style={titleRow}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <h1 style={pageHeading}>All Catalogues</h1>
          <span style={totalCountText}>({records.length})</span>
        </div>
      </div>

      {/* 6-Column Sourcewiz Filter Bar */}
      <div style={filtersGrid}>
        {/* 1. Search */}
        <div>
          <label style={filterLabel}>Search</label>
          <div style={searchInputWrap}>
            <input
              type="text"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={searchInputField}
            />
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#9ca3af"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0 }}
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </div>
        </div>

        {/* 2. Buyer */}
        <div>
          <label style={filterLabel}>Buyer</label>
          <div style={selectBoxWrap}>
            <select
              data-no-enhance="true"
              value={buyerFilter}
              onChange={(e) => setBuyerFilter(e.target.value)}
              style={filterSelectClean}
            >
              <option value="All">All Buyers</option>
              {uniqueBuyers.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <IconThinChevron />
          </div>
        </div>

        {/* 3. User */}
        <div>
          <label style={filterLabel}>User</label>
          <div style={selectBoxWrap}>
            <select
              data-no-enhance="true"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              style={filterSelectClean}
            >
              <option value="All">All Users</option>
              {uniqueUsers.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <IconThinChevron />
          </div>
        </div>

        {/* 4. Status */}
        <div>
          <label style={filterLabel}>Status</label>
          <div style={selectBoxWrap}>
            <select
              data-no-enhance="true"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "All" | "Active" | "Draft")}
              style={filterSelectClean}
            >
              <option value="All">All Catalogues</option>
              <option value="Active">Active</option>
              <option value="Draft">Draft</option>
            </select>
            <IconThinChevron />
          </div>
        </div>

        {/* 5. Created On */}
        <div>
          <label style={filterLabel}>Created On</label>
          <div style={selectBoxWrap}>
            <select
              data-no-enhance="true"
              value={createdOnFilter}
              onChange={(e) => setCreatedOnFilter(e.target.value as any)}
              style={filterSelectClean}
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
            <IconThinChevron />
          </div>
        </div>

        {/* 6. Sort (Dark-bordered Sourcewiz Sort Control) */}
        <div>
          <label style={filterLabel}>Sort</label>
          <div style={sortSelectWrap}>
            <select
              data-no-enhance="true"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              style={sortSelectInner}
            >
              <option value="recent">Recently Created</option>
              <option value="oldest">Oldest First</option>
              <option value="name">Name (A-Z)</option>
              <option value="products">Most Products</option>
            </select>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#374151"
              strokeWidth="2"
              strokeLinecap="round"
              style={{ pointerEvents: "none", flexShrink: 0, marginLeft: 6 }}
            >
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="15" y2="12" />
              <line x1="4" y1="17" x2="10" y2="17" />
            </svg>
          </div>
        </div>
      </div>

      {/* Sub-bar: Showing X catalogues + Filter Trade Show Catalogues */}
      <div style={subFilterRow}>
        <span style={{ fontSize: 13.5, color: "#6b7280" }}>
          Showing {displayedRecords.length} {displayedRecords.length === 1 ? "catalogue" : "catalogues"}
        </span>

        <label
          style={tradeShowCheckboxLabel}
          onClick={() => setTradeShowOnly((v) => !v)}
        >
          <span
            style={{
              width: 18,
              height: 18,
              borderRadius: 2,
              border: tradeShowOnly ? "1.5px solid #3A5A28" : "1px solid #D9D9D9",
              background: tradeShowOnly ? "#3A5A28" : "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {tradeShowOnly && (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </span>
          <span>Filter Trade Show Catalogues</span>
        </label>
      </div>

      {/* Sourcewiz All Catalogues Table */}
      <div style={{ width: "100%", overflowX: "auto", paddingBottom: 96 }}>
        <table className="sw-exact-table" data-no-enhance="true" style={tableStyle}>
          <thead>
            <tr style={theadRowStyle}>
              <th style={{ ...thStyle, width: "23%", color: "#555555", fontWeight: 500 }}>
                <div style={thInnerWithDivider}>Catalogue Details</div>
              </th>
              <th style={{ ...thStyle, width: "11%", color: "#1A1A1A", fontWeight: 600 }}>
                <div style={thInnerWithDivider}>Status</div>
              </th>
              <th style={{ ...thStyle, width: "16%", color: "#555555", fontWeight: 500 }}>
                <div style={thInnerWithDivider}>Buyer Details</div>
              </th>
              <th style={{ ...thStyle, width: "13%", color: "#1A1A1A", fontWeight: 600 }}>
                <div style={thInnerWithDivider}>Buyer Activity</div>
              </th>
              <th style={{ ...thStyle, width: "37%", color: "#1A1A1A", fontWeight: 600 }}>
                <div style={{ paddingLeft: 4 }}>Controls</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {displayedRecords.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: "center", padding: "56px 24px", color: "#6b7280" }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#111827", marginBottom: 6 }}>
                    No catalogues found
                  </div>
                  <div style={{ fontSize: 13.5, marginBottom: 16 }}>
                    Create a catalogue for a buyer from Create Catalogues to see it listed here.
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/admin/sourcewiz/create-catalogue")}
                    style={{
                      background: "#1B836B",
                      color: "#ffffff",
                      border: "none",
                      borderRadius: 6,
                      padding: "9px 18px",
                      fontSize: 13.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    + Create Catalogue
                  </button>
                </td>
              </tr>
            ) : (
              displayedRecords.map((rec) => {
                const isDraft = isDraftRecord(rec);
                const prods = resolveCatalogueProducts(rec);
                const prodCount = prods.length || rec.productCount || 0;
                const creatorEmail = getCreatorEmail(rec);
                const deckStats = rec.token ? sharedDecksMap[rec.token] : undefined;
                const hasActivity = Boolean(deckStats && deckStats.viewCount > 0);
                const isDownloadOpen = openDownloadId === rec.id;

                return (
                  <tr key={rec.id} style={tbodyRowStyle}>
                    {/* 1. Catalogue Details */}
                    <td style={tdStyle}>
                      <div
                        onClick={() =>
                          isDraft
                            ? navigate(`/admin/sourcewiz/edit-catalogue/${encodeURIComponent(rec.id)}`)
                            : handleOpenPreviewNewTab(rec)
                        }
                        style={{
                          fontSize: 15.5,
                          fontWeight: 600,
                          color: "#1A1A1A",
                          cursor: "pointer",
                          lineHeight: 1.35,
                        }}
                      >
                        {rec.catalogueName || "Untitled"}
                      </div>
                      <div style={{ fontSize: 13.5, color: "#666666", marginTop: 4 }}>
                        {prodCount} {prodCount === 1 ? "product" : "products"}
                      </div>
                      <div style={{ fontSize: 12, color: "#888888", marginTop: 5, lineHeight: 1.45, maxWidth: 260, wordBreak: "break-word" }}>
                        Generated by {creatorEmail} at{" "}
                        <strong style={{ color: "#666666", fontWeight: 700 }}>
                          {formatSourcewizTimestamp(rec.createdAt)}
                        </strong>
                      </div>
                    </td>

                    {/* 2. Status */}
                    <td style={tdStyle}>
                      {isDraft ? (
                        <span style={draftPillStyle}>DRAFT</span>
                      ) : (
                        <span style={activePillStyle}>ACTIVE</span>
                      )}
                    </td>

                    {/* 3. Buyer Details */}
                    <td style={tdStyle}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "#1A1A1A", lineHeight: 1.35 }}>
                        {rec.buyerCompany || "-"}
                      </div>
                      {rec.buyerEmail && (
                        <div style={{ fontSize: 13, color: "#71717a", marginTop: 4, maxWidth: 200, wordBreak: "break-word" }}>
                          {rec.buyerEmail}
                        </div>
                      )}
                    </td>

                    {/* 4. Buyer Activity */}
                    <td style={tdStyle}>
                      {hasActivity && deckStats ? (
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: "#111827" }}>
                            {deckStats.viewCount} {deckStats.viewCount === 1 ? "view" : "views"}
                          </div>
                          {deckStats.lastViewedAt && (
                            <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                              Last: {formatSourcewizTimestamp(deckStats.lastViewedAt)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: 14, color: "#374151", letterSpacing: "0.18em", fontWeight: 500 }}>
                          - - -
                        </span>
                      )}
                    </td>

                    {/* 5. Controls */}
                    <td style={{ ...tdStyle, textAlign: "right" }}>
                      {isDraft ? (
                        /* DRAFT ROW CONTROLS: Edit (Pencil) + Settings (Gear) */
                        <div style={{ display: "inline-flex", alignItems: "flex-start", gap: 8 }}>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/admin/sourcewiz/edit-catalogue/${encodeURIComponent(rec.id)}`)
                            }
                            style={iconSquareBtn}
                            title="Edit catalogue products"
                          >
                            <IconEditPencil />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setOpenDownloadId(null);
                              setSettingsRecordId(rec.id);
                            }}
                            style={iconSquareBtn}
                            title="Catalogue settings"
                          >
                            <IconSettingsGear />
                          </button>
                        </div>
                      ) : (
                        /* ACTIVE ROW CONTROLS: [Link Box + expiry caption] + [Preview] + [Edit] + [Download Cloud Popover] + [Settings Gear Drawer] */
                        <div style={{ display: "inline-flex", alignItems: "flex-start", gap: 8, flexWrap: "nowrap", justifyContent: "flex-end", whiteSpace: "nowrap" }}>
                          {/* Share URL pill + expiry caption underneath */}
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                            <button
                              type="button"
                              disabled={sharingId === rec.id}
                              onClick={() => handleCopyOrGenerateLink(rec)}
                              style={{
                                ...linkBoxBtn,
                                opacity: rec.linkDeactivated ? 0.55 : 1,
                                textDecoration: rec.linkDeactivated ? "line-through" : "none",
                              }}
                              title={
                                rec.linkDeactivated
                                  ? "Catalogue link is deactivated"
                                  : "Click to copy shareable buyer link"
                              }
                            >
                              {sharingId === rec.id
                                ? "Generating..."
                                : copiedId === rec.id
                                ? "Copied link!"
                                : formatTruncatedShareUrl(rec.token, rec.id)}
                            </button>
                            <span
                              style={{
                                fontSize: 10.5,
                                color: rec.linkDeactivated ? "#dc2626" : "#8c8c8c",
                                marginTop: 5,
                              }}
                            >
                              {formatExpiryLabel(rec)}
                            </span>
                          </div>

                          {/* Preview Button -> Opens New Tab (?type=PREVIEW) */}
                          <button
                            type="button"
                            onClick={() => handleOpenPreviewNewTab(rec)}
                            style={previewOutlineBtn}
                          >
                            Preview
                          </button>

                          {/* Edit Pencil Button */}
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/admin/sourcewiz/edit-catalogue/${encodeURIComponent(rec.id)}`)
                            }
                            style={iconSquareBtn}
                            title="Edit catalogue products"
                          >
                            <IconEditPencil />
                          </button>

                          {/* Cloud Download Button + Sourcewiz Caret Popover */}
                          <div style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenDownloadId(isDownloadOpen ? null : rec.id)
                              }
                              style={{
                                ...iconSquareBtn,
                                borderColor: isDownloadOpen ? "#0D7A6D" : "#D9D9D9",
                                borderWidth: isDownloadOpen ? 1.5 : 1,
                              }}
                              title="Download catalogue"
                            >
                              <IconCloudDownload active={isDownloadOpen} />
                            </button>

                            {isDownloadOpen && (
                              <div style={downloadPopoverWrap}>
                                {/* Upward pointing caret triangle */}
                                <div style={downloadPopoverCaret} />

                                {/* Option 1: Download PPT */}
                                <button
                                  type="button"
                                  disabled={downloadingPptId === rec.id}
                                  style={downloadPopoverItem}
                                  onClick={() => {
                                    setOpenDownloadId(null);
                                    handleDownloadPpt(rec);
                                  }}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                                    <IconPptBadge />
                                    <span>
                                      {downloadingPptId === rec.id ? "Generating..." : "Download PPT"}
                                    </span>
                                  </span>
                                  <IconDownloadArrow />
                                </button>

                                {/* Option 2: Download Excel */}
                                <button
                                  type="button"
                                  style={downloadPopoverItem}
                                  onClick={() => {
                                    setOpenDownloadId(null);
                                    handleDownloadExcel(rec);
                                  }}
                                >
                                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                                    <IconXlsBadge />
                                    <span>Download Excel</span>
                                  </span>
                                  <IconDownloadArrow />
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Settings Gear Button -> Opens Right Slide-Over Drawer */}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDownloadId(null);
                              setSettingsRecordId(rec.id);
                            }}
                            style={iconSquareBtn}
                            title="Catalogue settings"
                          >
                            <IconSettingsGear />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── RIGHT SLIDE-OVER DRAWER: CATALOGUE SETTINGS (Matches Sourcewiz 100%) ── */}
      {settingsRecord && (
        <div
          style={drawerBackdrop}
          onClick={() => setSettingsRecordId(null)}
        >
          <div
            style={drawerPanel}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div style={drawerHeader}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: "#111827" }}>
                Catalogue Settings
              </h2>
              <button
                type="button"
                onClick={() => setSettingsRecordId(null)}
                style={drawerCloseX}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {/* Drawer Options List */}
            <div style={drawerBody}>
              {(() => {
                const isDraft = isDraftRecord(settingsRecord);

                const activeOnlyItems = isDraft
                  ? []
                  : [
                      {
                        key: "create-quotation",
                        title: "Create Quotation",
                        description:
                          "You can maintain a list of all quotations generated against buyer",
                        icon: (hovered: boolean) => <IconSettingRupee hovered={hovered} />,
                        onClick: () => {
                          setSettingsRecordId(null);
                          navigate(
                            `/admin/sourcewiz/quotations?buyer=${encodeURIComponent(
                              settingsRecord.buyerCompany || ""
                            )}&catalogue=${encodeURIComponent(settingsRecord.catalogueName || "")}`
                          );
                        },
                      },
                      {
                        key: "deactivate-link",
                        title: settingsRecord.linkDeactivated
                          ? "Activate catalogue link"
                          : "Deactivate catalogue link",
                        description: settingsRecord.linkDeactivated
                          ? "Activate this link so the buyer can access the catalogue again"
                          : "Link will be deactivated and you can activate it again later",
                        icon: (hovered: boolean) => <IconSettingLinkChain hovered={hovered} />,
                        onClick: () => handleToggleDeactivateLink(settingsRecord),
                      },
                      {
                        key: "update-link-settings",
                        title: "Update link settings",
                        description: "Change settings for password security and expiry date",
                        icon: (hovered: boolean) => <IconSettingShield hovered={hovered} />,
                        onClick: () => openLinkSettingsModal(settingsRecord),
                      },
                    ];

                const commonItems = [
                  {
                    key: "copy-catalogue",
                    title: "Create a copy of this catalogue",
                    description: "A copy of this catalogue will be created with same products",
                    icon: (hovered: boolean) => <IconSettingCopy hovered={hovered} />,
                    onClick: () => handleDuplicate(settingsRecord),
                  },
                  {
                    key: "change-ppt-template",
                    title: "Change PPT template",
                    description: "Set the template of the PPT when buyer downloads from link",
                    icon: (hovered: boolean) => <IconSettingTemplate hovered={hovered} />,
                    onClick: () => openChangePptModal(settingsRecord),
                  },
                  {
                    key: "delete-catalogue",
                    title: "Delete this catalogue",
                    description:
                      "Permanently delete this catalogue. You cannot restore them later",
                    icon: (hovered: boolean) => <IconSettingTrash hovered={hovered} />,
                    onClick: () => handleDelete(settingsRecord),
                  },
                ];

                const allItems = [...activeOnlyItems, ...commonItems];

                return allItems.map((item, idx) => {
                  const isHovered = hoveredSettingKey === item.key;
                  return (
                    <div
                      key={item.key}
                      onMouseEnter={() => setHoveredSettingKey(item.key)}
                      onMouseLeave={() => setHoveredSettingKey(null)}
                      onClick={item.onClick}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 14,
                        padding: "18px 14px",
                        borderRadius: 6,
                        background: isHovered ? "#F2F6F4" : "#ffffff",
                        borderBottom:
                          idx < allItems.length - 1 ? "1px solid #F0F1EE" : "none",
                        cursor: "pointer",
                        transition: "background 0.14s ease",
                      }}
                    >
                      <div style={{ width: 22, paddingTop: 2, flexShrink: 0, display: "flex", justifyContent: "center" }}>
                        {item.icon(isHovered)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15.5, fontWeight: 600, color: "#111827", lineHeight: 1.35 }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: 13, color: "#6b7280", marginTop: 5, lineHeight: 1.45 }}>
                          {item.description}
                        </div>
                      </div>
                      <div style={{ paddingTop: 3, flexShrink: 0 }}>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke={isHovered ? "#0D7A6D" : "#4b5563"}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Sticky Bottom Centered Close Button */}
            <div style={drawerFooter}>
              <button
                type="button"
                onClick={() => setSettingsRecordId(null)}
                style={drawerCloseBtn}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: UPDATE LINK SETTINGS (Expiry Date & Password Security) ── */}
      {linkSettingsRec && (
        <div style={modalBackdrop} onClick={() => setLinkSettingsRec(null)}>
          <div style={modalBox} onClick={(e) => e.stopPropagation()}>
            <div style={modalHeader}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#111827" }}>
                Update link settings
              </h3>
              <button
                type="button"
                onClick={() => setLinkSettingsRec(null)}
                style={drawerCloseX}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveLinkSettings} style={{ padding: "20px 24px 24px" }}>
              <div style={{ marginBottom: 16 }}>
                <label style={modalFieldLabel}>Link Expiry Date</label>
                <input
                  type="date"
                  value={expiryInput}
                  onChange={(e) => setExpiryInput(e.target.value)}
                  style={modalInput}
                />
                <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
                  Leave blank for no expiry on link.
                </div>
              </div>

              <div style={{ marginBottom: 22 }}>
                <label style={modalFieldLabel}>Password Security (Optional)</label>
                <input
                  type="text"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  style={modalInput}
                />
                <div style={{ fontSize: 12, color: "#6b7280", marginTop: 4 }}>
                  Set a password required to open the buyer link, or leave empty for open access.
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setLinkSettingsRec(null)}
                  style={previewOutlineBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    ...previewOutlineBtn,
                    background: "#1B836B",
                    borderColor: "#1B836B",
                    color: "#ffffff",
                    fontWeight: 600,
                  }}
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CHANGE PPT TEMPLATE ── */}
      {pptTemplateRec && (
        <div style={modalBackdrop} onClick={() => setPptTemplateRec(null)}>
          <div style={{ ...modalBox, maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={modalHeader}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#111827" }}>
                Change PPT template
              </h3>
              <button
                type="button"
                onClick={() => setPptTemplateRec(null)}
                style={drawerCloseX}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSavePptTemplate} style={{ padding: "18px 24px 24px" }}>
              <div style={{ fontSize: 13.5, color: "#6b7280", marginBottom: 14 }}>
                Select the PPT template used when downloading this catalogue:
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 22 }}>
                {Object.values(DECK_THEMES).map((theme) => {
                  const selected = selectedThemeId === theme.id;
                  return (
                    <label
                      key={theme.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "12px 14px",
                        borderRadius: 8,
                        border: selected ? "1.5px solid #0D7A6D" : "1px solid #E5E7EB",
                        background: selected ? "#F2F6F4" : "#ffffff",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="radio"
                        name="pptTheme"
                        checked={selected}
                        onChange={() => setSelectedThemeId(theme.id)}
                        style={{ accentColor: "#0D7A6D" }}
                      />
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: theme.swatch.primary,
                          border: "1px solid rgba(0,0,0,0.12)",
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                          {theme.name}
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280" }}>{theme.tagline}</div>
                      </div>
                    </label>
                  );
                })}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setPptTemplateRec(null)}
                  style={previewOutlineBtn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    ...previewOutlineBtn,
                    background: "#1B836B",
                    borderColor: "#1B836B",
                    color: "#ffffff",
                    fontWeight: 600,
                  }}
                >
                  Apply Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Exact Sourcewiz Row & Drawer Icons ── */
function IconThinChevron() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#B0B5BD"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ pointerEvents: "none", flexShrink: 0, marginLeft: 6 }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconEditPencil() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path
        d="M16.862 3.487a2.1 2.1 0 0 1 2.97 2.97L8.5 17.79 4 19l1.21-4.5L16.862 3.487Z"
        fill="#4A4A4A"
      />
      <path d="M4 21h16" stroke="#4A4A4A" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function IconCloudDownload({ active }: { active?: boolean }) {
  const fill = active ? "#0D7A6D" : "#4A4A4A";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96Z"
        fill={fill}
      />
      <path
        d="M12 10v6m0 0-2.5-2.5M12 16l2.5-2.5"
        stroke="#ffffff"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconSettingsGear() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="#4A4A4A">
      <path d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z" />
    </svg>
  );
}

function IconPptBadge() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 2h9l5 5v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.2" />
      <rect x="3" y="11" width="14" height="8" rx="1.5" fill="#DC2626" />
      <text x="10" y="16.6" textAnchor="middle" fill="#ffffff" fontSize="5.4" fontWeight="700" fontFamily="sans-serif">
        PPT
      </text>
    </svg>
  );
}

function IconXlsBadge() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path d="M5 2h9l5 5v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Z" fill="#DCFCE7" stroke="#16A34A" strokeWidth="1.2" />
      <rect x="3" y="11" width="14" height="8" rx="1.5" fill="#16A34A" />
      <text x="10" y="16.6" textAnchor="middle" fill="#ffffff" fontSize="5.4" fontWeight="700" fontFamily="sans-serif">
        XLS
      </text>
    </svg>
  );
}

function IconDownloadArrow() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v13" />
      <path d="m7 12 5 5 5-5" />
    </svg>
  );
}

function IconSettingRupee({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 4h12" />
      <path d="M6 9h12" />
      <path d="M9.5 4c3 0 5.5 2 5.5 5s-2.5 5-5.5 5H6l8.5 7" />
    </svg>
  );
}

function IconSettingLinkChain({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 17H7A5 5 0 0 1 7 7h2" />
      <path d="M15 7h2a5 5 0 1 1 0 10h-2" />
      <line x1="8" y1="12" x2="16" y2="12" />
    </svg>
  );
}

function IconSettingShield({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <path
        d="M12 2.5 4.5 5.8v5.5c0 5.1 3.2 9.8 7.5 11.2 4.3-1.4 7.5-6.1 7.5-11.2V5.8L12 2.5Z"
        stroke={c}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 2.5v19.9c-4.3-1.4-7.5-6.1-7.5-11.1V5.8L12 2.5Z"
        fill={c}
      />
    </svg>
  );
}

function IconSettingCopy({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="7" width="11" height="13" rx="1.6" />
      <path d="M5 16V5.6A1.6 1.6 0 0 1 6.6 4H15" />
    </svg>
  );
}

function IconSettingTemplate({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill={c}>
      <rect x="3.5" y="3.5" width="7" height="17" rx="1.2" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.2" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="1.2" />
    </svg>
  );
}

function IconSettingTrash({ hovered }: { hovered: boolean }) {
  const c = hovered ? "#0D7A6D" : "#555555";
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill={c}>
      <path d="M6 7h12l-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7Zm3-4h6l1 2h4v2H4V5h4l1-2Z" />
    </svg>
  );
}

/* ── Styles Matching Sourcewiz All Catalogues Live UI ── */
const pageWrap: React.CSSProperties = {
  padding: "24px 40px 64px",
  maxWidth: 1440,
  margin: "0 auto",
  background: "#ffffff",
  minHeight: "100vh",
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  color: "#111827",
};

const toastStyle: React.CSSProperties = {
  position: "fixed",
  bottom: 24,
  right: 24,
  zIndex: 10000,
  background: "#1f2937",
  color: "#ffffff",
  padding: "10px 18px",
  borderRadius: 8,
  fontSize: 13.5,
  fontWeight: 600,
  display: "flex",
  alignItems: "center",
  gap: 8,
  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.22)",
};

const breadcrumbRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontSize: 13.5,
  marginBottom: 18,
};

const breadcrumbLink: React.CSSProperties = {
  color: "#8c8c8c",
  textDecoration: "none",
};

const titleRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: 20,
};

const pageHeading: React.CSSProperties = {
  margin: 0,
  fontSize: 26,
  fontWeight: 700,
  color: "#111827",
  letterSpacing: "-0.02em",
};

const totalCountText: React.CSSProperties = {
  fontSize: 17,
  fontWeight: 400,
  color: "#4b5563",
};

const filtersGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1.1fr 1.4fr 1.4fr 0.95fr 0.95fr 1fr",
  gap: 14,
  alignItems: "end",
  marginBottom: 16,
};

const filterLabel: React.CSSProperties = {
  display: "block",
  fontSize: 12.5,
  fontWeight: 400,
  color: "#6b7280",
  marginBottom: 5,
};

const searchInputWrap: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  height: 40,
  padding: "0 12px",
  border: "1px solid #D9D9D9",
  borderRadius: 4,
  background: "#ffffff",
};

const searchInputField: React.CSSProperties = {
  flex: 1,
  width: "100%",
  border: "none",
  outline: "none",
  fontSize: 14,
  color: "#111827",
  background: "transparent",
};

const selectBoxWrap: React.CSSProperties = {
  position: "relative",
  display: "flex",
  alignItems: "center",
  height: 40,
  padding: "0 11px",
  border: "1px solid #D9D9D9",
  borderRadius: 4,
  background: "#ffffff",
};

const filterSelectClean: React.CSSProperties = {
  flex: 1,
  width: "100%",
  minWidth: 0,
  height: "100%",
  border: "none",
  outline: "none",
  background: "transparent",
  fontSize: 14,
  fontWeight: 500,
  color: "#1A1A1A",
  cursor: "pointer",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const sortSelectWrap: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  height: 40,
  padding: "0 11px",
  border: "1.5px solid #262626",
  borderRadius: 4,
  background: "#ffffff",
};

const sortSelectInner: React.CSSProperties = {
  flex: 1,
  width: "100%",
  minWidth: 0,
  height: "100%",
  border: "none",
  outline: "none",
  background: "transparent",
  fontSize: 14,
  fontWeight: 500,
  color: "#1A1A1A",
  cursor: "pointer",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const subFilterRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 12,
  marginBottom: 18,
};

const tradeShowCheckboxLabel: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  fontSize: 13.5,
  color: "#111827",
  cursor: "pointer",
  userSelect: "none",
};

const tableStyle: React.CSSProperties = {
  width: "100%",
  borderCollapse: "collapse",
  minWidth: 940,
};

const theadRowStyle: React.CSSProperties = {
  background: "#EAEBE4",
};

const thStyle: React.CSSProperties = {
  padding: "15px 16px",
  textAlign: "left",
  fontSize: 13.5,
  fontWeight: 600,
  color: "#262626",
  whiteSpace: "nowrap",
};

const thInnerWithDivider: React.CSSProperties = {
  borderRight: "1px solid #D5D7CE",
  paddingRight: 12,
};

const tbodyRowStyle: React.CSSProperties = {
  background: "#ffffff",
  borderBottom: "1px solid #ECEEF0",
};

const tdStyle: React.CSSProperties = {
  padding: "22px 16px",
  verticalAlign: "middle",
};

const draftPillStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "6px 18px",
  borderRadius: 999,
  background: "#F9EFE0",
  color: "#B7791F",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.03em",
};

const activePillStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "6px 18px",
  borderRadius: 999,
  background: "#F1EEFC",
  color: "#6D4AFF",
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: "0.03em",
};

const linkBoxBtn: React.CSSProperties = {
  height: 38,
  padding: "0 16px",
  background: "#ffffff",
  border: "1px solid #D9D9D9",
  borderRadius: 6,
  fontSize: 13.5,
  fontWeight: 500,
  color: "#262626",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const previewOutlineBtn: React.CSSProperties = {
  height: 38,
  padding: "0 16px",
  background: "#ffffff",
  border: "1px solid #D9D9D9",
  borderRadius: 6,
  fontSize: 13.5,
  fontWeight: 500,
  color: "#262626",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const iconSquareBtn: React.CSSProperties = {
  width: 38,
  height: 38,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  background: "#ffffff",
  border: "1px solid #D9D9D9",
  borderRadius: 6,
  cursor: "pointer",
};

const downloadPopoverWrap: React.CSSProperties = {
  position: "absolute",
  top: "calc(100% + 10px)",
  right: -24,
  minWidth: 205,
  background: "#ffffff",
  border: "1px solid #ECEEE9",
  borderRadius: 8,
  boxShadow: "0 8px 26px rgba(0, 0, 0, 0.12)",
  padding: "6px 0",
  zIndex: 80,
};

const downloadPopoverCaret: React.CSSProperties = {
  position: "absolute",
  top: -6,
  right: 36,
  width: 11,
  height: 11,
  background: "#ffffff",
  borderTop: "1px solid #ECEEE9",
  borderLeft: "1px solid #ECEEE9",
  transform: "rotate(45deg)",
};

const downloadPopoverItem: React.CSSProperties = {
  width: "100%",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 14,
  padding: "11px 16px",
  background: "transparent",
  border: "none",
  fontSize: 13.5,
  fontWeight: 500,
  color: "#262626",
  cursor: "pointer",
  textAlign: "left",
};

/* ── Right Slide-Over Drawer Styles ── */
const drawerBackdrop: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0, 0, 0, 0.45)",
  zIndex: 1200,
  display: "flex",
  justifyContent: "flex-end",
};

const drawerPanel: React.CSSProperties = {
  width: 440,
  maxWidth: "94vw",
  height: "100vh",
  background: "#ffffff",
  display: "flex",
  flexDirection: "column",
  boxShadow: "-8px 0 32px rgba(0, 0, 0, 0.14)",
};

const drawerHeader: React.CSSProperties = {
  padding: "24px 28px 16px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const drawerCloseX: React.CSSProperties = {
  background: "none",
  border: "none",
  fontSize: 24,
  lineHeight: 1,
  color: "#6b7280",
  cursor: "pointer",
  padding: 4,
};

const drawerBody: React.CSSProperties = {
  flex: 1,
  overflowY: "auto",
  padding: "6px 20px 20px",
};

const drawerFooter: React.CSSProperties = {
  padding: "16px 28px 22px",
  borderTop: "1px solid #F0F1EE",
  display: "flex",
  justifyContent: "center",
};

const drawerCloseBtn: React.CSSProperties = {
  width: 196,
  height: 40,
  background: "#ffffff",
  border: "1px solid #D9D9D9",
  borderRadius: 6,
  fontSize: 14,
  fontWeight: 600,
  color: "#111827",
  cursor: "pointer",
};

/* ── Modal Styles ── */
const modalBackdrop: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(0, 0, 0, 0.45)",
  zIndex: 1300,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 20,
};

const modalBox: React.CSSProperties = {
  width: "100%",
  maxWidth: 440,
  background: "#ffffff",
  borderRadius: 10,
  boxShadow: "0 20px 50px rgba(0, 0, 0, 0.2)",
  overflow: "hidden",
};

const modalHeader: React.CSSProperties = {
  padding: "18px 24px",
  borderBottom: "1px solid #F0F1EE",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const modalFieldLabel: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "#111827",
  marginBottom: 6,
};

const modalInput: React.CSSProperties = {
  width: "100%",
  height: 40,
  padding: "0 12px",
  border: "1px solid #D9D9D9",
  borderRadius: 6,
  fontSize: 14,
  color: "#111827",
  outline: "none",
  boxSizing: "border-box",
};
