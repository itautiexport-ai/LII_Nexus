import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";

interface IndentLineItem {
  itemCode?: string;
  itemDescription: string;
  specification: string;
  uom: string;
  requiredQty: string;
  remarks: string;
}

interface IndentRecord {
  id: string;
  indentNo: string;
  indentDate: string;
  requiredBy: string;
  department: string;
  projectJobNo: string;
  purposes: string[];
  purposeOther: string;
  priority: "Normal" | "High" | "Urgent";
  items: IndentLineItem[];
  remarks: string;
  requestedByName: string;
  requestedByDesignation: string;
  deptHeadName: string;
  deptHeadDesignation: string;
  approvalStatus: "" | "Approved" | "Rejected";
  approvalDate: string;
  poCreated?: boolean;
  poNo?: string;
  createdAt?: string;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return "—";
  const parts = iso.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export default function ListOfIndentsPage() {
  const navigate = useNavigate();
  const [indents, setIndents] = useState<IndentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("");
  const [busyId, setBusyId] = useState("");
  const [viewing, setViewing] = useState<IndentRecord | null>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadIndents = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/purchase/indents");
      setIndents(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      console.error("Failed to load indents:", err);
      setIndents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIndents();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return indents.filter((rec) => {
      const statusVal = rec.approvalStatus || "Pending";
      if (approvalFilter && statusVal !== approvalFilter) return false;
      if (!q) return true;
      const itemsText = (rec.items || [])
        .map((it) => `${it.itemDescription || ""} ${it.specification || ""} ${it.uom || ""}`)
        .join(" ");
      const hay = [
        rec.indentNo,
        rec.department,
        rec.projectJobNo,
        rec.priority,
        rec.requestedByName,
        rec.deptHeadName,
        rec.poNo,
        itemsText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [indents, search, approvalFilter]);

  const handleApprovalChange = async (rec: IndentRecord, nextStatus: string) => {
    const normalized = nextStatus === "Approved" || nextStatus === "Rejected" ? nextStatus : "";
    setBusyId(`${rec.id}:approval`);
    try {
      const res = await axiosInstance.patch(
        `/purchase/indents/${encodeURIComponent(rec.id)}/approval`,
        { status: normalized }
      );
      const updated: IndentRecord | null = res.data?.data || null;
      if (updated) {
        setIndents((prev) => prev.map((it) => (it.id === rec.id ? updated : it)));
      } else {
        await loadIndents();
      }
      showToast(
        normalized
          ? `Indent ${rec.indentNo} marked as ${normalized}.`
          : `Indent ${rec.indentNo} reset to Pending.`
      );
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to update approval status.");
    } finally {
      setBusyId("");
    }
  };

  const handleCreatePo = async (rec: IndentRecord) => {
    if (rec.approvalStatus !== "Approved") {
      alert("Please approve this Indent before creating a Purchase Order.");
      return;
    }
    setBusyId(`${rec.id}:po`);
    try {
      const res = await axiosInstance.post(
        `/purchase/indents/${encodeURIComponent(rec.id)}/create-po`
      );
      const updated: IndentRecord | null = res.data?.data || null;
      if (updated) {
        setIndents((prev) => prev.map((it) => (it.id === rec.id ? updated : it)));
        showToast(`Purchase Order ${updated.poNo} created for ${rec.indentNo}!`);
      } else {
        await loadIndents();
      }
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to create Purchase Order.");
    } finally {
      setBusyId("");
    }
  };

  const handleDelete = async (rec: IndentRecord) => {
    if (!window.confirm(`Delete Indent "${rec.indentNo}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/indents/${encodeURIComponent(rec.id)}`);
      setIndents((prev) => prev.filter((it) => it.id !== rec.id));
      showToast(`Deleted ${rec.indentNo}`);
    } catch {
      alert("Failed to delete Indent.");
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "22px 28px 60px",
        maxWidth: 1520,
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
            zIndex: 1300,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            boxShadow: "0 10px 24px rgba(0,0,0,0.22)",
          }}
        >
          ✓ {toast}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800, color: "#0F172A" }}>
          List of Indent ({filtered.length})
        </h1>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={loadIndents}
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
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "12px 16px",
          marginBottom: 18,
        }}
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Indent No., Department, Job No., Item, Requested By..."
          style={{
            height: 36,
            flex: "1 1 260px",
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            outline: "none",
          }}
        />
        <select
          value={approvalFilter}
          onChange={(e) => setApprovalFilter(e.target.value)}
          style={{
            height: 36,
            padding: "0 12px",
            borderRadius: 8,
            border: "1px solid #CBD5E1",
            fontSize: 13,
            background: "#FFFFFF",
            color: "#0F172A",
            outline: "none",
          }}
        >
          <option value="">All Approval Status</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      {/* Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          overflow: "hidden",
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table
            data-no-enhance="true"
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 1620, fontSize: 13 }}
          >
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={thStyle}>Indent No.</th>
                <th style={thStyle}>Indent Date</th>
                <th style={thStyle}>Required By</th>
                <th style={thStyle}>Department</th>
                <th style={thStyle}>Project / Job No.</th>
                <th style={thStyle}>Priority</th>
                <th style={thStyle}>Requested By</th>
                <th style={thStyle}>Item Code</th>
                <th style={thStyle}>Item Name</th>
                <th style={thStyle}>Description</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Required Qty</th>
                <th style={{ ...thStyle, textAlign: "center" }}>UOM</th>
                <th style={{ ...thStyle, textAlign: "center" }}>Actions</th>
                <th style={{ ...thStyle, textAlign: "center", minWidth: 145 }}>Approval</th>
                <th style={{ ...thStyle, textAlign: "center", minWidth: 155 }}>Purchase Order</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={15} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    Loading indents...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={15} style={{ padding: 36, textAlign: "center", color: "#64748B" }}>
                    No indents found. Create one from <strong>Indent Creation</strong>.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const isApproved = rec.approvalStatus === "Approved";
                  const isRejected = rec.approvalStatus === "Rejected";
                  const isApprovalBusy = busyId === `${rec.id}:approval`;
                  const isPoBusy = busyId === `${rec.id}:po`;
                  const lineItems: IndentLineItem[] =
                    rec.items && rec.items.length > 0
                      ? rec.items
                      : [
                          {
                            itemCode: "",
                            itemDescription: "",
                            specification: "",
                            uom: "",
                            requiredQty: "",
                            remarks: "",
                          },
                        ];
                  const rowSpan = lineItems.length;

                  return (
                    <React.Fragment key={rec.id}>
                      {lineItems.map((it, idx) => {
                        const isFirst = idx === 0;
                        const isLast = idx === lineItems.length - 1;
                        return (
                          <tr
                            key={`${rec.id}__${idx}`}
                            style={{
                              borderBottom: isLast ? "2px solid #E2E8F0" : "1px solid #F1F5F9",
                            }}
                          >
                            {isFirst && (
                              <>
                                <td
                                  rowSpan={rowSpan}
                                  style={{ ...tdStyle, fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}
                                >
                                  {rec.indentNo}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                                  {formatDisplayDate(rec.indentDate)}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                                  {formatDisplayDate(rec.requiredBy)}
                                </td>
                                <td rowSpan={rowSpan} style={{ ...tdStyle, fontWeight: 600 }}>
                                  {rec.department || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={tdStyle}>
                                  {rec.projectJobNo || "—"}
                                </td>
                                <td rowSpan={rowSpan} style={tdStyle}>
                                  <span
                                    style={{
                                      padding: "3px 9px",
                                      borderRadius: 999,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      background:
                                        rec.priority === "Urgent"
                                          ? "#FEE2E2"
                                          : rec.priority === "High"
                                          ? "#FEF3C7"
                                          : "#F1F5F9",
                                      color:
                                        rec.priority === "Urgent"
                                          ? "#B91C1C"
                                          : rec.priority === "High"
                                          ? "#B45309"
                                          : "#334155",
                                    }}
                                  >
                                    {rec.priority || "Normal"}
                                  </span>
                                </td>
                                <td rowSpan={rowSpan} style={tdStyle}>
                                  <div style={{ fontWeight: 600 }}>{rec.requestedByName || "—"}</div>
                                  {rec.requestedByDesignation && (
                                    <div style={{ fontSize: 11, color: "#64748B" }}>
                                      {rec.requestedByDesignation}
                                    </div>
                                  )}
                                </td>
                              </>
                            )}

                            {/* Separate Requirement Columns */}
                            <td
                              style={{
                                ...tdStyle,
                                fontFamily: "monospace",
                                fontWeight: 700,
                                color: "#0F766E",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {it.itemCode || "—"}
                            </td>
                            <td style={{ ...tdStyle, fontWeight: 600, color: "#0F172A" }}>
                              {it.itemDescription || "—"}
                            </td>
                            <td style={tdStyle}>{it.specification || "—"}</td>
                            <td
                              style={{
                                ...tdStyle,
                                textAlign: "center",
                                fontWeight: 700,
                                color: "#0F172A",
                              }}
                            >
                              {it.requiredQty || "—"}
                            </td>
                            <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600 }}>
                              {it.uom || "—"}
                            </td>

                            {isFirst && (
                              <>
                                <td
                                  rowSpan={rowSpan}
                                  style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}
                                >
                                  <div style={{ display: "inline-flex", gap: 6 }}>
                                    <button
                                      type="button"
                                      onClick={() => setViewing(rec)}
                                      style={{
                                        padding: "5px 10px",
                                        borderRadius: 6,
                                        border: "1px solid #CBD5E1",
                                        background: "#F8FAFC",
                                        color: "#0F172A",
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: "pointer",
                                      }}
                                    >
                                      View
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(`/admin/purchase/indent/${encodeURIComponent(rec.id)}`)
                                      }
                                      style={{
                                        padding: "5px 10px",
                                        borderRadius: 6,
                                        border: "1px solid #BFDBFE",
                                        background: "#EFF6FF",
                                        color: "#1D4ED8",
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: "pointer",
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(rec)}
                                      style={{
                                        padding: "5px 10px",
                                        borderRadius: 6,
                                        border: "1px solid #FECACA",
                                        background: "#FEF2F2",
                                        color: "#DC2626",
                                        fontSize: 12,
                                        fontWeight: 600,
                                        cursor: "pointer",
                                      }}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>

                                {/* Approval Column */}
                                <td
                                  rowSpan={rowSpan}
                                  style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}
                                >
                                  <select
                                    disabled={isApprovalBusy || Boolean(rec.poCreated)}
                                    value={rec.approvalStatus || "Pending"}
                                    onChange={(e) => handleApprovalChange(rec, e.target.value)}
                                    style={{
                                      height: 32,
                                      padding: "0 10px",
                                      borderRadius: 7,
                                      border: isApproved
                                        ? "1px solid #16A34A"
                                        : isRejected
                                        ? "1px solid #DC2626"
                                        : "1px solid #CBD5E1",
                                      background: isApproved
                                        ? "#DCFCE7"
                                        : isRejected
                                        ? "#FEE2E2"
                                        : "#FFFFFF",
                                      color: isApproved
                                        ? "#166534"
                                        : isRejected
                                        ? "#991B1B"
                                        : "#334155",
                                      fontSize: 12.5,
                                      fontWeight: 700,
                                      outline: "none",
                                      cursor: rec.poCreated ? "not-allowed" : "pointer",
                                    }}
                                  >
                                    <option value="Pending">Pending</option>
                                    <option value="Approved">Approved</option>
                                    <option value="Rejected">Rejected</option>
                                  </select>
                                </td>

                                {/* Purchase Order Column (Seized until Approved) */}
                                <td
                                  rowSpan={rowSpan}
                                  style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}
                                >
                                  {rec.poCreated && rec.poNo ? (
                                    <span
                                      style={{
                                        display: "inline-block",
                                        padding: "5px 11px",
                                        borderRadius: 7,
                                        background: "#ECFDF5",
                                        border: "1px solid #6EE7B7",
                                        color: "#065F46",
                                        fontSize: 12,
                                        fontWeight: 700,
                                      }}
                                    >
                                      ✓ {rec.poNo}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!isApproved || isPoBusy}
                                      onClick={() => handleCreatePo(rec)}
                                      title={
                                        isApproved
                                          ? "Create Purchase Order"
                                          : "Locked: Approve Indent first to create Purchase Order"
                                      }
                                      style={{
                                        height: 32,
                                        padding: "0 12px",
                                        borderRadius: 7,
                                        border: isApproved ? "none" : "1px solid #CBD5E1",
                                        background: isApproved ? "#0F766E" : "#F1F5F9",
                                        color: isApproved ? "#FFFFFF" : "#94A3B8",
                                        fontSize: 12,
                                        fontWeight: 700,
                                        cursor: !isApproved || isPoBusy ? "not-allowed" : "pointer",
                                      }}
                                    >
                                      {isPoBusy
                                        ? "Creating..."
                                        : isApproved
                                        ? "Create PO"
                                        : "🔒 Create PO"}
                                    </button>
                                  )}
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Modal */}
      {viewing && (
        <div
          onClick={() => setViewing(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1400,
            background: "rgba(15, 23, 42, 0.55)",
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
              borderRadius: 12,
              width: "100%",
              maxWidth: 840,
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "20px 24px",
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.3)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 14,
              }}
            >
              <div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                  Indent Request — {viewing.indentNo}
                </div>
                <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
                  Date: {formatDisplayDate(viewing.indentDate)} • Required By:{" "}
                  {formatDisplayDate(viewing.requiredBy)} • Dept: {viewing.department || "—"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 7,
                  border: "1px solid #CBD5E1",
                  background: "#F8FAFC",
                  color: "#334155",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Close
              </button>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 10,
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: 12,
                fontSize: 12.5,
                marginBottom: 14,
              }}
            >
              <div>
                <strong>Project / Job No.:</strong> {viewing.projectJobNo || "—"}
              </div>
              <div>
                <strong>Purpose:</strong>{" "}
                {(viewing.purposes || []).join(", ") || "—"}
                {viewing.purposeOther ? ` (${viewing.purposeOther})` : ""}
              </div>
              <div>
                <strong>Priority:</strong> {viewing.priority || "Normal"}
              </div>
              <div>
                <strong>Requested By:</strong> {viewing.requestedByName || "—"}{" "}
                {viewing.requestedByDesignation ? `(${viewing.requestedByDesignation})` : ""}
              </div>
              <div>
                <strong>Department Head:</strong> {viewing.deptHeadName || "—"}{" "}
                {viewing.deptHeadDesignation ? `(${viewing.deptHeadDesignation})` : ""}
              </div>
              <div>
                <strong>Approval Status:</strong> {viewing.approvalStatus || "Pending"}
              </div>
            </div>

            <table
              data-no-enhance="true"
              style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, marginBottom: 12 }}
            >
              <thead>
                <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                  <th style={{ padding: "8px 10px", textAlign: "center" }}>Sr. No.</th>
                  <th style={{ padding: "8px 10px", textAlign: "center" }}>Item Code</th>
                  <th style={{ padding: "8px 10px", textAlign: "left" }}>Item Name</th>
                  <th style={{ padding: "8px 10px", textAlign: "left" }}>Description</th>
                  <th style={{ padding: "8px 10px", textAlign: "center" }}>UOM</th>
                  <th style={{ padding: "8px 10px", textAlign: "center" }}>Required Qty</th>
                  <th style={{ padding: "8px 10px", textAlign: "left" }}>Remarks</th>
                </tr>
              </thead>
              <tbody>
                {(viewing.items || []).map((it, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #E2E8F0" }}>
                    <td style={{ padding: "8px 10px", textAlign: "center", fontWeight: 700 }}>
                      {i + 1}
                    </td>
                    <td style={{ padding: "8px 10px", textAlign: "center", fontFamily: "monospace", fontWeight: 600 }}>
                      {it.itemCode || "—"}
                    </td>
                    <td style={{ padding: "8px 10px", fontWeight: 600 }}>{it.itemDescription || "—"}</td>
                    <td style={{ padding: "8px 10px" }}>{it.specification || "—"}</td>
                    <td style={{ padding: "8px 10px", textAlign: "center" }}>{it.uom || "—"}</td>
                    <td style={{ padding: "8px 10px", textAlign: "center", fontWeight: 700 }}>
                      {it.requiredQty || "0"}
                    </td>
                    <td style={{ padding: "8px 10px" }}>{it.remarks || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {viewing.remarks && (
              <div style={{ fontSize: 12.5, color: "#334155" }}>
                <strong>Remarks:</strong> {viewing.remarks}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "11px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "top",
};
