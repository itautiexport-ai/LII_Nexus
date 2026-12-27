import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { masterDataApi, BuyerPayload } from "../../admin/masterdata/api/masterDataApi";
import { axiosInstance } from "../../../services/api/axiosInstance";

const COUNTRY_OPTIONS = [
  "Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Argentina", "Armenia",
  "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados",
  "Belarus", "Belgium", "Belize", "Bhutan", "Bolivia", "Bosnia and Herzegovina",
  "Botswana", "Brazil", "Brunei", "Bulgaria", "Cambodia", "Cameroon", "Canada",
  "Chile", "China", "Colombia", "Costa Rica", "Croatia", "Cuba", "Cyprus",
  "Czech Republic", "Denmark", "Dominican Republic", "Ecuador", "Egypt", "El Salvador",
  "Estonia", "Ethiopia", "Fiji", "Finland", "France", "Georgia", "Germany", "Ghana",
  "Greece", "Guatemala", "Honduras", "Hong Kong", "Hungary", "Iceland", "India",
  "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan",
  "Jordan", "Kazakhstan", "Kenya", "Kuwait", "Latvia", "Lebanon", "Lithuania",
  "Luxembourg", "Malaysia", "Maldives", "Malta", "Mauritius", "Mexico", "Monaco",
  "Mongolia", "Montenegro", "Morocco", "Myanmar", "Namibia", "Nepal", "Netherlands",
  "New Zealand", "Nigeria", "North Macedonia", "Norway", "Oman", "Pakistan", "Panama",
  "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia",
  "Rwanda", "Saudi Arabia", "Senegal", "Serbia", "Singapore", "Slovakia", "Slovenia",
  "South Africa", "South Korea", "Spain", "Sri Lanka", "Sweden", "Switzerland",
  "Taiwan", "Tanzania", "Thailand", "Tunisia", "Turkey", "UAE", "Uganda", "UK",
  "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay",
  "USA", "Uzbekistan", "Venezuela", "Vietnam", "Zambia", "Zimbabwe",
];

const BUYER_TYPE_OPTIONS = [
  "Export",
  "Domestic",
  "Retail",
  "Wholesale",
  "OEM",
  "Distributor",
  "E-Commerce",
  "Trading",
  "Buying House",
  "Other",
];

const CURRENCY_OPTIONS = [
  "USD",
  "EUR",
  "GBP",
  "INR",
  "AUD",
  "CAD",
  "AED",
  "CHF",
  "JPY",
  "CNY",
  "SGD",
];

const PAYMENT_TERMS_SUGGESTIONS = [
  "100% Advance",
  "30% Advance / 70% Against BL",
  "LC at Sight",
  "30 Days TT",
  "45 Days TT",
  "60 Days TT",
  "90 Days TT",
  "CAD (Cash Against Documents)",
  "DP at Sight",
  "DA 30 Days",
  "DA 60 Days",
];

interface BuyerFormState {
  name: string;
  buyer_code: string;
  alias_name: string;
  buyer_type: string;
  currency: string;
  payment_terms: string;
  dc: string;
  contact_person: string;
  country: string;
  state: string;
  mobile_number: string;
  buyer_email: string;
  shipping_email: string;
  address: string;
  pan_number: string;
  gst_number: string;
  aadhar_number: string;
  bank_account_number: string;
  bank_name: string;
  account_holder_name: string;
  branch_name: string;
  ifsc_swift_code: string;
  iban_routing_no: string;
  bank_address: string;
}

const INITIAL_FORM: BuyerFormState = {
  name: "",
  buyer_code: "",
  alias_name: "",
  buyer_type: "",
  currency: "",
  payment_terms: "",
  dc: "",
  contact_person: "",
  country: "",
  state: "",
  mobile_number: "",
  buyer_email: "",
  shipping_email: "",
  address: "",
  pan_number: "",
  gst_number: "",
  aadhar_number: "",
  bank_account_number: "",
  bank_name: "",
  account_holder_name: "",
  branch_name: "",
  ifsc_swift_code: "",
  iban_routing_no: "",
  bank_address: "",
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 6,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  fontSize: 13,
  color: "#0f172a",
  background: "#ffffff",
  outline: "none",
  boxSizing: "border-box",
};

const sectionCardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  padding: "20px 24px",
  marginBottom: 20,
  boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
};

const sectionHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  marginBottom: 18,
  paddingBottom: 12,
  borderBottom: "1px solid #f1f5f9",
};

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
  gap: 16,
};

export default function AddBuyerPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();

  const [form, setForm] = useState<BuyerFormState>(INITIAL_FORM);
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportList = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    const formData = new FormData();
    formData.append("file", file);
    try {
      setImporting(true);
      const res = await axiosInstance.post("/buyers/import", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const count = res.data?.count || 0;
      setSuccess(`${count} buyer${count === 1 ? "" : "s"} imported successfully! Added to List of Buyers.`);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.response?.data?.message || err?.message || "Failed to import buyers list.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    if (!id) {
      setForm(INITIAL_FORM);
      setLoading(false);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        const buyers = await masterDataApi.getBuyers();
        const found = buyers.find((b) => b.id === id);
        if (!found) {
          if (mounted) setError("Buyer not found.");
          return;
        }
        if (mounted) {
          setForm({
            name: found.name || "",
            buyer_code: found.buyer_code || "",
            alias_name: found.alias_name || "",
            buyer_type: found.buyer_type || "",
            currency: found.currency || "",
            payment_terms: found.payment_terms || "",
            dc: found.dc || "",
            contact_person: found.contact_person || "",
            country: found.country || "",
            state: found.state || "",
            mobile_number: found.mobile_number || "",
            buyer_email: found.buyer_email || "",
            shipping_email: found.shipping_email || "",
            address: found.address || "",
            pan_number: found.pan_number || "",
            gst_number: found.gst_number || "",
            aadhar_number: found.aadhar_number || "",
            bank_account_number: found.bank_account_number || "",
            bank_name: found.bank_name || "",
            account_holder_name: found.account_holder_name || "",
            branch_name: found.branch_name || "",
            ifsc_swift_code: found.ifsc_swift_code || "",
            iban_routing_no: found.iban_routing_no || "",
            bank_address: found.bank_address || "",
          });
        }
      } catch (err: any) {
        if (mounted) setError(err?.message || "Failed to load buyer details.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  const setField = (key: keyof BuyerFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!form.name.trim()) {
      setError("Buyer Name is required.");
      return;
    }

    const payload: BuyerPayload = {
      name: form.name.trim(),
      buyer_code: form.buyer_code.trim() || null,
      alias_name: form.alias_name.trim() || null,
      buyer_type: form.buyer_type.trim() || null,
      currency: form.currency.trim() || null,
      payment_terms: form.payment_terms.trim() || null,
      dc: form.dc.trim() || null,
      contact_person: form.contact_person.trim() || null,
      country: form.country.trim() || null,
      state: form.state.trim() || null,
      mobile_number: form.mobile_number.trim() || null,
      buyer_email: form.buyer_email.trim() || null,
      shipping_email: form.shipping_email.trim() || null,
      address: form.address.trim() || null,
      pan_number: form.pan_number.trim().toUpperCase() || null,
      gst_number: form.gst_number.trim().toUpperCase() || null,
      aadhar_number: form.aadhar_number.trim() || null,
      bank_account_number: form.bank_account_number.trim() || null,
      bank_name: form.bank_name.trim() || null,
      account_holder_name: form.account_holder_name.trim() || null,
      branch_name: form.branch_name.trim() || null,
      ifsc_swift_code: form.ifsc_swift_code.trim().toUpperCase() || null,
      iban_routing_no: form.iban_routing_no.trim().toUpperCase() || null,
      bank_address: form.bank_address.trim() || null,
    };

    try {
      setSaving(true);
      if (isEditMode && id) {
        await masterDataApi.updateBuyer(id, payload);
        setSuccess("Buyer updated successfully!");
        setTimeout(() => navigate("/admin/buyer-creation/list"), 700);
      } else {
        await masterDataApi.createBuyer(payload);
        setSuccess("Buyer created successfully!");
        setForm(INITIAL_FORM);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Failed to save buyer.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 32, color: "#64748b", fontSize: 14 }}>
        Loading buyer details...
      </div>
    );
  }

  return (
    <div style={{ padding: "24px 32px", maxWidth: 1180, margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 22,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600, marginBottom: 4 }}>
            Buyer Creation / {isEditMode ? "Edit Buyer" : "Add Buyer"}
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0f172a" }}>
            {isEditMode ? "Edit Buyer" : "Add Buyer"}
          </h1>
        </div>
        {!isEditMode && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              style={{ display: "none" }}
              onChange={handleImportList}
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: "9px 18px",
                borderRadius: 8,
                border: "none",
                background: importing ? "#64748b" : "#10b981",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: 13,
                cursor: importing ? "not-allowed" : "pointer",
              }}
            >
              {importing ? "Importing..." : "Import List"}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          style={{
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            padding: "12px 16px",
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            background: "#ecfdf5",
            border: "1px solid #a7f3d0",
            color: "#047857",
            padding: "12px 16px",
            borderRadius: 10,
            marginBottom: 16,
            fontSize: 13,
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{success}</span>
          {!isEditMode && (
            <button
              type="button"
              onClick={() => navigate("/admin/buyer-creation/list")}
              style={{
                background: "#047857",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                padding: "5px 12px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Go to List of Buyers
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {/* Section 1: Buyer Details */}
        <div style={sectionCardStyle}>
          <div style={sectionHeaderStyle}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "#eff6ff",
                color: "#2563eb",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              1
            </span>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              Buyer Information
            </h2>
          </div>

          <div style={gridStyle}>
            <div>
              <label style={labelStyle}>
                Buyer Name <span style={{ color: "#dc2626" }}>*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Enter buyer name"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Buyer Code</label>
              <input
                type="text"
                value={form.buyer_code}
                onChange={(e) => setField("buyer_code", e.target.value)}
                placeholder="e.g., ECI, B-001"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Alias Name</label>
              <input
                type="text"
                value={form.alias_name}
                onChange={(e) => setField("alias_name", e.target.value)}
                placeholder="Short / alias name"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Buyer Type</label>
              <select
                value={form.buyer_type}
                onChange={(e) => setField("buyer_type", e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Buyer Type...</option>
                {BUYER_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setField("currency", e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Currency...</option>
                {CURRENCY_OPTIONS.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>Payment Terms</label>
              <input
                type="text"
                list="payment-terms-list"
                value={form.payment_terms}
                onChange={(e) => setField("payment_terms", e.target.value)}
                placeholder="e.g., 30 Days TT, LC at Sight"
                style={inputStyle}
              />
              <datalist id="payment-terms-list">
                {PAYMENT_TERMS_SUGGESTIONS.map((pt) => (
                  <option key={pt} value={pt} />
                ))}
              </datalist>
            </div>

            <div>
              <label style={labelStyle}>DC</label>
              <input
                type="text"
                value={form.dc}
                onChange={(e) => setField("dc", e.target.value)}
                placeholder="Distribution Center / DC"
                style={inputStyle}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Contact & Location Details */}
        <div style={sectionCardStyle}>
          <div style={sectionHeaderStyle}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "#f0fdf4",
                color: "#15803d",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              2
            </span>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              Contact & Location Details
            </h2>
          </div>

          <div style={gridStyle}>
            <div>
              <label style={labelStyle}>Contact Person</label>
              <input
                type="text"
                value={form.contact_person}
                onChange={(e) => setField("contact_person", e.target.value)}
                placeholder="Primary contact person"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Country</label>
              <select
                value={form.country}
                onChange={(e) => setField("country", e.target.value)}
                style={inputStyle}
              >
                <option value="">Select Country...</option>
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setField("state", e.target.value)}
                placeholder="Enter state / province"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Mobile Number</label>
              <input
                type="tel"
                value={form.mobile_number}
                onChange={(e) => setField("mobile_number", e.target.value)}
                placeholder="e.g., +91 9876543210"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Buyer Email</label>
              <input
                type="email"
                value={form.buyer_email}
                onChange={(e) => setField("buyer_email", e.target.value)}
                placeholder="buyer@company.com"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Shipping Email</label>
              <input
                type="email"
                value={form.shipping_email}
                onChange={(e) => setField("shipping_email", e.target.value)}
                placeholder="shipping@company.com"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Address</label>
            <textarea
              rows={3}
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              placeholder="Complete billing / shipping address"
              style={{ ...inputStyle, resize: "vertical" }}
            />
          </div>
        </div>

        {/* Section 3: Banking & Tax Details */}
        <div style={sectionCardStyle}>
          <div style={sectionHeaderStyle}>
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "#fefce8",
                color: "#a16207",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 13,
              }}
            >
              3
            </span>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              Banking & Tax Details
            </h2>
          </div>

          <div style={gridStyle}>
            <div>
              <label style={labelStyle}>PAN Number</label>
              <input
                type="text"
                value={form.pan_number}
                onChange={(e) => setField("pan_number", e.target.value)}
                placeholder="e.g., ABCDE1234F"
                style={{ ...inputStyle, textTransform: "uppercase" }}
              />
            </div>

            <div>
              <label style={labelStyle}>GST Number</label>
              <input
                type="text"
                value={form.gst_number}
                onChange={(e) => setField("gst_number", e.target.value)}
                placeholder="e.g., 08ABCDE1234F1Z5"
                style={{ ...inputStyle, textTransform: "uppercase" }}
              />
            </div>

            <div>
              <label style={labelStyle}>Aadhar Number</label>
              <input
                type="text"
                value={form.aadhar_number}
                onChange={(e) => setField("aadhar_number", e.target.value)}
                placeholder="12-digit Aadhar number"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Bank Account Number</label>
              <input
                type="text"
                value={form.bank_account_number}
                onChange={(e) => setField("bank_account_number", e.target.value)}
                placeholder="Enter account number"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Bank Name</label>
              <input
                type="text"
                value={form.bank_name}
                onChange={(e) => setField("bank_name", e.target.value)}
                placeholder="Enter bank name"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Account Holder Name</label>
              <input
                type="text"
                value={form.account_holder_name}
                onChange={(e) => setField("account_holder_name", e.target.value)}
                placeholder="Beneficiary / account holder name"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Branch Name</label>
              <input
                type="text"
                value={form.branch_name}
                onChange={(e) => setField("branch_name", e.target.value)}
                placeholder="Bank branch name"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>IFSC / SWIFT Code</label>
              <input
                type="text"
                value={form.ifsc_swift_code}
                onChange={(e) => setField("ifsc_swift_code", e.target.value)}
                placeholder="IFSC or SWIFT / BIC code"
                style={{ ...inputStyle, textTransform: "uppercase" }}
              />
            </div>

            <div>
              <label style={labelStyle}>IBAN / Routing No</label>
              <input
                type="text"
                value={form.iban_routing_no}
                onChange={(e) => setField("iban_routing_no", e.target.value)}
                placeholder="IBAN or ABA routing number"
                style={{ ...inputStyle, textTransform: "uppercase" }}
              />
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Bank Address</label>
            <textarea
              rows={2}
              value={form.bank_address}
              onChange={(e) => setField("bank_address", e.target.value)}
              placeholder="Complete bank branch address"
              style={{ ...inputStyle, resize: "vertical" }}
            />
          </div>
        </div>

        {/* Form Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginBottom: 32 }}>
          <button
            type="button"
            onClick={() => {
              if (isEditMode) {
                navigate("/admin/buyer-creation/list");
              } else {
                setForm(INITIAL_FORM);
                setError(null);
                setSuccess(null);
              }
            }}
            style={{
              padding: "10px 20px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#334155",
              fontWeight: 600,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {isEditMode ? "Cancel" : "Reset"}
          </button>

          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "10px 26px",
              borderRadius: 8,
              border: "none",
              background: saving ? "#64748b" : "#0f172a",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 14,
              cursor: saving ? "not-allowed" : "pointer",
            }}
          >
            {saving ? "Saving..." : isEditMode ? "Update Buyer" : "Save Buyer"}
          </button>
        </div>
      </form>
    </div>
  );
}
