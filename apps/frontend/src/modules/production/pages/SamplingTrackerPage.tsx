import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { SampleRecord } from "./ListSamplesPage";

type SampleStage = "Planned" | "Under Production" | "Completed";
const STAGES: SampleStage[] = ["Planned", "Under Production", "Completed"];
type ApprovalStatus = "Approved" | "Not Approved";

export default function SamplingTrackerPage() {
  const [samples, setSamples] = useState<SampleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<"All" | "Not Started" | SampleStage | ApprovalStatus>("All");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string>("");
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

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

  const handleStageChange = async (sample: SampleRecord, nextStage: SampleStage) => {
    const targetStatus: SampleRecord["status"] =
      sample.status === nextStage ? "Not Started" : nextStage;
    await updateSampleStatus(sample, targetStatus);
  };

  const updateSampleStatus = async (sample: SampleRecord, targetStatus: SampleRecord["status"]) => {
    setUpdatingId(sample.id);
    try {
      const res = await axiosInstance.patch(
        `/catalogue/sampling-requests/${encodeURIComponent(sample.id)}/status`,
        { status: targetStatus }
      );
      const updated = res.data?.data;
      setSamples((prev) =>
        prev.map((item) =>
          item.id === sample.id ? { ...item, status: updated?.status || targetStatus } : item
        )
      );
      showToast(`${sample.sampleNo} moved to "${targetStatus}"`);
    } catch {
      alert("Failed to update sample status.");
    } finally {
      setUpdatingId("");
    }
  };

  const counts = useMemo(
    () => ({
      total: samples.length,
      planned: samples.filter((s) => s.status === "Planned").length,
      underProduction: samples.filter((s) => s.status === "Under Production").length,
      completed: samples.filter((s) => s.status === "Completed").length,
      approved: samples.filter((s) => s.status === "Approved").length,
      notApproved: samples.filter((s) => s.status === "Not Approved").length,
    }),
    [samples]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return samples.filter((s) => {
      if (stageFilter !== "All" && s.status !== stageFilter) return false;
      if (
        q &&
        !s.sampleNo.toLowerCase().includes(q) &&
        !s.sampleName.toLowerCase().includes(q) &&
        !s.buyerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [samples, stageFilter, search]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: 1360,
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
            zIndex: 1200,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "11px 18px",
            borderRadius: 8,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.2)",
          }}
        >
          ✓ {toast}
        </div>
      )}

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
            <span style={{ color: "#0F172A", fontWeight: 600 }}>Sampling Tracker</span>
          </div>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>
            Sampling Tracker
          </h1>
        </div>

        <button
          type="button"
          onClick={loadSamples}
          style={{
            height: 36,
            padding: "0 14px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            background: "#FFFFFF",
            color: "#334155",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          ↻ Refresh
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 14,
          marginBottom: 22,
        }}
      >
        <div style={kpiCard("#FFFFFF", "#E2E8F0", "#0F172A")}>
          <div style={kpiLabel}>Total Samples</div>
          <div style={kpiVal}>{counts.total}</div>
        </div>
        <div style={kpiCard("#EFF6FF", "#BFDBFE", "#1D4ED8")}>
          <div style={kpiLabel}>Planned</div>
          <div style={kpiVal}>{counts.planned}</div>
        </div>
        <div style={kpiCard("#FFFBEB", "#FDE68A", "#B45309")}>
          <div style={kpiLabel}>Under Production</div>
          <div style={kpiVal}>{counts.underProduction}</div>
        </div>
        <div style={kpiCard("#ECFDF5", "#A7F3D0", "#047857")}>
          <div style={kpiLabel}>Completed</div>
          <div style={kpiVal}>{counts.completed}</div>
        </div>
        <div style={kpiCard("#F5F3FF", "#DDD6FE", "#6D28D9")}>
          <div style={kpiLabel}>Approved</div>
          <div style={kpiVal}>{counts.approved}</div>
        </div>
        <div style={kpiCard("#FEF2F2", "#FECACA", "#DC2626")}>
          <div style={kpiLabel}>Not Approved</div>
          <div style={kpiVal}>{counts.notApproved}</div>
        </div>
      </div>

      {/* Filter Bar + Tracker Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            padding: "14px 20px",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
            {(["All", "Not Started", ...STAGES, "Approved", "Not Approved"] as const).map((st) => {
              const active = stageFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStageFilter(st)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    border: `1px solid ${active ? "#0F766E" : "#CBD5E1"}`,
                    background: active ? "#0F766E" : "#FFFFFF",
                    color: active ? "#FFFFFF" : "#334155",
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {st}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Sample or Buyer..."
            style={{
              height: 36,
              width: 220,
              padding: "0 12px",
              borderRadius: 8,
              border: "1px solid #CBD5E1",
              fontSize: 13,
              outline: "none",
            }}
          />
        </div>

        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            Loading sampling tracker...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No samples found in this stage.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  <th style={thStyle}>Image</th>
                  <th style={thStyle}>Sample No</th>
                  <th style={thStyle}>Buyer Name</th>
                  <th style={thStyle}>Sample Name</th>
                  <th style={thStyle}>Size</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Qty</th>
                  <th style={thStyle}>Completion Date</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Planned</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Under Production</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Completed</th>
                  <th style={{ ...thStyle, textAlign: "center" }}>Approved</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={tdStyle}>
                      {s.images?.[0] ? (
                        <img
                          src={s.images[0]}
                          alt={s.sampleName}
                          style={{
                            width: 48,
                            height: 48,
                            objectFit: "cover",
                            borderRadius: 8,
                            border: "1px solid #E2E8F0",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 8,
                            border: "1px dashed #CBD5E1",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 10,
                            color: "#94A3B8",
                          }}
                        >
                          No Img
                        </div>
                      )}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F766E" }}>{s.sampleNo}</td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{s.buyerName}</td>
                    <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>{s.sampleName}</td>
                    <td style={tdStyle}>{s.sampleSize || "—"}</td>
                    <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>{s.quantity}</td>
                    <td style={tdStyle}>{s.completionDate || "—"}</td>
                    {STAGES.map((stage) => {
                      const isSelected = s.status === stage;
                      const palette =
                        stage === "Completed"
                          ? { bg: "#047857", border: "#047857", lightBg: "#ECFDF5", lightText: "#047857" }
                          : stage === "Under Production"
                            ? { bg: "#D97706", border: "#D97706", lightBg: "#FFFBEB", lightText: "#B45309" }
                            : { bg: "#2563EB", border: "#2563EB", lightBg: "#EFF6FF", lightText: "#1D4ED8" };
                      return (
                        <td key={stage} style={{ ...tdStyle, textAlign: "center" }}>
                          <button
                            type="button"
                            disabled={updatingId === s.id}
                            onClick={() => handleStageChange(s, stage)}
                            style={{
                              padding: "6px 14px",
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              whiteSpace: "nowrap",
                              cursor: updatingId === s.id ? "wait" : "pointer",
                              border: `1px solid ${isSelected ? palette.border : "#CBD5E1"}`,
                              background: isSelected ? palette.bg : "#FFFFFF",
                              color: isSelected ? "#FFFFFF" : "#475569",
                              transition: "all 0.15s ease",
                            }}
                          >
                            {isSelected ? `✓ ${stage}` : stage}
                          </button>
                        </td>
                      );
                    })}
                    <td style={{ ...tdStyle, textAlign: "center" }}>
                      <select
                        disabled={updatingId === s.id}
                        value={s.status === "Approved" || s.status === "Not Approved" ? s.status : ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "Approved" || val === "Not Approved") {
                            updateSampleStatus(s, val);
                          } else {
                            updateSampleStatus(s, "Completed");
                          }
                        }}
                        style={{
                          padding: "6px 10px",
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: updatingId === s.id ? "wait" : "pointer",
                          outline: "none",
                          border: `1px solid ${
                            s.status === "Approved"
                              ? "#7C3AED"
                              : s.status === "Not Approved"
                                ? "#DC2626"
                                : "#CBD5E1"
                          }`,
                          background:
                            s.status === "Approved"
                              ? "#F5F3FF"
                              : s.status === "Not Approved"
                                ? "#FEF2F2"
                                : "#FFFFFF",
                          color:
                            s.status === "Approved"
                              ? "#6D28D9"
                              : s.status === "Not Approved"
                                ? "#DC2626"
                                : "#475569",
                        }}
                      >
                        <option value="">Select...</option>
                        <option value="Approved">Approved</option>
                        <option value="Not Approved">Not Approved</option>
                      </select>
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

const kpiCard = (bg: string, border: string, color: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  borderRadius: 12,
  padding: "16px 18px",
  color,
});

const kpiLabel: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.03em",
  opacity: 0.9,
};

const kpiVal: React.CSSProperties = {
  fontSize: 26,
  fontWeight: 800,
  marginTop: 6,
};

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
