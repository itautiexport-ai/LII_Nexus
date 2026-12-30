import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";

export interface SampleRecord {
  id: string;
  sampleNo: string;
  buyerId: string | null;
  buyerName: string;
  aliasName?: string;
  sampleName: string;
  sampleSize: string;
  material?: string;
  quantity: number;
  completionDate: string;
  woodFinish?: string;
  metalFinish?: string;
  notes: string;
  images: string[];
  status: "Not Started" | "Planned" | "Under Production" | "Completed" | "Approved" | "Not Approved";
  createdAt?: string;
}

function statusBadgeStyle(status: string): React.CSSProperties {
  if (status === "Approved") {
    return { background: "#F5F3FF", color: "#6D28D9", border: "1px solid #DDD6FE" };
  }
  if (status === "Not Approved") {
    return { background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA" };
  }
  if (status === "Completed") {
    return { background: "#ECFDF5", color: "#047857", border: "1px solid #A7F3D0" };
  }
  if (status === "Under Production") {
    return { background: "#FFFBEB", color: "#B45309", border: "1px solid #FDE68A" };
  }
  if (status === "Planned") {
    return { background: "#EFF6FF", color: "#1D4ED8", border: "1px solid #BFDBFE" };
  }
  return { background: "#F1F5F9", color: "#475569", border: "1px solid #CBD5E1" };
}

export default function ListSamplesPage() {
  const navigate = useNavigate();
  const [samples, setSamples] = useState<SampleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [viewing, setViewing] = useState<SampleRecord | null>(null);

  const loadSamples = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/catalogue/sampling-requests");
      setSamples(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setSamples([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSamples();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return samples;
    return samples.filter(
      (s) =>
        s.sampleNo.toLowerCase().includes(q) ||
        s.sampleName.toLowerCase().includes(q) ||
        s.buyerName.toLowerCase().includes(q) ||
        s.sampleSize.toLowerCase().includes(q)
    );
  }, [samples, search]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1340,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 14,
          marginBottom: 22,
        }}
      >
        <div>
          <div style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>
            Production <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            Sampling Management <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
            <span style={{ color: "#0F172A", fontWeight: 600 }}>List of Samples</span>
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
            List of Samples ({filtered.length})
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Sample, Buyer or No..."
            style={{
              height: 38,
              width: 240,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 13.5,
              outline: "none",
            }}
          />
        </div>
      </div>

      {/* Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading samples...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No sampling requests found. Submit one from <strong>Sampling Request</strong>.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Image</th>
                  <th style={thStyle}>Sample No</th>
                  <th style={thStyle}>Buyer Name</th>
                  <th style={thStyle}>Alias Name</th>
                  <th style={thStyle}>Sample Name</th>
                  <th style={thStyle}>Sample Size</th>
                  <th style={thStyle}>Material</th>
                  <th style={thStyle}>Wood Finish</th>
                  <th style={thStyle}>Metal Finish</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Qty</th>
                  <th style={thStyle}>Completion Date</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Status</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>
                      {s.images && s.images.length > 0 ? (
                        <div style={{ position: "relative", width: 56, height: 56 }}>
                          <img
                            src={s.images[0]}
                            alt={s.sampleName}
                            style={{
                              width: 56,
                              height: 56,
                              objectFit: "cover",
                              borderRadius: 8,
                              border: "1px solid #E2E8F0",
                            }}
                          />
                          {s.images.length > 1 && (
                            <span
                              style={{
                                position: "absolute",
                                bottom: 2,
                                right: 2,
                                background: "rgba(15,23,42,0.8)",
                                color: "#fff",
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "1px 5px",
                                borderRadius: 4,
                              }}
                            >
                              +{s.images.length - 1}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            width: 56,
                            height: 56,
                            borderRadius: 8,
                            border: "1px dashed #CBD5E1",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 11,
                            color: "#94A3B8",
                          }}
                        >
                          No Img
                        </div>
                      )}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F766E" }}>{s.sampleNo}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{s.buyerName}</td>
                    <td style={tdStyle}>{s.aliasName || "—"}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>{s.sampleName}</td>
                    <td style={tdStyle}>{s.sampleSize || "—"}</td>
                    <td style={tdStyle}>{s.material || "—"}</td>
                    <td style={tdStyle}>{s.woodFinish || "—"}</td>
                    <td style={tdStyle}>{s.metalFinish || "—"}</td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>{s.quantity}</td>
                    <td style={tdStyle}>{s.completionDate || "—"}</td>
                    <td style={{ ...tdStyle, textAlign: "center" }}>
                      <span
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          fontSize: 11.5,
                          fontWeight: 700,
                          ...statusBadgeStyle(s.status),
                        }}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        onClick={() => setViewing(s)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                          background: "#FFFFFF",
                          color: "#0F172A",
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: "pointer",
                          marginRight: 8,
                        }}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/production/sampling-request/${encodeURIComponent(s.id)}`)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 6,
                          border: "none",
                          background: "#0F766E",
                          color: "#FFFFFF",
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* View Modal */}
      {viewing && (
        <div
          onClick={() => setViewing(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: 16,
              width: "100%",
              maxWidth: 760,
              maxHeight: "86vh",
              overflowY: "auto",
              padding: "24px 28px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#0F766E" }}>{viewing.sampleNo}</div>
                <h2 style={{ margin: "2px 0 0", fontSize: 21, fontWeight: 800 }}>{viewing.sampleName}</h2>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: "1px solid #E2E8F0",
                  background: "#F8FAFC",
                  fontSize: 18,
                  cursor: "pointer",
                }}
              >
                ×
              </button>
            </div>

            {viewing.images && viewing.images.length > 0 && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                  gap: 12,
                  marginBottom: 20,
                }}
              >
                {viewing.images.map((url, idx) => (
                  <a
                    key={idx}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      height: 150,
                      borderRadius: 10,
                      border: "1px solid #E2E8F0",
                      background: "#F8FAFC",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      padding: 6,
                    }}
                  >
                    <img
                      src={url}
                      alt={`Sample ${idx + 1}`}
                      style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                    />
                  </a>
                ))}
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 14, marginBottom: 16 }}>
              <DetailBox label="Buyer Name" value={viewing.buyerName} />
              <DetailBox label="Alias Name" value={viewing.aliasName || "—"} />
              <DetailBox label="Sample Name" value={viewing.sampleName} />
              <DetailBox label="Sample Size" value={viewing.sampleSize || "—"} />
              <DetailBox label="Material" value={viewing.material || "—"} />
              <DetailBox label="Quantity" value={String(viewing.quantity)} />
              <DetailBox label="Wood Finish" value={viewing.woodFinish || "—"} />
              <DetailBox label="Metal Finish" value={viewing.metalFinish || "—"} />
              <DetailBox label="Sample Completion Date" value={viewing.completionDate || "—"} />
              <DetailBox label="Status" value={viewing.status} />
            </div>

            <DetailBox label="Notes" value={viewing.notes || "—"} />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
              <button
                type="button"
                onClick={() => {
                  const targetId = viewing.id;
                  setViewing(null);
                  navigate(`/admin/production/sampling-request/${encodeURIComponent(targetId)}`);
                }}
                style={{
                  padding: "8px 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "#0F766E",
                  color: "#FFFFFF",
                  fontSize: 13.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Edit Sample
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailBox({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 11.5, fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>
        {label}
      </span>
      <div
        style={{
          padding: "9px 12px",
          borderRadius: 8,
          background: "#F8FAFC",
          border: "1px solid #E2E8F0",
          fontSize: 13.5,
          fontWeight: 600,
          color: "#0F172A",
          whiteSpace: "pre-wrap",
        }}
      >
        {value}
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "12px 14px",
  textAlign: "left",
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const tdStyle: React.CSSProperties = {
  padding: "12px 14px",
  verticalAlign: "middle",
};
