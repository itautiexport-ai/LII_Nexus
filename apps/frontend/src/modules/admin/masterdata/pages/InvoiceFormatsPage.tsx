import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { axiosInstance } from "../../../../services/api/axiosInstance";
import { getAssetUrl } from "../../../../shared/utils/urlHelper";
import { Buyer, masterDataApi } from "../api/masterDataApi";

interface InvoiceFormatRecord {
  id: string;
  formatName: string;
  buyerName?: string | null;
  fileName: string;
  fileUrl: string;
  notes?: string | null;
  uploadedBy?: string | null;
  createdAt?: string;
}

const ACCEPTED_TYPES = ".pdf,.xls,.xlsx,.csv,.doc,.docx,.png,.jpg,.jpeg";

function formatDate(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function getFileBadge(fileName: string): { label: string; bg: string; color: string } {
  const ext = (fileName.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") return { label: "PDF", bg: "#FEE2E2", color: "#B91C1C" };
  if (["xls", "xlsx", "csv"].includes(ext)) return { label: ext.toUpperCase(), bg: "#DCFCE7", color: "#15803D" };
  if (["doc", "docx"].includes(ext)) return { label: ext.toUpperCase(), bg: "#DBEAFE", color: "#1D4ED8" };
  if (["png", "jpg", "jpeg"].includes(ext)) return { label: "IMG", bg: "#F3E8FF", color: "#7E22CE" };
  return { label: ext ? ext.toUpperCase() : "FILE", bg: "#F1F5F9", color: "#475569" };
}

export default function InvoiceFormatsPage() {
  const [formats, setFormats] = useState<InvoiceFormatRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [buyers, setBuyers] = useState<Buyer[]>([]);

  const [formatName, setFormatName] = useState<string>("");
  const [buyerName, setBuyerName] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [toast, setToast] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadFormats = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/catalogue/invoice-formats");
      setFormats(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setFormats([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFormats();
    masterDataApi
      .getBuyers()
      .then((list) => setBuyers(Array.isArray(list) ? list : []))
      .catch(() => setBuyers([]));
  }, []);

  const buyerNameOptions = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    buyers.forEach((b) => {
      const n = String(b.name || "").trim();
      if (!n || seen.has(n.toLowerCase())) return;
      seen.add(n.toLowerCase());
      names.push(n);
    });
    return names.sort((a, b) => a.localeCompare(b));
  }, [buyers]);

  const resetForm = () => {
    setFormatName("");
    setBuyerName("");
    setNotes("");
    setFile(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!formatName.trim()) {
      setError("Please enter a format name.");
      return;
    }
    if (!file) {
      setError("Please choose a file to upload.");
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

      await axiosInstance.post("/catalogue/invoice-formats", {
        formatName: formatName.trim(),
        buyerName: buyerName === "__LII__" ? "LII Format" : buyerName,
        fileName: file.name,
        fileUrl,
        notes: notes.trim(),
      });
      resetForm();
      showToast("Invoice format uploaded successfully");
      loadFormats();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || "Upload failed. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec: InvoiceFormatRecord) => {
    if (!confirm(`Delete invoice format "${rec.formatName}"?`)) return;
    try {
      await axiosInstance.delete(`/catalogue/invoice-formats/${encodeURIComponent(rec.id)}`);
      setFormats((prev) => prev.filter((f) => f.id !== rec.id));
      showToast("Invoice format deleted");
    } catch {
      alert("Could not delete. Please try again.");
    }
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 13,
    fontWeight: 600,
    color: "#334155",
    marginBottom: 6,
  };
  const inputStyle: React.CSSProperties = {
    width: "100%",
    height: 42,
    padding: "0 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 14,
    color: "#0F172A",
    background: "#FFFFFF",
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "32px 40px 60px",
        maxWidth: 1200,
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
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.18)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      <Link
        to="/admin/master-data/shipping-dispatch"
        style={{ color: "#2563EB", textDecoration: "none", fontSize: 14, fontWeight: 600 }}
      >
        ← Back to Shipping &amp; Dispatch Master
      </Link>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: "14px 0 6px", letterSpacing: "-0.02em" }}>
        Invoice Formats
      </h1>
      <p style={{ color: "#64748B", fontSize: 14.5, margin: "0 0 28px" }}>
        Upload and manage invoice format templates for buyers and the LII Format.
      </p>

      {/* Upload Card */}
      <form
        onSubmit={handleUpload}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "22px 24px",
          marginBottom: 28,
          boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>Upload New Format</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
            marginBottom: 16,
          }}
        >
          <div>
            <label style={labelStyle}>
              Format Name <span style={{ color: "#DC2626" }}>*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Commercial Invoice - Standard"
              value={formatName}
              onChange={(e) => setFormatName(e.target.value)}
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Buyer / Format (optional)</label>
            <select
              data-no-enhance="true"
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              style={{ ...inputStyle, cursor: "pointer" }}
            >
              <option value="">General (all buyers)</option>
              <option value="__LII__">LII Format</option>
              {buyerNameOptions.length > 0 && (
                <optgroup label="Buyers">
                  {buyerNameOptions.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>
            Format File <span style={{ color: "#DC2626" }}>*</span>
          </label>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "16px 18px",
              border: "1.5px dashed #94A3B8",
              borderRadius: 10,
              background: "#F8FAFC",
              cursor: "pointer",
            }}
          >
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: "#EEF2FF",
                color: "#4338CA",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#0F172A" }}>
                {file ? file.name : "Click to choose a file"}
              </span>
              <span style={{ display: "block", fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
                PDF, Excel, Word or Image • Max 50 MB
              </span>
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              style={{ display: "none" }}
            />
          </label>
        </div>

        <div style={{ marginBottom: 18 }}>
          <label style={labelStyle}>Notes (optional)</label>
          <input
            type="text"
            placeholder="Any remarks about this format"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={inputStyle}
          />
        </div>

        {error && <div style={{ color: "#DC2626", fontSize: 13, marginBottom: 12 }}>{error}</div>}

        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button
            type="button"
            onClick={resetForm}
            style={{
              padding: "10px 18px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              background: "#FFFFFF",
              color: "#334155",
              fontSize: 13.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Clear
          </button>
          <button
            type="submit"
            disabled={saving}
            style={{
              padding: "10px 22px",
              borderRadius: 8,
              border: "none",
              background: "#4338CA",
              color: "#FFFFFF",
              fontSize: 13.5,
              fontWeight: 600,
              cursor: saving ? "wait" : "pointer",
              opacity: saving ? 0.7 : 1,
            }}
          >
            {saving ? "Uploading..." : "Upload Format"}
          </button>
        </div>
      </form>

      {/* Formats List */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 1px 3px rgba(15,23,42,0.04)",
        }}
      >
        <div
          style={{
            padding: "16px 22px",
            borderBottom: "1px solid #F1F5F9",
            fontSize: 16,
            fontWeight: 700,
          }}
        >
          Uploaded Formats{" "}
          <span style={{ color: "#64748B", fontWeight: 500, fontSize: 14 }}>({formats.length})</span>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: "center", color: "#64748B", fontSize: 14 }}>Loading...</div>
        ) : formats.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No invoice formats uploaded yet.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", textAlign: "left" }}>
                  {["Format Name", "Buyer / Format", "File", "Uploaded", "Actions"].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "12px 18px",
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: "#475569",
                        borderBottom: "1px solid #E2E8F0",
                        whiteSpace: "nowrap",
                        textAlign: h === "Actions" ? "right" : "left",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {formats.map((f) => {
                  const badge = getFileBadge(f.fileName);
                  const url = getAssetUrl(f.fileUrl);
                  return (
                    <tr key={f.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "14px 18px" }}>
                        <div style={{ fontWeight: 600 }}>{f.formatName}</div>
                        {f.notes && (
                          <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 2 }}>{f.notes}</div>
                        )}
                      </td>
                      <td style={{ padding: "14px 18px", color: "#334155" }}>
                        {f.buyerName || "General"}
                      </td>
                      <td style={{ padding: "14px 18px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "3px 7px",
                              borderRadius: 5,
                              background: badge.bg,
                              color: badge.color,
                            }}
                          >
                            {badge.label}
                          </span>
                          <span
                            style={{
                              color: "#334155",
                              maxWidth: 220,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                            title={f.fileName}
                          >
                            {f.fileName}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: "14px 18px", color: "#64748B", whiteSpace: "nowrap" }}>
                        {formatDate(f.createdAt)}
                        {f.uploadedBy && <div style={{ fontSize: 12 }}>by {f.uploadedBy}</div>}
                      </td>
                      <td style={{ padding: "14px 18px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-block",
                            padding: "7px 14px",
                            borderRadius: 7,
                            border: "1px solid #CBD5E1",
                            color: "#0F172A",
                            fontSize: 13,
                            fontWeight: 600,
                            textDecoration: "none",
                            marginRight: 8,
                          }}
                        >
                          View / Download
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDelete(f)}
                          style={{
                            padding: "7px 12px",
                            borderRadius: 7,
                            border: "1px solid #FECACA",
                            background: "#FEF2F2",
                            color: "#DC2626",
                            fontSize: 13,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
