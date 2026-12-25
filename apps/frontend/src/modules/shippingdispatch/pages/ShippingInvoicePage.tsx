import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Buyer, masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface InvoiceFormatRow {
  id: string;
  formatName: string;
  buyerName?: string | null;
  fileName: string;
  createdAt?: string;
}

const LII_FORMAT_VALUE = "__LII_FORMAT__";

export default function ShippingInvoicePage() {
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [buyersLoading, setBuyersLoading] = useState<boolean>(true);
  const [invoiceFormat, setInvoiceFormat] = useState<string>("");
  const [formats, setFormats] = useState<InvoiceFormatRow[]>([]);
  const [selectError, setSelectError] = useState<string>("");
  const navigate = useNavigate();

  useEffect(() => {
    axiosInstance
      .get("/catalogue/invoice-formats")
      .then((res) => setFormats(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch(() => setFormats([]));
  }, []);

  const handleSelect = (value: string) => {
    setInvoiceFormat(value);
    setSelectError("");
    if (!value) return;
    const targetBuyer = value === LII_FORMAT_VALUE ? "LII Format" : value;
    // Latest uploaded format for this buyer (formats are sorted newest first)
    const match = formats.find(
      (f) => String(f.buyerName || "").trim().toLowerCase() === targetBuyer.toLowerCase()
    );
    if (!match) {
      setSelectError(`No invoice format uploaded for "${targetBuyer}" yet.`);
      return;
    }
    if (!/\.xlsx?m?$/i.test(match.fileName) || /\.xls$/i.test(match.fileName)) {
      setSelectError(
        `The format "${match.formatName}" is not an .xlsx file. Upload it as Excel (.xlsx) in Masters to create invoices from it.`
      );
      return;
    }
    navigate(
      `/admin/shipping-dispatch/documentation/invoice/new?formatId=${encodeURIComponent(match.id)}&buyer=${encodeURIComponent(targetBuyer)}`
    );
  };

  useEffect(() => {
    let mounted = true;
    masterDataApi
      .getBuyers()
      .then((list) => {
        if (mounted) setBuyers(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (mounted) setBuyers([]);
      })
      .finally(() => {
        if (mounted) setBuyersLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Original buyer names only (Masters -> Buyers "name"), unique & sorted
  const buyerNameOptions = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    buyers.forEach((b) => {
      const n = String(b.name || "").trim();
      if (!n) return;
      const key = n.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      names.push(n);
    });
    return names.sort((a, b) => a.localeCompare(b));
  }, [buyers]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "28px 40px 60px",
        maxWidth: 1240,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <div style={{ fontSize: 13, color: "#64748B", marginBottom: 8 }}>
        Shipping &amp; Dispatch <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
        <Link to="/admin/shipping-dispatch/documentation" style={{ color: "#64748B", textDecoration: "none" }}>
          Documentation
        </Link>
        <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
        <span style={{ color: "#0F172A", fontWeight: 500 }}>Invoice</span>
      </div>
      <h1 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
        Commercial Invoice
      </h1>
      <p style={{ color: "#64748B", fontSize: 14.5, margin: "0 0 26px" }}>
        Select a buyer or the LII Format to prepare the invoice.
      </p>
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "20px 22px",
            maxWidth: 520,
            boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
          }}
        >
          <label
            htmlFor="invoice-format-select"
            style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 8 }}
          >
            Select Buyer / Format
          </label>
          <div style={{ position: "relative" }}>
            <select
              id="invoice-format-select"
              data-no-enhance="true"
              value={invoiceFormat}
              onChange={(e) => handleSelect(e.target.value)}
              style={{
                width: "100%",
                height: 44,
                padding: "0 40px 0 14px",
                border: "1px solid #CBD5E1",
                borderRadius: 8,
                background: "#FFFFFF",
                fontSize: 14,
                color: invoiceFormat ? "#0F172A" : "#94A3B8",
                appearance: "none",
                WebkitAppearance: "none",
                cursor: "pointer",
                outline: "none",
              }}
            >
              <option value="" disabled>
                {buyersLoading ? "Loading buyers..." : "Select buyer or LII Format"}
              </option>
              <option value={LII_FORMAT_VALUE} style={{ color: "#0F172A" }}>
                LII Format
              </option>
              {buyerNameOptions.length > 0 && (
                <optgroup label="Buyers">
                  {buyerNameOptions.map((name) => (
                    <option key={name} value={name} style={{ color: "#0F172A" }}>
                      {name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#64748B"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
          {!buyersLoading && buyerNameOptions.length === 0 && (
            <div style={{ fontSize: 12.5, color: "#B45309", marginTop: 8 }}>
              No buyers found in Masters. Add buyers in Masters → Buyers.
            </div>
          )}
          {selectError && (
            <div
              style={{
                marginTop: 10,
                padding: "10px 12px",
                borderRadius: 8,
                background: "#FFFBEB",
                border: "1px solid #FDE68A",
                color: "#92400E",
                fontSize: 13,
              }}
            >
              {selectError}{" "}
              <Link
                to="/admin/master-data/shipping-dispatch/invoice-formats"
                style={{ color: "#4338CA", fontWeight: 600, textDecoration: "none" }}
              >
                Upload format →
              </Link>
            </div>
          )}
        </div>
    </div>
  );
}
