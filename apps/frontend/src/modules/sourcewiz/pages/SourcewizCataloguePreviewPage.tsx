import React, { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CatalogProductItem } from "../utils/pptxExport";
import { DEFAULT_SOURCEWIZ_PRODUCTS } from "./SourcewizProductsPage";
import { fetchCatalogueProductsFromDb } from "../api/catalogueProductsApi";
import { CatalogueRecord } from "./SourcewizCatalogueHistoryPage";
import SourcewizBuyerCatalogueView from "../components/SourcewizBuyerCatalogueView";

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
  const [enteredPasscode, setEnteredPasscode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [passcodeError, setPasscodeError] = useState("");

  useEffect(() => {
    try {
      const list: CatalogueRecord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      const found = Array.isArray(list)
        ? list.find((r) => r.id === id || r.token === id)
        : null;
      if (!found) return;
      setRecord(found);

      const populatePreviewProducts = (allProds: CatalogProductItem[]) => {
        const byId = new Map<string, CatalogProductItem>();
        const bySku = new Map<string, CatalogProductItem>();
        allProds.forEach((p) => {
          byId.set(String(p.id), p);
          if (p.sku) bySku.set(String(p.sku).toLowerCase(), p);
        });

        const resolved: CatalogProductItem[] = [];
        const seen = new Set<string>();

        (found.productIds || []).forEach((pid) => {
          const sum = found.productSummaries?.find((s) => s.id === pid);
          const full =
            byId.get(String(pid)) ||
            (sum?.sku ? bySku.get(String(sum.sku).toLowerCase()) : undefined);
          if (full && !seen.has(full.id)) {
            seen.add(full.id);
            resolved.push(full);
          } else if (sum && !seen.has(sum.id)) {
            seen.add(sum.id);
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
        });

        if (resolved.length === 0 && Array.isArray(found.productSummaries)) {
          found.productSummaries.forEach((sum) => {
            const full =
              byId.get(String(sum.id)) ||
              (sum.sku ? bySku.get(String(sum.sku).toLowerCase()) : undefined);
            if (full && !seen.has(full.id)) {
              seen.add(full.id);
              resolved.push(full);
            } else if (sum.id && !seen.has(sum.id)) {
              seen.add(sum.id);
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
          });
        }

        setProducts(resolved);
      };

      populatePreviewProducts(loadAllCatalogProducts());
      fetchCatalogueProductsFromDb(DEFAULT_SOURCEWIZ_PRODUCTS).then((dbProds) => {
        populatePreviewProducts(dbProds);
      });
    } catch {
      // ignore
    }
  }, [id]);

  if (!record) {
    return (
      <div
        style={{
          padding: 64,
          textAlign: "center",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          color: "#6b7280",
        }}
      >
        Catalogue not found.
      </div>
    );
  }

  if (!isPreviewMode && record.linkDeactivated) {
    return (
      <div
        style={{
          padding: 72,
          textAlign: "center",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          color: "#374151",
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
          Catalogue Link Deactivated
        </h2>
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
      <div
        style={{
          padding: 72,
          textAlign: "center",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          color: "#374151",
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
          Catalogue Link Expired
        </h2>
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
          fontFamily: "'DM Sans', 'Inter', sans-serif",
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
              height: 42,
              padding: "0 12px",
              border: "1px solid #D9D9D9",
              borderRadius: 6,
              fontSize: 14,
              marginBottom: 10,
              boxSizing: "border-box",
            }}
          />
          {passcodeError && (
            <div style={{ color: "#dc2626", fontSize: 12.5, marginBottom: 10 }}>
              {passcodeError}
            </div>
          )}
          <button
            type="submit"
            style={{
              width: "100%",
              height: 44,
              background: "#000000",
              color: "#ffffff",
              border: "none",
              borderRadius: 4,
              fontSize: 14,
              fontWeight: 700,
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
    <SourcewizBuyerCatalogueView
      catalogueKey={record.id}
      token={record.token}
      catalogueName={record.catalogueName || "Product Catalogue"}
      buyerCompany={record.buyerCompany || ""}
      buyerEmail={record.buyerEmail || ""}
      companyName="Laxmi Ideal Interiors"
      products={products}
      selectedAttributes={record.selectedAttributes}
      includePricing={true}
      isPreviewMode={isPreviewMode}
    />
  );
}
