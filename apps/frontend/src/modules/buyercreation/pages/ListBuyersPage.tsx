import { useCanDelete } from "../../auth/hooks/usePermissions";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { masterDataApi, Buyer } from "../../admin/masterdata/api/masterDataApi";
import { axiosInstance } from "../../../services/api/axiosInstance";

export default function ListBuyersPage() {
  const canDelete = useCanDelete();
  const navigate = useNavigate();
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewBuyer, setViewBuyer] = useState<Buyer | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadBuyers = async () => {
    try {
      setLoading(true);
      const data = await masterDataApi.getBuyers();
      setBuyers(data || []);
    } catch (err) {
      console.error("Failed to fetch buyers:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBuyers();
  }, []);

  const handleDelete = async (buyer: Buyer) => {
    if (!canDelete) return;
    if (!window.confirm(`Are you sure you want to delete buyer "${buyer.name}"?`)) return;
    try {
      await masterDataApi.deleteBuyer(buyer.id);
      await loadBuyers();
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Failed to delete buyer.");
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      setImporting(true);
      const res = await axiosInstance.post("/buyers/import", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      alert(`Imported ${res.data?.count || 0} buyers successfully.`);
      await loadBuyers();
    } catch (err: any) {
      alert(err?.response?.data?.error || err?.message || "Failed to import buyers.");
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const filtered = buyers.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [
      b.name,
      b.buyer_code,
      b.alias_name,
      b.buyer_type,
      b.currency,
      b.country,
      b.state,
      b.contact_person,
      b.mobile_number,
      b.buyer_email,
      b.shipping_email,
      b.dc,
      b.gst_number,
      b.pan_number,
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const DetailRow = ({ label, value }: { label: string; value?: string | null }) => (
    <div style={{ padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
        {label}
      </div>
      <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", marginTop: 2, wordBreak: "break-word" }}>
        {value || "—"}
      </div>
    </div>
  );

  return (
    <div style={{ padding: "24px 32px", maxWidth: 1400, margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600, marginBottom: 4 }}>
            Buyer Creation / List of Buyers
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: "#0f172a" }}>
            List of Buyers ({filtered.length})
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search buyer, code, country, email..."
            style={{
              padding: "9px 14px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              fontSize: 13,
              minWidth: 240,
              outline: "none",
            }}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            style={{ display: "none" }}
            onChange={handleImportExcel}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: "9px 16px",
              borderRadius: 8,
              border: "none",
              background: "#10b981",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 13,
              cursor: importing ? "not-allowed" : "pointer",
            }}
          >
            {importing ? "Importing..." : "Import Excel"}
          </button>

          <button
            type="button"
            onClick={() => navigate("/admin/buyer-creation/add")}
            style={{
              padding: "9px 16px",
              borderRadius: 8,
              border: "none",
              background: "#0f172a",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            + Add Buyer
          </button>
        </div>
      </div>

      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1100 }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                {[
                  "Buyer Name",
                  "Buyer Code",
                  "Alias",
                  "Buyer Type",
                  "Currency",
                  "Payment Terms",
                  "Country",
                  "State",
                  "Contact Person",
                  "Mobile",
                  "Buyer Email",
                  "DC",
                  "Actions",
                ].map((col) => (
                  <th
                    key={col}
                    style={{
                      padding: "12px 14px",
                      textAlign: "left",
                      fontSize: 11,
                      fontWeight: 700,
                      color: "#475569",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={13} style={{ padding: 32, textAlign: "center", color: "#64748b" }}>
                    Loading buyers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={13} style={{ padding: 32, textAlign: "center", color: "#64748b" }}>
                    No buyers found.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                    <td style={{ padding: "12px 14px", fontWeight: 700, color: "#0f172a", fontSize: 13 }}>
                      {b.name}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 12 }}>
                      {b.buyer_code ? (
                        <span
                          style={{
                            background: "#f1f5f9",
                            color: "#334155",
                            padding: "2px 8px",
                            borderRadius: 6,
                            fontFamily: "monospace",
                            fontWeight: 700,
                          }}
                        >
                          {b.buyer_code}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.alias_name || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.buyer_type || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155", fontWeight: 600 }}>
                      {b.currency || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.payment_terms || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.country || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.state || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.contact_person || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155", whiteSpace: "nowrap" }}>
                      {b.mobile_number || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.buyer_email || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", fontSize: 13, color: "#334155" }}>
                      {b.dc || "—"}
                    </td>
                    <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => setViewBuyer(b)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #cbd5e1",
                            background: "#f8fafc",
                            color: "#0f172a",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/buyer-creation/edit/${b.id}`)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #bfdbfe",
                            background: "#eff6ff",
                            color: "#1d4ed8",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                            disabled={!canDelete}
                          onClick={() => handleDelete(b)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 6,
                            border: "1px solid #fecaca",
                            background: "#fef2f2",
                            color: "#dc2626",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Buyer Details Modal */}
      {viewBuyer && (
        <div
          onClick={() => setViewBuyer(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              borderRadius: 14,
              width: "100%",
              maxWidth: 820,
              maxHeight: "88vh",
              overflowY: "auto",
              padding: "24px 28px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                paddingBottom: 14,
                marginBottom: 18,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
                  {viewBuyer.name}
                </h2>
                <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                  {viewBuyer.buyer_code ? `Code: ${viewBuyer.buyer_code}` : "Buyer Profile"}
                  {viewBuyer.buyer_type ? ` • ${viewBuyer.buyer_type}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    const id = viewBuyer.id;
                    setViewBuyer(null);
                    navigate(`/admin/buyer-creation/edit/${id}`);
                  }}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "none",
                    background: "#2563eb",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Edit Buyer
                </button>
                <button
                  type="button"
                  onClick={() => setViewBuyer(null)}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#334155",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Close
                </button>
              </div>
            </div>

            <h3 style={{ fontSize: 13, fontWeight: 800, color: "#2563eb", margin: "0 0 8px", textTransform: "uppercase" }}>
              Buyer Information
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0 18px", marginBottom: 18 }}>
              <DetailRow label="Buyer Name" value={viewBuyer.name} />
              <DetailRow label="Buyer Code" value={viewBuyer.buyer_code} />
              <DetailRow label="Alias Name" value={viewBuyer.alias_name} />
              <DetailRow label="Buyer Type" value={viewBuyer.buyer_type} />
              <DetailRow label="Currency" value={viewBuyer.currency} />
              <DetailRow label="Payment Terms" value={viewBuyer.payment_terms} />
              <DetailRow label="DC" value={viewBuyer.dc} />
            </div>

            <h3 style={{ fontSize: 13, fontWeight: 800, color: "#15803d", margin: "0 0 8px", textTransform: "uppercase" }}>
              Contact & Location Details
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0 18px", marginBottom: 18 }}>
              <DetailRow label="Contact Person" value={viewBuyer.contact_person} />
              <DetailRow label="Country" value={viewBuyer.country} />
              <DetailRow label="State" value={viewBuyer.state} />
              <DetailRow label="Mobile Number" value={viewBuyer.mobile_number} />
              <DetailRow label="Buyer Email" value={viewBuyer.buyer_email} />
              <DetailRow label="Shipping Email" value={viewBuyer.shipping_email} />
            </div>
            <div style={{ marginBottom: 18 }}>
              <DetailRow label="Address" value={viewBuyer.address} />
            </div>

            <h3 style={{ fontSize: 13, fontWeight: 800, color: "#a16207", margin: "0 0 8px", textTransform: "uppercase" }}>
              Banking & Tax Details
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0 18px", marginBottom: 12 }}>
              <DetailRow label="PAN Number" value={viewBuyer.pan_number} />
              <DetailRow label="GST Number" value={viewBuyer.gst_number} />
              <DetailRow label="Aadhar Number" value={viewBuyer.aadhar_number} />
              <DetailRow label="Bank Account Number" value={viewBuyer.bank_account_number} />
              <DetailRow label="Bank Name" value={viewBuyer.bank_name} />
              <DetailRow label="Account Holder Name" value={viewBuyer.account_holder_name} />
              <DetailRow label="Branch Name" value={viewBuyer.branch_name} />
              <DetailRow label="IFSC / SWIFT Code" value={viewBuyer.ifsc_swift_code} />
              <DetailRow label="IBAN / Routing No" value={viewBuyer.iban_routing_no} />
            </div>
            <DetailRow label="Bank Address" value={viewBuyer.bank_address} />
          </div>
        </div>
      )}
    </div>
  );
}
