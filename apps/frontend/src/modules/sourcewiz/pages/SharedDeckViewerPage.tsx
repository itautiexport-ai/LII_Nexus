import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { catalogueShareApi, SharedDeckData } from "../api/catalogueShareApi";
import SourcewizBuyerCatalogueView from "../components/SourcewizBuyerCatalogueView";
import type { CatalogueRecord } from "./SourcewizCatalogueHistoryPage";

const STORAGE_KEY = "lii_created_catalogues";

export default function SharedDeckViewerPage() {
  const { token } = useParams<{ token: string }>();
  const [deck, setDeck] = useState<SharedDeckData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [enteredPasscode, setEnteredPasscode] = useState<string>("");
  const [unlocked, setUnlocked] = useState<boolean>(false);
  const [passcodeError, setPasscodeError] = useState<string>("");
  const hasTrackedView = useRef<boolean>(false);

  const localMatchingRecord: CatalogueRecord | null = useMemo(() => {
    if (!token) return null;
    try {
      const list: CatalogueRecord[] = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (Array.isArray(list)) {
        return list.find((r) => r.token === token || r.id === token) || null;
      }
    } catch {
      // ignore
    }
    return null;
  }, [token]);

  useEffect(() => {
    if (!token) {
      setError("Invalid catalogue link.");
      setLoading(false);
      return;
    }

    async function loadDeck() {
      try {
        setLoading(true);
        const data = await catalogueShareApi.getSharedDeckByToken(token!);
        setDeck(data);

        if (!hasTrackedView.current) {
          hasTrackedView.current = true;
          catalogueShareApi.recordDeckView(token!).catch(() => {});
        }
      } catch (err: any) {
        console.error("Failed to load shared catalogue:", err);
        setError(
          err.response?.data?.error?.message ||
            "Catalogue not found or link has expired."
        );
      } finally {
        setLoading(false);
      }
    }

    loadDeck();
  }, [token]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FFFFFF",
          color: "#262626",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
        }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            border: "3px solid #E5E7EB",
            borderTopColor: "#1E7A68",
            borderRadius: "50%",
            animation: "swSpin 0.75s linear infinite",
          }}
        />
        <p style={{ marginTop: 16, fontSize: 14.5, color: "#6B7280", fontWeight: 500 }}>
          Loading catalogue...
        </p>
        <style>{`@keyframes swSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (localMatchingRecord?.linkDeactivated) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FFFFFF",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          padding: 24,
          textAlign: "center",
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          Catalogue Link Deactivated
        </h2>
        <p style={{ color: "#6B7280", fontSize: 14, maxWidth: 420 }}>
          This catalogue link is currently inactive. Please contact Laxmi Ideal Interiors for an updated link.
        </p>
      </div>
    );
  }

  if (
    localMatchingRecord?.linkExpiryDate &&
    new Date(localMatchingRecord.linkExpiryDate + "T23:59:59").getTime() < Date.now()
  ) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FFFFFF",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          padding: 24,
          textAlign: "center",
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "#111827", marginBottom: 8 }}>
          Catalogue Link Expired
        </h2>
        <p style={{ color: "#6B7280", fontSize: 14, maxWidth: 420 }}>
          This catalogue link expired on {localMatchingRecord.linkExpiryDate}. Please request an updated link.
        </p>
      </div>
    );
  }

  if (localMatchingRecord?.linkPasscode && !unlocked) {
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
            if (enteredPasscode.trim() === localMatchingRecord.linkPasscode) {
              setUnlocked(true);
              setPasscodeError("");
            } else {
              setPasscodeError("Incorrect password. Please try again.");
            }
          }}
          style={{
            width: "100%",
            maxWidth: 380,
            background: "#FFFFFF",
            border: "1px solid #ECEEE9",
            borderRadius: 10,
            padding: "28px 26px",
            boxShadow: "0 10px 30px rgba(0,0,0,0.06)",
          }}
        >
          <h2 style={{ margin: "0 0 6px", fontSize: 19, fontWeight: 700, color: "#111827" }}>
            Password Protected Catalogue
          </h2>
          <p style={{ margin: "0 0 18px", fontSize: 13.5, color: "#6B7280" }}>
            Enter the password to view <strong>{deck?.title || localMatchingRecord.catalogueName}</strong>.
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
            <div style={{ color: "#DC2626", fontSize: 12.5, marginBottom: 10 }}>
              {passcodeError}
            </div>
          )}
          <button
            type="submit"
            style={{
              width: "100%",
              height: 44,
              background: "#000000",
              color: "#FFFFFF",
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

  if (error || !deck) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FFFFFF",
          color: "#111827",
          fontFamily: "'DM Sans', 'Inter', sans-serif",
          padding: 24,
          textAlign: "center",
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
          Catalogue Not Available
        </h2>
        <p style={{ color: "#6B7280", maxWidth: 440, fontSize: 14, lineHeight: 1.6, marginBottom: 22 }}>
          {error || "This shared catalogue link is invalid or may have expired."}
        </p>
        <Link
          to="/login"
          style={{
            padding: "11px 24px",
            background: "#000000",
            color: "#FFFFFF",
            borderRadius: 4,
            textDecoration: "none",
            fontSize: 14,
            fontWeight: 700,
          }}
        >
          Go to Home
        </Link>
      </div>
    );
  }

  const deckSelectedAttrs: string[] | undefined =
    Array.isArray((deck.fieldsConfig as any)?.selectedAttributes) &&
    (deck.fieldsConfig as any).selectedAttributes.length > 0
      ? (deck.fieldsConfig as any).selectedAttributes
      : localMatchingRecord?.selectedAttributes;

  return (
    <SourcewizBuyerCatalogueView
      catalogueKey={deck.token || deck.id}
      token={deck.token}
      catalogueName={deck.title || "Product Catalogue"}
      buyerCompany={deck.customerName || localMatchingRecord?.buyerCompany || ""}
      buyerEmail={localMatchingRecord?.buyerEmail || ""}
      companyName="Laxmi Ideal Interiors"
      products={deck.products || []}
      selectedAttributes={deckSelectedAttrs}
      includePricing={deck.includePricing !== false}
      isPreviewMode={false}
    />
  );
}
