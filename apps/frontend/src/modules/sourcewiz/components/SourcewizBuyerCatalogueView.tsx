import axios from 'axios';
import {env} from '../../../config/env';
import {catalogueSettingsApi} from '../api/catalogueSettingsApi';
import React, { useEffect, useMemo, useRef, useState } from "react";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import { catalogueShareApi } from "../api/catalogueShareApi";
import { CatalogProductItem } from "../utils/pptxExport";
import { getCatalogueProductAttrValue } from "../utils/excelExport";

const FALLBACK_IMG =
  "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><text x="20" y="80">No image</text></svg>');

const CANONICAL_BUYER_DETAIL_ATTRS = [
  "Collection Name",
  "Color",
  "Production Technique",
  "Material",
  "Size (CM)",
  "Product Name",
  "Assembled/KD",
  "CBM",
  "Wood Finish",
  "Metal Finish",
  "MOQ",
  "20'ft",
  "Loadability (40'ft HC)",
  "40'ft GP",
  "Sampling Time",
  "Production Time",
  "Remarks",
];

function getProductImagesList(p: CatalogProductItem): string[] {
  const urls: string[] = [];
  const pushClean = (raw: any) => {
    const str =
      typeof raw === "string"
        ? raw.trim()
        : raw && typeof raw === "object"
        ? String(raw.previewUrl || raw.url || "").trim()
        : "";
    if (!str || str.startsWith("blob:")) return;
    const resolved = getAssetUrl(str);
    if (resolved && !urls.includes(resolved)) {
      urls.push(resolved);
    }
  };

  if (typeof p.image === "string" && p.image.trim()) {
    pushClean(p.image);
  }
  if (Array.isArray(p.images)) {
    p.images.forEach(pushClean);
  }
  if (urls.length === 0) {
    urls.push(FALLBACK_IMG);
  }
  return urls;
}

function getDisplaySku(p: CatalogProductItem): string {
  return String(p.sku || p.id || "ITEM").trim();
}

function getFormattedBuyerSize(raw: string): string {
  if (!raw) return "";
  // Normalize "55X40X60" -> "55 X 40 X 60" for clean Sourcewiz buyer readability if compact
  if (/^\d+(\.\d+)?[xX]\d+(\.\d+)?[xX]\d+(\.\d+)?$/.test(raw.trim())) {
    return raw
      .trim()
      .split(/[xX]/)
      .map((s) => s.trim())
      .join(" X ");
  }
  return raw;
}

/* ── Crisp Vector Icons Matching catalogue.sourcewiz.com ── */
function IconBookmark({
  filled = false,
  fillColor = "#0B7764",
  strokeColor = "#262626",
  withDot = false,
  size = 16,
}: {
  filled?: boolean;
  fillColor?: string;
  strokeColor?: string;
  withDot?: boolean;
  size?: number;
}) {
  return (
    <span style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={filled ? fillColor : "none"}
        stroke={filled ? fillColor : strokeColor}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      </svg>
      {withDot && (
        <span
          style={{
            position: "absolute",
            top: -2,
            right: -3,
            width: 7,
            height: 7,
            borderRadius: "50%",
            background: "#EF4444",
            border: "1.2px solid #FFFFFF",
          }}
        />
      )}
    </span>
  );
}

function IconQuoteDoc({ color = "#FFFFFF", size = 16 }: { color?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  );
}

function IconArrowLeft({ size = 18, color = "#111111" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function IconArrowRight({ size = 18, color = "#111111" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

export interface SourcewizBuyerCatalogueViewProps {
  catalogueKey: string;
  token?: string;
  passcode?: string;
  catalogueName: string;
  buyerCompany?: string;
  buyerEmail?: string;
  companyName?: string;
  products: CatalogProductItem[];
  selectedAttributes?: string[];
  includePricing?: boolean;
  isPreviewMode?: boolean;
}

export default function SourcewizBuyerCatalogueView({
  catalogueKey,
  token,
  passcode,
  catalogueName,
  buyerCompany = "",
  buyerEmail = "",
  companyName = "Laxmi Ideal Interiors",
  products,
  selectedAttributes,
  includePricing = true,
  isPreviewMode = false,
}: SourcewizBuyerCatalogueViewProps) {
  const shortlistStorageKey = `lii_buyer_shortlist_${catalogueKey}`;
  const shortlistNotesStorageKey = `lii_buyer_shortlist_notes_${catalogueKey}`;

  // Active sub-page: "grid" (Landing) | "detail" (Product Detail + View more products) | "shortlist" (My Shortlist)
  const [subView, setSubView] = useState<"grid" | "detail" | "shortlist">("grid");
  const [activeProductIdx, setActiveProductIdx] = useState<number>(0);

  // Company / Factory Hero Banner visibility
  const [showFactoryBanner, setShowFactoryBanner] = useState<boolean>(true);
  const [bannerImgFailed, setBannerImgFailed] = useState<boolean>(false);

  // Grid Card Hover State
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  // Shortlist IDs & Per-Product Customization Notes
  const [shortlistIds,setShortlistIds]=useState<string[]>([]);
  const [shortlistNotes,setShortlistNotes]=useState<Record<string,string>>({});
  const [shortlistReady,setShortlistReady]=useState(false);
  const shortlistQueue=useRef<Promise<any>>(Promise.resolve());
  const [dismissedShortlistCallout, setDismissedShortlistCallout] = useState<boolean>(false);

  // Shortlist Comment / Skip Modal ("Add anything about your favorite product")
  const [commentModalProductId, setCommentModalProductId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState<string>("");

  // Product Detail Image Carousel State (No hover zoom)
  const [activeImageIdx, setActiveImageIdx] = useState<number>(0);

  // Single-Product "Get quote for this product" Modal
  const [quoteModalProduct, setQuoteModalProduct] = useState<CatalogProductItem | null>(null);
  const [quoteEmail, setQuoteEmail] = useState<string>(buyerEmail || "");
  const [quoteRequirements, setQuoteRequirements] = useState<string>("");
  const [quoteSubmitting, setQuoteSubmitting] = useState<boolean>(false);

  // Bulk Shortlist "Get quote for all" Email Modal
  const [bulkQuoteEmailModal, setBulkQuoteEmailModal] = useState<boolean>(false);
  const [bulkEmailInput, setBulkEmailInput] = useState<string>(buyerEmail || "");

  // Toast Notification
  const [toastMsg, setToastMsg] = useState<string>("");
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3400);
  };

  const shortlistRequest=async(action:string,ids?:string[],notes?:Record<string,string>)=>{
   if(isPreviewMode){
    const key='shortlist-'+catalogueKey;
    if(action==='save'){await catalogueSettingsApi.save(key,{ids,notes});return {ids,notes};}
    return catalogueSettingsApi.get(key,{ids:[],notes:{}});
   }
   return (await axios.post(`${env.apiBaseUrl}/catalogue/buyer-shortlist`,{token,catalogueId:token?undefined:catalogueKey,action,ids,notes},{withCredentials:true,headers:passcode?{'X-Catalogue-Passcode':passcode}:{}})).data.data;
  };
  useEffect(()=>{
   let active=true;setShortlistReady(false);
   shortlistRequest('get').then(data=>{if(active){setShortlistIds(data.ids||[]);setShortlistNotes(data.notes||{});setShortlistReady(true);}}).catch(()=>{if(active)showToast('Could not load saved shortlist. Please reload.');});
   return()=>{active=false;};
  },[catalogueKey,token,passcode,isPreviewMode]);
  useEffect(()=>{
   if(!shortlistReady)return;
   const timer=setTimeout(()=>{shortlistQueue.current=shortlistQueue.current.then(()=>shortlistRequest('save',shortlistIds,shortlistNotes)).catch(()=>showToast('Shortlist could not be saved. Please retry.'));},150);
   return()=>clearTimeout(timer);
  },[shortlistIds,shortlistNotes,shortlistReady]);

  const toggleShortlist = (productId: string) => {
    if(!shortlistReady){showToast("Shortlist is still loading. Please retry.");return;}
    const alreadyShortlisted = shortlistIds.includes(productId);
    if (alreadyShortlisted) {
      setShortlistIds((prev) => prev.filter((id) => id !== productId));
    } else {
      setShortlistIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
      setDismissedShortlistCallout(false);
      setCommentDraft(shortlistNotes[productId] || "");
      setCommentModalProductId(productId);
    }
  };

  const handleSaveShortlistComment = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (commentModalProductId) {
      setShortlistNotes((prev) => ({
        ...prev,
        [commentModalProductId]: commentDraft.trim(),
      }));
    }
    setCommentModalProductId(null);
    setCommentDraft("");
  };

  const handleSkipShortlistComment = () => {
    setCommentModalProductId(null);
    setCommentDraft("");
  };

  const openProductDetail = (idx: number) => {
    const clamped = Math.max(0, Math.min(idx, Math.max(0, products.length - 1)));
    setActiveProductIdx(clamped);
    setActiveImageIdx(0);
    setSubView("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const activeProduct: CatalogProductItem | null = products[activeProductIdx] || products[0] || null;
  const activeProductGallery = useMemo(
    () => (activeProduct ? getProductImagesList(activeProduct) : [FALLBACK_IMG]),
    [activeProduct]
  );

  // "View more products" — up to 4 other products from this catalogue
  const viewMoreProducts = useMemo(() => {
    if (!activeProduct || products.length <= 1) return [];
    const others: Array<{ product: CatalogProductItem; originalIdx: number }> = [];
    // Start after activeProductIdx so cycling feels natural, wrapping around
    for (let offset = 1; offset < products.length && others.length < 4; offset++) {
      const idx = (activeProductIdx + offset) % products.length;
      others.push({ product: products[idx], originalIdx: idx });
    }
    return others;
  }, [products, activeProduct, activeProductIdx]);

  // Attributes to display in Product Detail right column
  const detailAttributePairs = useMemo(() => {
    if (!activeProduct) return [];
    const candidateAttrs =
      Array.isArray(selectedAttributes) && selectedAttributes.length > 0
        ? selectedAttributes.filter((a) => a !== "Selling Price" && a !== "Buyer session notes")
        : CANONICAL_BUYER_DETAIL_ATTRS;

    const pairs: Array<{ label: string; value: string }> = [];
    for (const attr of candidateAttrs) {
      let val = getCatalogueProductAttrValue(activeProduct, attr);
      if (attr === "Size (CM)") {
        val = getFormattedBuyerSize(val);
      }
      if (val && String(val).trim() !== "" && String(val).trim() !== "0") {
        pairs.push({ label: attr, value: String(val).trim() });
      }
    }
    return pairs;
  }, [activeProduct, selectedAttributes]);

  const activePriceInfo = useMemo(() => {
    if (!activeProduct || !includePricing) return null;
    if (
      Array.isArray(selectedAttributes) &&
      selectedAttributes.length > 0 &&
      !selectedAttributes.includes("Selling Price")
    ) {
      return null;
    }
    const fd = activeProduct.fullDetails || {};
    const num = Number(activeProduct.fobPriceUsd ?? fd.sellingPriceVal ?? 0);
    if (isNaN(num) || num <= 0) return null;
    const currencyCode = String(fd.sellingPriceCurrency || "USD").replace("$", "USD");
    const unitRaw = String(fd.sellingPriceUnit || "per-piece").toLowerCase();
    const unitLabel = unitRaw.startsWith("per") ? unitRaw : `per-${unitRaw}`;
    return {
      currencyCode,
      formattedAmount: num.toFixed(1),
      unitLabel,
    };
  }, [activeProduct, includePricing, selectedAttributes]);

  const shortlistedProducts = useMemo(
    () => products.filter((p) => shortlistIds.includes(p.id)),
    [products, shortlistIds]
  );

  // Submit single product quote request
  const handleSubmitSingleQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteModalProduct) return;
    if (!quoteEmail.trim()) {
      alert("Please enter your Email ID.");
      return;
    }
    setQuoteSubmitting(true);
    try {
      await catalogueShareApi.submitBuyerQuoteEnquiry({
        catalogueId:catalogueKey,
        passcode,
        token,
        catalogueName,
        buyerCompany,
        buyerEmail: quoteEmail.trim(),
        requirements: quoteRequirements.trim(),
        items: [quoteModalProduct],
      });
    } catch {
      showToast("Enquiry could not be saved. Please retry.");return;
    } finally {
      setQuoteSubmitting(false);
    }
    setQuoteModalProduct(null);
    setQuoteRequirements("");
    showToast("Quote enquiry sent successfully! Our team will get back to you shortly.");
  };

  // Submit bulk shortlist quote request
  const handleSubmitBulkShortlistQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkEmailInput.trim()) {
      alert("Please enter your Email ID.");
      return;
    }
    setQuoteSubmitting(true);
    try {
      const itemsWithNotes = shortlistedProducts.map((p) => ({
        ...p,
        note: shortlistNotes[p.id] || "",
      }));
      await catalogueShareApi.submitBuyerQuoteEnquiry({
        catalogueId:catalogueKey,
        passcode,
        token,
        catalogueName,
        buyerCompany,
        buyerEmail: bulkEmailInput.trim(),
        items: itemsWithNotes,
      });
    } catch {
      showToast("Enquiry could not be saved. Please retry.");return;
    } finally {
      setQuoteSubmitting(false);
    }
    setBulkQuoteEmailModal(false);
    showToast(`Enquiry sent for ${shortlistedProducts.length} shortlisted product(s)!`);
  };

  const renderMyShortlistHeaderButton = () => {
    const count = shortlistIds.length;
    return (
      <button
        type="button"
        onClick={() => {
          setSubView("shortlist");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          background: "transparent",
          border: "none",
          padding: "8px 4px",
          fontSize: 14,
          fontWeight: 500,
          color: "#262626",
          cursor: "pointer",
        }}
      >
        <IconBookmark filled={false} strokeColor="#374151" withDot={count > 0} size={16} />
        <span>My Shortlist{count > 0 ? ` (${count})` : ""}</span>
      </button>
    );
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        minHeight: "100vh",
        background: "#FFFFFF",
        color: "#262626",
        fontFamily:
          "'DM Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      {/* Responsive 4-Column Buyer Grid Styles */}
      <style>{`
        .sw-buyer-4col-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 20px;
        }
        @media (max-width: 1100px) {
          .sw-buyer-4col-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (max-width: 780px) {
          .sw-buyer-4col-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 500px) {
          .sw-buyer-4col-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 26,
            right: 26,
            zIndex: 9999,
            background: "#111111",
            color: "#FFFFFF",
            padding: "12px 20px",
            borderRadius: 6,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 12px 28px rgba(0,0,0,0.2)",
          }}
        >
          ✓ {toastMsg}
        </div>
      )}

      {/* =====================================================================
          STICKY TOP HEADER BAR
          - Landing & Shortlist View: [Logo + Laxmi Ideal Interiors] ... [My Shortlist]
          - Product Detail View:      [<- Back]                      ... [My Shortlist]
         ===================================================================== */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "#FFFFFF",
          borderBottom: "1px solid #EFEFEF",
        }}
      >
        <div
          style={{
            maxWidth: 1420,
            margin: "0 auto",
            padding: subView === "detail" ? "15px 32px" : "10px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          {subView === "detail" ? (
            <button
              type="button"
              onClick={() => {
                setSubView("grid");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                background: "transparent",
                border: "none",
                padding: 0,
                fontSize: 16,
                fontWeight: 500,
                color: "#111111",
                cursor: "pointer",
              }}
            >
              <IconArrowLeft size={18} color="#374151" />
              <span>Back</span>
            </button>
          ) : (
            <div
              onClick={() => setSubView("grid")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                cursor: "pointer",
              }}
            >
              <img
                src="/logo.jpg"
                alt={companyName}
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 5,
                  objectFit: "contain",
                  background: "#FFFFFF",
                }}
              />
              <span
                style={{
                  fontSize: 23,
                  fontWeight: 800,
                  color: "#18181B",
                  letterSpacing: "-0.02em",
                }}
              >
                {companyName}
              </span>
            </div>
          )}

          {renderMyShortlistHeaderButton()}
        </div>
      </header>

      {/* Optional Internal Seller Preview Warning Banner */}
      {isPreviewMode && (
        <div
          style={{
            maxWidth: 1420,
            margin: "14px auto 0",
            padding: "0 32px",
          }}
        >
          <div
            style={{
              background: "#FCE8E8",
              padding: "11px 18px",
              borderRadius: 4,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              fontSize: 14.5,
              color: "#111111",
            }}
          >
            <span style={{ color: "#EF4444", fontWeight: 700 }}>▲</span>
            <span>This is a preview of the catalogue. Do not share this link with the buyer.</span>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-VIEW 1: MAIN CATALOGUE LANDING VIEW (SCREENSHOTS 1 & 2)
         ===================================================================== */}
      {subView === "grid" && (
        <main
          style={{
            maxWidth: 1420,
            margin: "0 auto",
            padding: "22px 32px 72px",
          }}
        >
          {/* Catalogue Name & Product Count */}
          <div style={{ marginBottom: 18 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 19,
                fontWeight: 700,
                color: "#000000",
                letterSpacing: "-0.01em",
              }}
            >
              {catalogueName}
            </h1>
            <div style={{ fontSize: 14, color: "#4F5655", marginTop: 6 }}>
              {products.length} {products.length === 1 ? "Product" : "Products"}
            </div>
          </div>

          {/* Dismissible Company / Factory Profile Hero Banner */}
          {showFactoryBanner && (
            <div
              style={{
                position: "relative",
                borderRadius: 10,
                overflow: "hidden",
                marginBottom: 26,
                background: "#F4F5F4",
                border: "1px solid #EFEFEF",
              }}
            >
              {/* Top-Right Close (x) Button */}
              <button
                type="button"
                onClick={() => setShowFactoryBanner(false)}
                title="Close banner"
                style={{
                  position: "absolute",
                  top: 14,
                  right: 14,
                  zIndex: 5,
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  border: "none",
                  background: "rgba(255, 255, 255, 0.92)",
                  color: "#9CA3AF",
                  fontSize: 15,
                  lineHeight: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
                }}
              >
                ×
              </button>

              {!bannerImgFailed ? (
                <img
                  src="/images/laxmi-factory-banner.jpg"
                  alt="Laxmi Ideal Interiors Factory Profile"
                  onError={() => setBannerImgFailed(true)}
                  style={{
                    width: "100%",
                    height: "auto",
                    display: "block",
                  }}
                />
              ) : (
                <div
                  style={{
                    padding: "26px 32px",
                    display: "grid",
                    gridTemplateColumns: "2fr 1fr",
                    gap: 28,
                    alignItems: "center",
                  }}
                >
                  <div
                    style={{
                      background: "#FFFFFF",
                      borderRadius: 8,
                      padding: 12,
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: 10,
                    }}
                  >
                    {products.slice(0, 3).map((p, idx) => (
                      <img
                        key={p.id || idx}
                        src={getProductImagesList(p)[0]}
                        alt=""
                        style={{
                          width: "100%",
                          height: 190,
                          objectFit: "cover",
                          borderRadius: 4,
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ textAlign: "center" }}>
                    <div
                      style={{
                        fontFamily: "Georgia, 'Times New Roman', serif",
                        fontSize: 34,
                        fontWeight: 700,
                        color: "#111111",
                        borderBottom: "1px solid #52525B",
                        paddingBottom: 10,
                        marginBottom: 10,
                      }}
                    >
                      Laxmi Ideal
                    </div>
                    <div style={{ fontSize: 18, color: "#4B5563", fontWeight: 300 }}>
                      www.laxmiexport.com
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4-Column Product Grid */}
          <div className="sw-buyer-4col-grid">
            {products.map((prod, idx) => {
              const gallery = getProductImagesList(prod);
              const isHovered = hoveredCardId === prod.id;
              const isShortlisted = shortlistIds.includes(prod.id);
              // Always keep primary image on hover (no second image swap)
              const displayImg = gallery[0];

              return (
                <div
                  key={prod.id}
                  onClick={() => openProductDetail(idx)}
                  onMouseEnter={() => setHoveredCardId(prod.id)}
                  onMouseLeave={() =>
                    setHoveredCardId((prev) => (prev === prod.id ? null : prev))
                  }
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #EAEAEA",
                    borderRadius: 8,
                    overflow: "hidden",
                    cursor: "pointer",
                    transition: "box-shadow 0.18s ease, border-color 0.18s ease",
                    boxShadow: isHovered
                      ? "0 8px 24px rgba(0, 0, 0, 0.06)"
                      : "none",
                  }}
                >
                  {/* 4:3 Product Photo Well */}
                  <div
                    style={{
                      position: "relative",
                      width: "100%",
                      aspectRatio: "566 / 428",
                      background: "#FFFFFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                    }}
                  >
                    <img
                      src={displayImg}
                      alt={prod.name || getDisplaySku(prod)}
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                      }}
                      style={{
                        maxWidth: "100%",
                        maxHeight: "100%",
                        width: "auto",
                        height: "100%",
                        objectFit: "contain",
                        display: "block",
                      }}
                    />

                    {/* Shortlisted Corner Badge (visible when shortlisted & not hovered) */}
                    {isShortlisted && !isHovered && (
                      <div
                        style={{
                          position: "absolute",
                          top: 12,
                          right: 12,
                          width: 34,
                          height: 34,
                          borderRadius: "50%",
                          background: "#FFFFFF",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.14)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <IconBookmark filled fillColor="#0B7764" size={16} />
                      </div>
                    )}

                    {/* Hover Bottom Shortlist Action Strip */}
                    {isHovered && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleShortlist(prod.id);
                        }}
                        style={{
                          position: "absolute",
                          left: 0,
                          right: 0,
                          bottom: 0,
                          height: 40,
                          background: "rgba(255, 255, 255, 0.96)",
                          border: "none",
                          borderTop: "1px solid #F0F0F0",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 7,
                          fontSize: 13.5,
                          fontWeight: 600,
                          color: isShortlisted ? "#0B7764" : "#374151",
                          cursor: "pointer",
                        }}
                      >
                        <IconBookmark
                          filled={isShortlisted}
                          fillColor="#0B7764"
                          strokeColor="#374151"
                          size={15}
                        />
                        <span>{isShortlisted ? "Shortlisted" : "Shortlist"}</span>
                      </button>
                    )}
                  </div>

                  {/* Card Footer: "ID - 8707-London" + Hover "Get Quote" Button */}
                  <div
                    style={{
                      borderTop: "1px solid #F0F0F0",
                      padding: "13px 16px",
                      minHeight: 52,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      boxSizing: "border-box",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 700,
                        color: "rgba(0, 0, 0, 0.85)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      ID - {getDisplaySku(prod)}
                    </div>

                    {isHovered && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setQuoteModalProduct(prod);
                        }}
                        style={{
                          background: "#F0F8F6",
                          border: "1px solid #6DADA2",
                          color: "#0B7764",
                          borderRadius: 4,
                          padding: "4px 13px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        Get Quote
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* =====================================================================
          SUB-VIEW 2: PRODUCT DETAIL VIEW + "VIEW MORE PRODUCTS" (SCREENSHOTS 3 & 4)
         ===================================================================== */}
      {subView === "detail" && activeProduct && (
        <main
          style={{
            maxWidth: 1420,
            margin: "0 auto",
            padding: "18px 32px 84px",
          }}
        >
          {/* Breadcrumb: Catalogue / Product */}
          <nav
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13.5,
              marginBottom: 24,
            }}
          >
            <button
              type="button"
              onClick={() => setSubView("grid")}
              style={{
                background: "transparent",
                border: "none",
                padding: 0,
                color: "rgba(0, 0, 0, 0.45)",
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              Catalogue
            </button>
            <span style={{ color: "rgba(0, 0, 0, 0.35)" }}>/</span>
            <span style={{ color: "rgba(0, 0, 0, 0.85)", fontWeight: 500 }}>
              Product
            </span>
          </nav>

          {/* 2-Column Main Product Section (~60% Left Image Viewer / ~40% Right Details) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.45fr) minmax(320px, 1fr)",
              gap: 48,
              alignItems: "start",
            }}
          >
            {/* LEFT COLUMN: Image Carousel with Left/Right Gutter Arrows, Hover Zoom, Dots & Thumbnails */}
            <div>
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "0 56px",
                  minHeight: 490,
                }}
              >
                {/* Left Circular Arrow */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev > 0 ? prev - 1 : activeProductGallery.length - 1
                    )
                  }
                  aria-label="Previous image"
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    border: "none",
                    background: "#6E7372",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    opacity: activeProductGallery.length > 1 ? 0.92 : 0.45,
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                </button>

                {/* Main Image Container (Clean Static Display — No Hover Zoom) */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    maxWidth: 640,
                    height: 510,
                    background: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                  }}
                >
                  <img
                    src={activeProductGallery[activeImageIdx] || activeProductGallery[0]}
                    alt={activeProduct.name || getDisplaySku(activeProduct)}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                    }}
                    style={{
                      maxWidth: "100%",
                      maxHeight: "100%",
                      objectFit: "contain",
                    }}
                  />

                  {/* Bottom Overlaid Pagination Dots */}
                  {activeProductGallery.length > 1 && (
                    <div
                      style={{
                        position: "absolute",
                        bottom: 12,
                        left: "50%",
                        transform: "translateX(-50%)",
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        pointerEvents: "auto",
                      }}
                    >
                      {activeProductGallery.map((_, dotIdx) => (
                        <button
                          key={dotIdx}
                          type="button"
                          onClick={() => setActiveImageIdx(dotIdx)}
                          style={{
                            width: 8,
                            height: 8,
                            padding: 0,
                            borderRadius: "50%",
                            border: "none",
                            background: "#FFFFFF",
                            opacity: dotIdx === activeImageIdx ? 1 : 0.55,
                            boxShadow: "0 1px 4px rgba(0,0,0,0.75)",
                            cursor: "pointer",
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Right Circular Arrow */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveImageIdx((prev) =>
                      prev < activeProductGallery.length - 1 ? prev + 1 : 0
                    )
                  }
                  aria-label="Next image"
                  style={{
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 30,
                    height: 30,
                    borderRadius: "50%",
                    border: "none",
                    background: "#6E7372",
                    color: "#FFFFFF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    opacity: activeProductGallery.length > 1 ? 0.92 : 0.45,
                  }}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              </div>

              {/* Thumbnail Strip Below Main Photo */}
              {activeProductGallery.length > 1 && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 14,
                    paddingLeft: 56,
                    overflowX: "auto",
                  }}
                >
                  {activeProductGallery.map((thumbUrl, tIdx) => {
                    const selected = tIdx === activeImageIdx;
                    return (
                      <button
                        key={tIdx}
                        type="button"
                        onClick={() => setActiveImageIdx(tIdx)}
                        style={{
                          width: 96,
                          height: 68,
                          padding: 2,
                          borderRadius: 6,
                          border: selected ? "2.5px solid #333333" : "2.5px solid transparent",
                          background: "#FFFFFF",
                          cursor: "pointer",
                          overflow: "hidden",
                          flexShrink: 0,
                        }}
                      >
                        <img
                          src={thumbUrl}
                          alt=""
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Product Switcher, Price, Shortlist & Get Quote CTAs, Attributes */}
            <div>
              {/* 1. Prev / Next Product Switcher */}
              <div
                style={{
                  paddingBottom: 18,
                  borderBottom: "1px solid #F0F0F0",
                  marginBottom: 22,
                }}
              >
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
                    disabled={products.length <= 1}
                    onClick={() =>
                      openProductDetail(
                        activeProductIdx > 0 ? activeProductIdx - 1 : products.length - 1
                      )
                    }
                    title="Previous product"
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 4,
                      cursor: products.length > 1 ? "pointer" : "default",
                      opacity: products.length > 1 ? 0.75 : 0.3,
                    }}
                  >
                    <IconArrowLeft size={20} color="#4B5563" />
                  </button>

                  <div style={{ textAlign: "center" }}>
                    <div
                      style={{
                        fontSize: 19,
                        fontWeight: 700,
                        color: "#111111",
                      }}
                    >
                      ID: {getDisplaySku(activeProduct)}
                    </div>
                    <div
                      style={{
                        fontSize: 12.5,
                        color: "#6B7280",
                        marginTop: 4,
                      }}
                    >
                      Showing {activeProductIdx + 1} / {products.length} products
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={products.length <= 1}
                    onClick={() =>
                      openProductDetail(
                        activeProductIdx < products.length - 1 ? activeProductIdx + 1 : 0
                      )
                    }
                    title="Next product"
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 4,
                      cursor: products.length > 1 ? "pointer" : "default",
                      opacity: products.length > 1 ? 0.75 : 0.3,
                    }}
                  >
                    <IconArrowRight size={20} color="#4B5563" />
                  </button>
                </div>
              </div>

              {/* 2. Price Display (e.g. "USD 65.0 per-piece") */}
              {activePriceInfo && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 6,
                    marginBottom: 16,
                  }}
                >
                  <span
                    style={{
                      fontSize: 23,
                      fontWeight: 700,
                      color: "#111111",
                    }}
                  >
                    {activePriceInfo.currencyCode} {activePriceInfo.formattedAmount}
                  </span>
                  <span style={{ fontSize: 14, color: "#374151" }}>
                    {activePriceInfo.unitLabel}
                  </span>
                </div>
              )}

              {/* 3. Shortlist & Get quote Side-by-Side Buttons */}
              {(() => {
                const isShortlisted = shortlistIds.includes(activeProduct.id);
                return (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gap: 12,
                      marginBottom: 24,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleShortlist(activeProduct.id)}
                      style={{
                        height: 48,
                        borderRadius: 4,
                        border: isShortlisted ? "none" : "1px solid #4F5655",
                        background: isShortlisted ? "#E6F4BE" : "#FFFFFF",
                        color: "#4F5655",
                        fontSize: 14,
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        cursor: "pointer",
                        transition: "background 0.15s",
                      }}
                    >
                      <IconBookmark
                        filled={isShortlisted}
                        fillColor="#15803D"
                        strokeColor="#4F5655"
                        size={15}
                      />
                      <span>{isShortlisted ? "Shortlisted" : "Shortlist"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setQuoteModalProduct(activeProduct)}
                      style={{
                        height: 48,
                        borderRadius: 4,
                        border: "none",
                        background: "#000000",
                        color: "#FFFFFF",
                        fontSize: 14,
                        fontWeight: 700,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        cursor: "pointer",
                      }}
                    >
                      <IconQuoteDoc color="#FFFFFF" size={15} />
                      <span>Get quote</span>
                    </button>
                  </div>
                );
              })()}

              {/* Inline Favourites Enquiry Callout (appears when >=1 shortlisted) */}
              {shortlistIds.length > 0 && !dismissedShortlistCallout && (
                <div
                  style={{
                    position: "relative",
                    background: "#F5F6F7",
                    borderRadius: 6,
                    padding: "16px 18px",
                    marginBottom: 22,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <div style={{ maxWidth: 240 }}>
                    <div style={{ fontSize: 13.5, color: "#374151", lineHeight: 1.48 }}>
                      Send an enquiry to know more details about your favourites
                    </div>
                    <button
                      type="button"
                      onClick={() => setSubView("shortlist")}
                      style={{
                        marginTop: 10,
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        fontSize: 13.5,
                        fontWeight: 700,
                        color: "#111111",
                        cursor: "pointer",
                      }}
                    >
                      View details ›
                    </button>
                  </div>

                  {/* Envelope + Dotted Trail + Green Paper-Plane Illustration */}
                  <svg width="86" height="58" viewBox="0 0 86 58" fill="none" style={{ flexShrink: 0, marginTop: 8 }}>
                    <rect x="6" y="31" width="27" height="19" rx="1.5" fill="#BBD5CF" stroke="#262626" strokeWidth="1" />
                    <path d="M6 32L19.5 41.5L33 32" stroke="#262626" strokeWidth="1" fill="none" />
                    <path
                      d="M34 30C40 20 50 18 62 17"
                      stroke="#4B5563"
                      strokeWidth="1.1"
                      strokeDasharray="2.5 2.5"
                      fill="none"
                    />
                    <path d="M80 12L58 14L65 21L80 12Z" fill="#84CC16" stroke="#262626" strokeWidth="1" strokeLinejoin="round" />
                    <path d="M80 12L65 21L68 27L72 21L80 12Z" fill="#65A30D" stroke="#262626" strokeWidth="1" strokeLinejoin="round" />
                  </svg>

                  <button
                    type="button"
                    onClick={() => setDismissedShortlistCallout(true)}
                    title="Dismiss"
                    style={{
                      position: "absolute",
                      top: 10,
                      right: 10,
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      background: "#9CA3AF",
                      border: "none",
                      color: "#FFFFFF",
                      fontSize: 12,
                      lineHeight: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    ×
                  </button>
                </div>
              )}

              {/* 4. Attributes Stack */}
              <div
                style={{
                  borderTop: "1px solid #F0F0F0",
                  paddingTop: 22,
                  display: "flex",
                  flexDirection: "column",
                  gap: 20,
                }}
              >
                {detailAttributePairs.map((pair) => (
                  <div key={pair.label}>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: "#111111",
                        marginBottom: 5,
                      }}
                    >
                      {pair.label}
                    </div>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 400,
                        color: "#333333",
                        lineHeight: 1.5,
                      }}
                    >
                      {pair.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* =================================================================
              BOTTOM SECTION: "View more products" + "Explore all products"
              (EXACT MATCH TO SCREENSHOT 4)
             ================================================================= */}
          {viewMoreProducts.length > 0 && (
            <section
              style={{
                marginTop: 72,
              }}
            >
              <h2
                style={{
                  margin: "0 0 22px 0",
                  fontSize: 18,
                  fontWeight: 500,
                  color: "#1F2937",
                }}
              >
                View more products
              </h2>

              {/* 4-Card Row */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                  gap: 22,
                }}
              >
                {viewMoreProducts.map(({ product: moreProd, originalIdx }) => {
                  const thumb = getProductImagesList(moreProd)[0];
                  return (
                    <div
                      key={moreProd.id}
                      onClick={() => openProductDetail(originalIdx)}
                      style={{
                        background: "#FFFFFF",
                        border: "1px solid #F0F0F0",
                        borderRadius: 4,
                        overflow: "hidden",
                        cursor: "pointer",
                      }}
                    >
                      {/* Light-gray #F2F2F2 4:3 Image Well */}
                      <div
                        style={{
                          width: "100%",
                          aspectRatio: "296 / 224",
                          background: "#F2F2F2",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          overflow: "hidden",
                        }}
                      >
                        <img
                          src={thumb}
                          alt={moreProd.name || getDisplaySku(moreProd)}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG;
                          }}
                          style={{
                            maxWidth: "100%",
                            maxHeight: "100%",
                            height: "100%",
                            objectFit: "contain",
                            display: "block",
                          }}
                        />
                      </div>

                      {/* White Footer Bar with "ID: 8707-London" */}
                      <div
                        style={{
                          background: "#FFFFFF",
                          borderTop: "1px solid #F0F0F0",
                          padding: "13px 14px",
                          fontSize: 14,
                          fontWeight: 700,
                          color: "#18181B",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        ID: {getDisplaySku(moreProd)}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Centered "Explore all products" Button */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  marginTop: 34,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSubView("grid");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  style={{
                    width: 288,
                    height: 48,
                    background: "#FFFFFF",
                    border: "1px solid #D9D9D9",
                    borderRadius: 4,
                    color: "#374151",
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Explore all products
                </button>
              </div>
            </section>
          )}
        </main>
      )}

      {/* =====================================================================
          SUB-VIEW 3: "MY SHORTLIST" FULL PAGE
         ===================================================================== */}
      {subView === "shortlist" && (
        <main
          style={{
            maxWidth: 1420,
            margin: "0 auto",
            padding: "20px 32px 72px",
          }}
        >
          {/* Breadcrumb */}
          <nav
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13.5,
              marginBottom: 18,
            }}
          >
            <button
              type="button"
              onClick={() => setSubView("grid")}
              style={{
                background: "transparent",
                border: "none",
                padding: 0,
                color: "rgba(0, 0, 0, 0.45)",
                fontSize: 13.5,
                cursor: "pointer",
              }}
            >
              Catalogue
            </button>
            <span style={{ color: "rgba(0, 0, 0, 0.35)" }}>/</span>
            <span style={{ color: "rgba(0, 0, 0, 0.85)", fontWeight: 500 }}>
              My Shortlist
            </span>
          </nav>

          {/* Back Heading */}
          <button
            type="button"
            onClick={() => setSubView("grid")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              background: "transparent",
              border: "none",
              padding: 0,
              fontSize: 20,
              fontWeight: 700,
              color: "#111111",
              cursor: "pointer",
              marginBottom: 28,
            }}
          >
            <IconArrowLeft size={20} color="#111111" />
            <span>
              My shortlist
              {shortlistedProducts.length > 0
                ? ` ( ${shortlistedProducts.length} ${
                    shortlistedProducts.length === 1 ? "product" : "products"
                  } )`
                : ""}
            </span>
          </button>

          {shortlistedProducts.length === 0 ? (
            /* Empty Shortlist View */
            <div
              style={{
                padding: "72px 20px",
                textAlign: "center",
                maxWidth: 440,
                margin: "0 auto",
              }}
            >
              <div
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: "50%",
                  background: "#F4F5F6",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 20px",
                }}
              >
                <IconBookmark size={32} strokeColor="#9CA3AF" />
              </div>
              <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 700, color: "#111111" }}>
                You have no products shortlisted
              </h2>
              <p style={{ margin: "0 0 24px", fontSize: 14, color: "#6B7280" }}>
                Explore catalogue to shortlist products and send quotes
              </p>
              <button
                type="button"
                onClick={() => setSubView("grid")}
                style={{
                  height: 46,
                  padding: "0 28px",
                  background: "#000000",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: 4,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Explore all products
              </button>
            </div>
          ) : (
            /* Populated Shortlist 2-Column Split View */
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1.5fr) minmax(300px, 1fr)",
                gap: 36,
                alignItems: "start",
              }}
            >
              {/* Left: Shortlisted Product Cards + Special Request Inputs */}
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {shortlistedProducts.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "220px minmax(0, 1fr)",
                      gap: 20,
                      paddingBottom: 20,
                      borderBottom: "1px solid #F0F0F0",
                    }}
                  >
                    <div
                      onClick={() => {
                        const idx = products.findIndex((item) => item.id === p.id);
                        if (idx >= 0) openProductDetail(idx);
                      }}
                      style={{
                        background: "#F2F2F2",
                        aspectRatio: "4 / 3",
                        borderRadius: 4,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        overflow: "hidden",
                        cursor: "pointer",
                      }}
                    >
                      <img
                        src={getProductImagesList(p)[0]}
                        alt=""
                        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                      />
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginBottom: 12,
                        }}
                      >
                        <div style={{ fontSize: 16, fontWeight: 700, color: "#111111" }}>
                          ID: {getDisplaySku(p)}
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleShortlist(p.id)}
                          title="Remove from shortlist"
                          style={{
                            background: "transparent",
                            border: "none",
                            color: "#6B7280",
                            cursor: "pointer",
                            fontSize: 18,
                          }}
                        >
                          🗑
                        </button>
                      </div>

                      <textarea
                        rows={3}
                        placeholder="Any special request or customization"
                        value={shortlistNotes[p.id] || ""}
                        onChange={(e) =>
                          setShortlistNotes((prev) => ({
                            ...prev,
                            [p.id]: e.target.value,
                          }))
                        }
                        style={{
                          width: "100%",
                          border: "1px solid #D9D9D9",
                          borderRadius: 4,
                          padding: "10px 12px",
                          fontSize: 13.5,
                          fontFamily: "inherit",
                          resize: "vertical",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Right: Summary Request Quote Card */}
              <div
                style={{
                  background: "#F5F6F7",
                  borderRadius: 8,
                  padding: "26px 28px",
                }}
              >
                <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "#111111" }}>
                  Request quote for your shortlisted products
                </h3>
                <p style={{ margin: "0 0 22px", fontSize: 14, color: "#4B5563", lineHeight: 1.5 }}>
                  Enquiry will be sent for details of your shortlisted products
                </p>

                <button
                  type="button"
                  onClick={() => setBulkQuoteEmailModal(true)}
                  style={{
                    width: "100%",
                    height: 48,
                    background: "#000000",
                    color: "#FFFFFF",
                    border: "none",
                    borderRadius: 4,
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: "pointer",
                  }}
                >
                  <IconQuoteDoc color="#FFFFFF" size={16} />
                  <span>Get quote for all</span>
                </button>
              </div>
            </div>
          )}
        </main>
      )}

      {/* =====================================================================
          MODAL 1: "Get quote for this product"
         ===================================================================== */}
      {quoteModalProduct && (
        <div
          onClick={() => setQuoteModalProduct(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.45)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <form
            onSubmit={handleSubmitSingleQuote}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 540,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "26px 28px",
              position: "relative",
              boxShadow: "0 20px 48px rgba(0,0,0,0.2)",
            }}
          >
            <button
              type="button"
              onClick={() => setQuoteModalProduct(null)}
              style={{
                position: "absolute",
                top: 18,
                right: 20,
                background: "transparent",
                border: "none",
                fontSize: 22,
                color: "#9CA3AF",
                cursor: "pointer",
              }}
            >
              ×
            </button>

            <h3 style={{ margin: "0 0 22px", fontSize: 20, fontWeight: 700, color: "#111111" }}>
              Get quote for this product
            </h3>

            <div style={{ marginBottom: 18 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#111111",
                  marginBottom: 8,
                }}
              >
                <span style={{ color: "#EF4444" }}>* </span>Email id
              </label>
              <input
                type="email"
                required
                value={quoteEmail}
                onChange={(e) => setQuoteEmail(e.target.value)}
                style={{
                  width: "100%",
                  height: 42,
                  border: "1px solid #D9D9D9",
                  borderRadius: 4,
                  padding: "0 12px",
                  fontSize: 14,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 14,
                  fontWeight: 500,
                  color: "#111111",
                  marginBottom: 8,
                }}
              >
                Add your requirements
              </label>
              <textarea
                rows={4}
                value={quoteRequirements}
                onChange={(e) => setQuoteRequirements(e.target.value)}
                style={{
                  width: "100%",
                  border: "1px solid #D9D9D9",
                  borderRadius: 4,
                  padding: "10px 12px",
                  fontSize: 14,
                  fontFamily: "inherit",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <button
                type="button"
                onClick={() => setQuoteModalProduct(null)}
                style={{
                  height: 48,
                  background: "#FFFFFF",
                  border: "1px solid #D9D9D9",
                  borderRadius: 4,
                  color: "#4F5655",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quoteSubmitting}
                style={{
                  height: 48,
                  background: "#000000",
                  border: "none",
                  borderRadius: 4,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: quoteSubmitting ? "wait" : "pointer",
                }}
              >
                {quoteSubmitting ? "Submitting..." : "Submit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: "Get quote for all" EMAIL CONFIRMATION MODAL
         ===================================================================== */}
      {bulkQuoteEmailModal && (
        <div
          onClick={() => setBulkQuoteEmailModal(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.45)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <form
            onSubmit={handleSubmitBulkShortlistQuote}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#FFFFFF",
              borderRadius: 8,
              padding: "26px 28px",
              boxShadow: "0 20px 48px rgba(0,0,0,0.2)",
            }}
          >
            <h3 style={{ margin: "0 0 16px", fontSize: 18, fontWeight: 700, color: "#111111" }}>
              We need your email id to send this query
            </h3>

            <div style={{ marginBottom: 22 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 13.5,
                  fontWeight: 500,
                  color: "#374151",
                  marginBottom: 8,
                }}
              >
                Enter email ID
              </label>
              <input
                type="email"
                required
                placeholder="john@doe.com"
                value={bulkEmailInput}
                onChange={(e) => setBulkEmailInput(e.target.value)}
                style={{
                  width: "100%",
                  height: 42,
                  border: "1px solid #D9D9D9",
                  borderRadius: 4,
                  padding: "0 12px",
                  fontSize: 14,
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <button
                type="button"
                onClick={() => setBulkQuoteEmailModal(false)}
                style={{
                  height: 46,
                  background: "#FFFFFF",
                  border: "1px solid #D9D9D9",
                  borderRadius: 4,
                  color: "#4F5655",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Go Back
              </button>
              <button
                type="submit"
                disabled={quoteSubmitting}
                style={{
                  height: 46,
                  background: "#000000",
                  border: "none",
                  borderRadius: 4,
                  color: "#FFFFFF",
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: quoteSubmitting ? "wait" : "pointer",
                }}
              >
                {quoteSubmitting ? "Sending..." : "Confirm"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: SHORTLIST COMMENT / SKIP MODAL
          ("Add anything about your favorite product" — Exact Match to Screenshot 1)
         ===================================================================== */}
      {commentModalProductId && (
        <div
          onClick={handleSkipShortlistComment}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0, 0, 0, 0.45)",
            zIndex: 1050,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <form
            onSubmit={handleSaveShortlistComment}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#FFFFFF",
              borderRadius: 6,
              padding: "30px 30px 28px",
              position: "relative",
              boxShadow: "0 20px 48px rgba(0, 0, 0, 0.22)",
            }}
          >
            {/* Top-right Close × */}
            <button
              type="button"
              onClick={handleSkipShortlistComment}
              aria-label="Close"
              style={{
                position: "absolute",
                top: 16,
                right: 18,
                background: "transparent",
                border: "none",
                fontSize: 21,
                color: "#9CA3AF",
                cursor: "pointer",
                lineHeight: 1,
              }}
            >
              ×
            </button>

            <h3
              style={{
                margin: "0 0 6px 0",
                fontSize: 18.5,
                fontWeight: 700,
                color: "#1F2937",
                letterSpacing: "-0.01em",
              }}
            >
              Add anything about your favorite product
            </h3>

            <p
              style={{
                margin: "0 0 22px 0",
                fontSize: 13.5,
                color: "#6B7280",
              }}
            >
              This will help us respond to you faster
            </p>

            <div style={{ marginBottom: 24 }}>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#1F2937",
                  marginBottom: 10,
                }}
              >
                Add any comments
              </label>
              <textarea
                rows={4}
                autoFocus
                placeholder="Any special request or customization"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                style={{
                  width: "100%",
                  border: "1px solid #E5E7EB",
                  borderRadius: 4,
                  padding: "11px 13px",
                  fontSize: 13.5,
                  color: "#111827",
                  fontFamily: "inherit",
                  resize: "vertical",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            {/* Footer Actions: Skip for now | Submit */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <button
                type="button"
                onClick={handleSkipShortlistComment}
                style={{
                  height: 44,
                  background: "#FFFFFF",
                  border: "1px solid #E5E7EB",
                  borderRadius: 4,
                  color: "#374151",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Skip for now
              </button>

              <button
                type="submit"
                style={{
                  height: 44,
                  background: "#000000",
                  border: "none",
                  borderRadius: 4,
                  color: "#FFFFFF",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
