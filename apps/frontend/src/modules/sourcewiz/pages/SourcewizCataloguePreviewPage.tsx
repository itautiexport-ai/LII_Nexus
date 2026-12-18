import { catalogueRecordsApi } from "../api/catalogueRecordsApi";
import React, { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CatalogProductItem } from "../utils/pptxExport";
import { catalogueProductsApi, catalogueError } from "../api/catalogueProductsApi";
import { getProductImageUrls } from "../utils/productImages";
import { CatalogueRecord } from "./SourcewizCatalogueHistoryPage";
import SourcewizBuyerCatalogueView from "../components/SourcewizBuyerCatalogueView";





export default function SourcewizCataloguePreviewPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const isPreviewMode = searchParams.get("type") === "PREVIEW";

  const [record, setRecord] = useState<CatalogueRecord | null>(null);
  const [products, setProducts] = useState<CatalogProductItem[]>([]);
  const [enteredPasscode, setEnteredPasscode] = useState("");
  const [unlockAttempt, setUnlockAttempt] = useState(0);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [passcodeError, setPasscodeError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        if (!id) throw new Error("Catalogue ID missing.");
        if (isPreviewMode) {
          const [rec, all] = await Promise.all([catalogueRecordsApi.get(id), catalogueProductsApi.list()]);
          if (cancelled) return;
          setRecord(rec);setProducts(all.filter(p => rec.productIds?.includes(p.id)));
        } else {
          const result = await catalogueRecordsApi.preview(id, enteredPasscode);
          if (cancelled) return;
          setRecord(result.record);setProducts(result.products);
        }
        setRequiresPasscode(false);setPasscodeError("");
      } catch (error: any) {
        if (!cancelled) { setRecord(null);setRequiresPasscode(error.response?.status === 401);setPasscodeError(catalogueError(error)); }
      } finally { if (!cancelled) setLoading(false); }
    };
    void load();return () => { cancelled = true; };
  }, [id, isPreviewMode, unlockAttempt]);

  if (loading) return <p role="status">Loading catalogue…</p>;

  if (requiresPasscode) {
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
            setUnlockAttempt(attempt => attempt + 1);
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
            Enter the password to view <strong>this catalogue</strong>.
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
  if (!record) {
    return (
      <div style={{ padding: 64, textAlign: "center", fontFamily: "'Inter', sans-serif", color: "#6b7280" }}>
        {passcodeError || "Catalogue not found."}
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


  return (
    <SourcewizBuyerCatalogueView
      catalogueKey={record.id}
      passcode={enteredPasscode}
      token={record.token}
      catalogueName={record.catalogueName || "Product Catalogue"}
      buyerCompany={record.buyerCompany || ""}
      buyerEmail={record.buyerEmail || ""}
      companyName="Laxmi Ideal Interiors"
      products={products}
      selectedAttributes={record.selectedAttributes}
      includePricing={record.fieldsConfig?.includePricing !== false}
      isPreviewMode={isPreviewMode}
    />
  );
}
