import React, { useEffect, useMemo, useState } from "react";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";

export interface ManpowerLogRecord {
  id: string;
  logDate: string;
  factoryName: string;
  shiftName: string;
  operators: number;
  helpers: number;
  contractors: number;
  employees: number;
  remarks: string;
  createdBy?: string | null;
  updatedAt?: string;
}

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ManpowerDetailsPage() {
  const [logs, setLogs] = useState<ManpowerLogRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [factories, setFactories] = useState<string[]>([]);
  const [shifts, setShifts] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string>("");
  const [logDate, setLogDate] = useState<string>(todayYmd());
  const [factoryName, setFactoryName] = useState<string>("All Units");
  const [shiftName, setShiftName] = useState<string>("General");
  const [operators, setOperators] = useState<string>("");
  const [helpers, setHelpers] = useState<string>("");
  const [contractors, setContractors] = useState<string>("");
  const [employees, setEmployees] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [toast, setToast] = useState<string>("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadLogs = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/catalogue/manpower-logs");
      setLogs(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    masterDataApi
      .getFactories()
      .then((list: any[]) => {
        const names = (Array.isArray(list) ? list : [])
          .map((f) => String(f?.name || f?.factoryName || "").trim())
          .filter(Boolean);
        setFactories(names);
      })
      .catch(() => setFactories([]));
    axiosInstance
      .get("/shifts")
      .then((res) => {
        const list = res.data?.data || res.data || [];
        const names = (Array.isArray(list) ? list : [])
          .map((s: any) => String(s?.name || s?.shiftName || "").trim())
          .filter(Boolean);
        setShifts(names);
      })
      .catch(() => setShifts([]));
  }, []);

  const resetForm = () => {
    setEditingId("");
    setLogDate(todayYmd());
    setFactoryName("All Units");
    setShiftName("General");
    setOperators("");
    setHelpers("");
    setContractors("");
    setEmployees("");
    setRemarks("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logDate) return;
    setSaving(true);
    try {
      const payload = {
        logDate,
        factoryName,
        shiftName,
        operators: Number(operators) || 0,
        helpers: Number(helpers) || 0,
        contractors: Number(contractors) || 0,
        employees: Number(employees) || 0,
        remarks,
      };
      if (editingId) {
        await axiosInstance.put(`/catalogue/manpower-logs/${encodeURIComponent(editingId)}`, payload);
        showToast("Manpower entry updated");
      } else {
        await axiosInstance.post("/catalogue/manpower-logs", payload);
        showToast("Manpower entry saved");
      }
      resetForm();
      await loadLogs();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Could not save manpower entry.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (rec: ManpowerLogRecord) => {
    setEditingId(rec.id);
    setLogDate(rec.logDate);
    setFactoryName(rec.factoryName || "All Units");
    setShiftName(rec.shiftName || "General");
    setOperators(String(rec.operators));
    setHelpers(String(rec.helpers));
    setContractors(String(rec.contractors));
    setEmployees(String(rec.employees));
    setRemarks(rec.remarks || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (rec: ManpowerLogRecord) => {
    if (!confirm(`Delete manpower entry for ${rec.logDate} (${rec.factoryName})?`)) return;
    try {
      await axiosInstance.delete(`/catalogue/manpower-logs/${encodeURIComponent(rec.id)}`);
      if (editingId === rec.id) resetForm();
      await loadLogs();
      showToast("Manpower entry deleted");
    } catch {
      alert("Could not delete entry.");
    }
  };

  // Summary for today (or latest logged date)
  const latestSummary = useMemo(() => {
    const today = todayYmd();
    const todayRows = logs.filter((l) => l.logDate === today);
    const targetDate = todayRows.length > 0 ? today : logs[0]?.logDate || today;
    const rows = logs.filter((l) => l.logDate === targetDate);
    const op = rows.reduce((s, r) => s + r.operators, 0);
    const hp = rows.reduce((s, r) => s + r.helpers, 0);
    const ct = rows.reduce((s, r) => s + r.contractors, 0);
    const emp = rows.reduce((s, r) => s + r.employees, 0);
    const labour = op + hp + ct;
    return { targetDate, op, hp, ct, labour, emp, total: labour + emp };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.logDate.toLowerCase().includes(q) ||
        l.factoryName.toLowerCase().includes(q) ||
        l.shiftName.toLowerCase().includes(q) ||
        l.remarks.toLowerCase().includes(q)
    );
  }, [logs, search]);

  const formLabourTotal = (Number(operators) || 0) + (Number(helpers) || 0) + (Number(contractors) || 0);
  const formGrandTotal = formLabourTotal + (Number(employees) || 0);

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    height: 40,
    padding: "0 12px",
    border: "1px solid #CBD5E1",
    borderRadius: 8,
    fontSize: 13.5,
    color: "#0F172A",
    background: "#FFFFFF",
    outline: "none",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 12.5,
    fontWeight: 600,
    color: "#334155",
    marginBottom: 5,
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "26px 34px 64px",
        maxWidth: 1320,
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

      {/* Header */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ fontSize: 13, color: "#64748B", marginBottom: 6 }}>
          HR <span style={{ margin: "0 6px", color: "#CBD5E1" }}>/</span>
          <span style={{ color: "#0F172A", fontWeight: 500 }}>Manpower Details</span>
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 6px", letterSpacing: "-0.02em" }}>
          Manpower Details
        </h1>
        <p style={{ color: "#64748B", fontSize: 14, margin: 0 }}>
          Record and track daily factory manpower split into <strong>Labour</strong> (Operators, Helpers, Contractors) and{" "}
          <strong>Employees</strong>. Updates automatically reflect on the Directors Dashboard.
        </p>
      </div>

      {/* Live Summary KPI Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "18px 20px", borderTop: "3px solid #0F172A" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#64748B", textTransform: "uppercase" }}>Total Present ({latestSummary.targetDate})</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#0F172A", marginTop: 6 }}>{latestSummary.total}</div>
        </div>
        <div style={{ background: "#FFFFFF", border: "1px solid #FED7AA", borderRadius: 12, padding: "18px 20px", borderTop: "3px solid #EA580C" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#9A3412", textTransform: "uppercase" }}>Total Labour</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#EA580C", marginTop: 6 }}>{latestSummary.labour}</div>
          <div style={{ fontSize: 12, color: "#64748B", marginTop: 4 }}>
            Op: {latestSummary.op} • Helper: {latestSummary.hp} • Contr: {latestSummary.ct}
          </div>
        </div>
        <div style={{ background: "#FFFFFF", border: "1px solid #C7D2FE", borderRadius: 12, padding: "18px 20px", borderTop: "3px solid #4338CA" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#3730A3", textTransform: "uppercase" }}>Total Employees</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#4338CA", marginTop: 6 }}>{latestSummary.emp}</div>
        </div>
      </div>

      {/* Entry Form */}
      <form
        onSubmit={handleSave}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 26,
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
            {editingId ? "Edit Manpower Entry" : "Add Daily Manpower Entry"}
          </h2>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#334155", background: "#F8FAFC", padding: "5px 12px", borderRadius: 8, border: "1px solid #E2E8F0" }}>
            Labour: <span style={{ color: "#EA580C" }}>{formLabourTotal}</span> &nbsp;|&nbsp; Employees:{" "}
            <span style={{ color: "#4338CA" }}>{Number(employees) || 0}</span> &nbsp;|&nbsp; Total:{" "}
            <span style={{ color: "#0F172A" }}>{formGrandTotal}</span>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 14,
            marginBottom: 16,
          }}
        >
          <div>
            <label style={labelStyle}>Date *</label>
            <input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} required style={inputStyle} />
          </div>
          <div>
            <label style={labelStyle}>Factory / Unit</label>
            <select data-no-enhance="true" value={factoryName} onChange={(e) => setFactoryName(e.target.value)} style={inputStyle}>
              <option value="All Units">All Units</option>
              {factories.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Shift</label>
            <select data-no-enhance="true" value={shiftName} onChange={(e) => setShiftName(e.target.value)} style={inputStyle}>
              <option value="General">General</option>
              {shifts.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Operators</label>
            <input
              type="text"
              inputMode="numeric"
              value={operators}
              onChange={(e) => setOperators(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter count"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Helpers</label>
            <input
              type="text"
              inputMode="numeric"
              value={helpers}
              onChange={(e) => setHelpers(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter count"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Contractors</label>
            <input
              type="text"
              inputMode="numeric"
              value={contractors}
              onChange={(e) => setContractors(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter count"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Employees</label>
            <input
              type="text"
              inputMode="numeric"
              value={employees}
              onChange={(e) => setEmployees(e.target.value.replace(/\D/g, ""))}
              placeholder="Enter count"
              style={inputStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Remarks</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional notes" style={inputStyle} />
          </div>
        </div>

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
            }}
          >
            {saving ? "Saving..." : editingId ? "Update Entry" : "Save Manpower Entry"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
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
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      {/* Manpower History Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 14,
          overflow: "hidden",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            padding: "15px 20px",
            borderBottom: "1px solid #F1F5F9",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ fontSize: 15.5, fontWeight: 700 }}>
            Manpower Records <span style={{ color: "#64748B", fontWeight: 500 }}>({filteredLogs.length})</span>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search date, factory, shift or remarks"
            style={{ ...inputStyle, width: 260, height: 36 }}
          />
        </div>

        {loading ? (
          <div style={{ padding: 36, textAlign: "center", color: "#64748B" }}>Loading manpower records...</div>
        ) : filteredLogs.length === 0 ? (
          <div style={{ padding: 36, textAlign: "center", color: "#64748B", fontSize: 14 }}>
            No manpower entries logged yet. Add today&apos;s manpower entry above.
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
              <thead>
                <tr style={{ background: "#F8FAFC" }}>
                  {[
                    "Date",
                    "Factory / Unit",
                    "Shift",
                    "Operators",
                    "Helpers",
                    "Contractors",
                    "Total Labour",
                    "Employees",
                    "Grand Total",
                    "Remarks",
                    "Actions",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "11px 14px",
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
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((rec) => {
                  const lab = rec.operators + rec.helpers + rec.contractors;
                  const tot = lab + rec.employees;
                  return (
                    <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "11px 14px", fontWeight: 600, whiteSpace: "nowrap" }}>{rec.logDate}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.factoryName}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.shiftName}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.operators}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.helpers}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.contractors}</td>
                      <td style={{ padding: "11px 14px", fontWeight: 700, color: "#EA580C" }}>{lab}</td>
                      <td style={{ padding: "11px 14px", fontWeight: 700, color: "#4338CA" }}>{rec.employees}</td>
                      <td style={{ padding: "11px 14px", fontWeight: 800 }}>{tot}</td>
                      <td style={{ padding: "11px 14px", color: "#64748B", maxWidth: 200 }}>{rec.remarks || "—"}</td>
                      <td style={{ padding: "11px 14px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => handleEdit(rec)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #C7D2FE",
                            background: "#EEF2FF",
                            color: "#3730A3",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                            marginRight: 6,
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
                            fontSize: 12.5,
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
