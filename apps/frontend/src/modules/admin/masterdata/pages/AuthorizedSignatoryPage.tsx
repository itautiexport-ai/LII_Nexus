import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { axiosInstance } from "../../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../../shared/utils/urlHelper";

export interface AuthorizedSignatoryRecord {
  id: string;
  signatoryName: string;
  designation: string;
  companyLabel: string;
  fileName: string;
  fileUrl: string;
  isActive: boolean;
  uploadedBy?: string | null;
  createdAt?: string;
}

const ACCEPTED_IMAGE_TYPES = ".png,.jpg,.jpeg,.webp";

function formatDate(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function AuthorizedSignatoryPage() {
  const [records, setRecords] = useState<AuthorizedSignatoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [signatoryName, setSignatoryName] = useState<string>("");
  const [designation, setDesignation] = useState<string>("Authorised Signatory");
  const [companyLabel, setCompanyLabel] = useState<string>("FOR LAXMI IDEAL INTERIORS");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [toast, setToast] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  };

  const loadSignatories = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/catalogue/authorized-signatories");
      setRecords(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSignatories();
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (f: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setPreviewUrl(f ? URL.createObjectURL(f) : "");
  };

  const resetForm = () => {
    setSignatoryName("");
    setDesignation("Authorised Signatory");
    setCompanyLabel("FOR LAXMI IDEAL INTERIORS");
    handleFileChange(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!signatoryName.trim()) {
      setError("Please enter the signatory name.");
      return;
    }
    if (!file) {
      setError("Please select a signature / stamp image file.");
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const upRes = await axiosInstance.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const fileUrl = upRes.data?.data?.fileUrl || "";
      if (!fileUrl) throw new Error("Upload did not return a file URL");

      await axiosInstance.post("/catalogue/authorized-signatories", {
        signatoryName: signatoryName.trim(),
        designation: designation.trim() || "Authorised Signatory",
        companyLabel: companyLabel.trim() || "FOR LAXMI IDEAL INTERIORS",
        fileName: file.name,
        fileUrl,
      });

      resetForm();
      await loadSignatories();
      showToast("Authorized Signatory updated across all documents");
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.message || "Could not upload signature.");
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (rec: AuthorizedSignatoryRecord) => {
    try {
      await axiosInstance.put(`/catalogue/authorized-signatories/${encodeURIComponent(rec.id)}/activate`);
      await loadSignatories();
      showToast(`"${rec.signatoryName}" is now active across all documents`);
    } catch {
      alert("Could not activate this signatory.");
    }
  };

  const handleDelete = async (rec: AuthorizedSignatoryRecord) => {
    if (!confirm(`Delete Authorized Signatory "${rec.signatoryName}"?`)) return;
    try {
      await axiosInstance.delete(`/catalogue/authorized-signatories/${encodeURIComponent(rec.id)}`);
      await loadSignatories();
      showToast("Signatory removed");
    } catch {
      alert("Could not delete signatory.");
    }
  };

  const activeSignatory = records.find((r) => r.isActive) || null;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    height: 42,
    padding: "0 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 14,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "28px 40px 64px",
        maxWidth: 1160,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 1000,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "12px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.18)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      <div style={{ marginBottom: 12 }}>
        <Link
          to="/admin/master-data/shipping-dispatch"
          style={{
            color: "#2563EB",
            textDecoration: "none",
            fontSize: 13,
            fontWeight: 600,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          &larr; Back to Shipping &amp; Dispatch Master
        </Link>
      </div>

      <h1 style={{ fontSize: 28, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
        Authorized Signatory
      </h1>
      <p style={{ color: "#64748B", fontSize: 14.5, margin: "0 0 24px", maxWidth: 720 }}>
        Upload or switch the active Authorized Signatory stamp/signature image here. Updating it automatically reflects
        at the end of all Shipping &amp; Dispatch documents (Commercial Invoice, Packing List, A4 Review, and Excel exports).
      </p>

      {/* Active Signatory Highlight Card */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #C7D2FE",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          flexWrap: "wrap",
          boxShadow: "0 2px 6px rgba(67, 56, 202, 0.06)",
        }}
      >
        <div>
          <span
            style={{
              display: "inline-block",
              padding: "3px 10px",
              borderRadius: 99,
              background: "#ECFDF5",
              color: "#047857",
              fontSize: 11.5,
              fontWeight: 700,
              marginBottom: 8,
            }}
          >
            CURRENTLY ACTIVE ACROSS ALL DOCUMENTS
          </span>
          {activeSignatory ? (
            <>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#0F172A" }}>{activeSignatory.signatoryName}</div>
              <div style={{ fontSize: 13.5, color: "#475569", marginTop: 2 }}>
                {activeSignatory.companyLabel} • {activeSignatory.designation}
              </div>
              <div style={{ fontSize: 12, color: "#64748B", marginTop: 4 }}>
                Uploaded {formatDate(activeSignatory.createdAt)}
                {activeSignatory.uploadedBy ? ` by ${activeSignatory.uploadedBy}` : ""}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 14, color: "#64748B" }}>
              No master signature uploaded yet. Upload a signature image below to apply it across all documents.
            </div>
          )}
        </div>

        {activeSignatory && (
          <div
            style={{
              padding: "10px 16px",
              border: "1px dashed #CBD5E1",
              borderRadius: 10,
              background: "#F8FAFC",
              textAlign: "center",
              minWidth: 200,
            }}
          >
            <img
              src={getAssetUrl(activeSignatory.fileUrl)}
              alt={activeSignatory.signatoryName}
              style={{ maxHeight: 84, maxWidth: 220, objectFit: "contain", display: "block", margin: "0 auto" }}
            />
          </div>
        )}
      </div>

      {/* Upload New Authorized Signatory Form */}
      <form
        onSubmit={handleUpload}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "22px 24px",
          marginBottom: 28,
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <h2 style={{ fontSize: 16.5, fontWeight: 700, margin: "0 0 16px" }}>Upload New Authorized Signatory</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
            marginBottom: 16,
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
              Signatory Name *
            </label>
            <input
              type="text"
              value={signatoryName}
              onChange={(e) => setSignatoryName(e.target.value)}
              placeholder="e.g. Sunil Sharma"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
              Company Label
            </label>
            <input
              type="text"
              value={companyLabel}
              onChange={(e) => setCompanyLabel(e.target.value)}
              placeholder="FOR LAXMI IDEAL INTERIORS"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
              Designation
            </label>
            <input
              type="text"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              placeholder="Authorised Signatory"
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 6 }}>
            Signature / Stamp Image (PNG, JPG, WEBP) *
          </label>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES}
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              style={{ fontSize: 13.5, color: "#334155" }}
            />
            {previewUrl && (
              <div
                style={{
                  padding: "6px 12px",
                  border: "1px solid #E2E8F0",
                  borderRadius: 8,
                  background: "#F8FAFC",
                }}
              >
                <img src={previewUrl} alt="Preview" style={{ maxHeight: 60, maxWidth: 180, objectFit: "contain" }} />
              </div>
            )}
          </div>
        </div>

        {error && (
          <div
            style={{
              marginBottom: 14,
              padding: "10px 14px",
              borderRadius: 8,
              background: "#FEF2F2",
              border: "1px solid #FECACA",
              color: "#B91C1C",
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="submit"
            disabled={saving}
            style={{
              height: 40,
              padding: "0 22px",
              borderRadius: 8,
              border: "none",
              background: "#4338CA",
              color: "#FFFFFF",
              fontSize: 13.5,
              fontWeight: 700,
              cursor: saving ? "wait" : "pointer",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "Uploading..." : "Upload & Set Active"}
          </button>
          <button
            type="button"
            onClick={resetForm}
            disabled={saving}
            style={{
              height: 40,
              padding: "0 16px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 13.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </div>
      </form>

      {/* Signatory History Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #F1F5F9", fontSize: 15.5, fontWeight: 700 }}>
          Uploaded Signatures ({records.length})
        </div>

        {loading ? (
          <div style={{ padding: 36, textAlign: "center", color: "#64748B", fontSize: 14 }}>Loading...</div>
        ) : records.length === 0 ? (
          <div style={{ padding: 36, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No signatures uploaded yet.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8FAFC" }}>
                  {["Signature Preview", "Signatory Name", "Company / Designation", "Status", "Uploaded", "Actions"].map(
                    (h) => (
                      <th
                        key={h}
                        style={{
                          padding: "11px 16px",
                          fontSize: 12,
                          fontWeight: 700,
                          color: "#475569",
                          borderBottom: "1px solid #E2E8F0",
                          textAlign: h === "Actions" ? "right" : "left",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {records.map((rec) => (
                  <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <img
                        src={getAssetUrl(rec.fileUrl)}
                        alt={rec.signatoryName}
                        style={{
                          height: 46,
                          maxWidth: 140,
                          objectFit: "contain",
                          border: "1px solid #E2E8F0",
                          borderRadius: 6,
                          padding: 3,
                          background: "#FFFFFF",
                        }}
                      />
                    </td>
                    <td style={{ padding: "12px 16px", fontWeight: 600 }}>{rec.signatoryName}</td>
                    <td style={{ padding: "12px 16px", color: "#475569" }}>
                      <div>{rec.companyLabel}</div>
                      <div style={{ fontSize: 12, color: "#64748B" }}>{rec.designation}</div>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {rec.isActive ? (
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: 99,
                            background: "#DCFCE7",
                            color: "#15803D",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          Active
                        </span>
                      ) : (
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: 99,
                            background: "#F1F5F9",
                            color: "#64748B",
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          Inactive
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "12px 16px", color: "#64748B", whiteSpace: "nowrap" }}>
                      {formatDate(rec.createdAt)}
                      {rec.uploadedBy && <div style={{ fontSize: 12 }}>by {rec.uploadedBy}</div>}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right", whiteSpace: "nowrap" }}>
                      {!rec.isActive && (
                        <button
                          type="button"
                          onClick={() => handleActivate(rec)}
                          style={{
                            padding: "6px 13px",
                            borderRadius: 7,
                            border: "1px solid #C7D2FE",
                            background: "#EEF2FF",
                            color: "#3730A3",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                            marginRight: 8,
                          }}
                        >
                          Set Active
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(rec)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 7,
                          border: "1px solid #FECACA",
                          background: "#FEF2F2",
                          color: "#DC2626",
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
