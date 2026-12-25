import React, { useEffect, useState } from "react";
import { machineEfficiencyApi, MachineTarget } from "../../machineefficiency/api/machineEfficiencyApi";
import { masterDataApi, Uom } from "../api/masterDataApi";
import { axiosInstance } from "../../../../services/api/axiosInstance";

interface TargetFormState {
  machineId: string;
  size: string;
  target: string;
  uom: string;
  processOperationNo: string;
  processDescription: string;
  linkedProcess: string;
  workingHoursPerShift: string;
  plannedDowntimePerShift: string;
  identicalMachines: string;
  shiftsPerDay: string;
  daysPerWeek: string;
  weeksPerYear: string;
  totalAvailableHoursDay: string;
  totalAvailableHoursWeek: string;
}

function emptyForm(defaultUom = "Pieces"): TargetFormState {
  return {
    machineId: "",
    size: "",
    target: "",
    uom: defaultUom,
    processOperationNo: "",
    processDescription: "",
    linkedProcess: "",
    workingHoursPerShift: "",
    plannedDowntimePerShift: "",
    identicalMachines: "",
    shiftsPerDay: "",
    daysPerWeek: "",
    weeksPerYear: "",
    totalAvailableHoursDay: "",
    totalAvailableHoursWeek: "",
  };
}

function toNumOrNull(val: string): number | null {
  const s = val.trim();
  if (!s) return null;
  const n = Number(s);
  return isNaN(n) ? null : n;
}

function sanitizeDecimal(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join("")}` : cleaned;
}

function recalcAvailableTimes(next: TargetFormState): TargetFormState {
  const wh = toNumOrNull(next.workingHoursPerShift);
  const dt = toNumOrNull(next.plannedDowntimePerShift) ?? 0;
  const nbr = toNumOrNull(next.identicalMachines);
  const shifts = toNumOrNull(next.shiftsPerDay);
  const days = toNumOrNull(next.daysPerWeek);

  if (wh !== null && nbr !== null && shifts !== null) {
    const netShiftHours = Math.max(0, wh - dt);
    const perDay = Number((netShiftHours * nbr * shifts).toFixed(2));
    next.totalAvailableHoursDay = String(perDay);
    if (days !== null) {
      next.totalAvailableHoursWeek = String(Number((perDay * days).toFixed(2)));
    }
  }
  return next;
}

export default function MachineTargetsPage() {
  const [targets, setTargets] = useState<MachineTarget[]>([]);
  const [uoms, setUoms] = useState<Uom[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<TargetFormState>(() => emptyForm("Pieces"));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [targetsData, uomsData] = await Promise.all([
        machineEfficiencyApi.listTargets(),
        masterDataApi.getUoms(),
      ]);
      setTargets(targetsData);
      setUoms(uomsData);

      if (uomsData.length > 0 && !form.uom) {
        setForm((f) => ({ ...f, uom: uomsData[0].name }));
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const updateTimeField = (key: keyof TargetFormState, value: string, isInt = false) => {
    const cleaned = isInt ? value.replace(/\D/g, "") : sanitizeDecimal(value);
    setForm((prev) => recalcAvailableTimes({ ...prev, [key]: cleaned }));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const extraFields = {
      processOperationNo: form.processOperationNo.trim() || null,
      processDescription: form.processDescription.trim() || null,
      linkedProcess: form.linkedProcess.trim() || null,
      workingHoursPerShift: toNumOrNull(form.workingHoursPerShift),
      plannedDowntimePerShift: toNumOrNull(form.plannedDowntimePerShift),
      identicalMachines: toNumOrNull(form.identicalMachines) !== null ? Math.round(Number(form.identicalMachines)) : null,
      shiftsPerDay: toNumOrNull(form.shiftsPerDay),
      daysPerWeek: toNumOrNull(form.daysPerWeek),
      weeksPerYear: toNumOrNull(form.weeksPerYear),
      totalAvailableHoursDay: toNumOrNull(form.totalAvailableHoursDay),
      totalAvailableHoursWeek: toNumOrNull(form.totalAvailableHoursWeek),
    };

    try {
      if (editingId) {
        await machineEfficiencyApi.updateTarget(editingId, {
          target: Number(form.target),
          uom: form.uom,
          ...extraFields,
        });
        setEditingId(null);
      } else {
        await machineEfficiencyApi.createTarget({
          machineId: form.machineId,
          size: form.size,
          target: Number(form.target),
          uom: form.uom,
          ...extraFields,
        });
      }
      setForm(emptyForm(uoms.length > 0 ? uoms[0].name : "Pieces"));
      loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || err?.response?.data?.error || `Failed to ${editingId ? "update" : "add"} target.`);
    } finally {
      setSubmitting(false);
    }
  }

  function handleEdit(t: MachineTarget) {
    setForm({
      machineId: t.machineId || "",
      size: t.size,
      target: t.target.toString(),
      uom: t.uom,
      processOperationNo: t.processOperationNo || "",
      processDescription: t.processDescription || "",
      linkedProcess: t.linkedProcess || "",
      workingHoursPerShift: t.workingHoursPerShift != null ? String(t.workingHoursPerShift) : "",
      plannedDowntimePerShift: t.plannedDowntimePerShift != null ? String(t.plannedDowntimePerShift) : "",
      identicalMachines: t.identicalMachines != null ? String(t.identicalMachines) : "",
      shiftsPerDay: t.shiftsPerDay != null ? String(t.shiftsPerDay) : "",
      daysPerWeek: t.daysPerWeek != null ? String(t.daysPerWeek) : "",
      weeksPerYear: t.weeksPerYear != null ? String(t.weeksPerYear) : "",
      totalAvailableHoursDay: t.totalAvailableHoursDay != null ? String(t.totalAvailableHoursDay) : "",
      totalAvailableHoursWeek: t.totalAvailableHoursWeek != null ? String(t.totalAvailableHoursWeek) : "",
    });
    setEditingId(t.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm(uoms.length > 0 ? uoms[0].name : "Pieces"));
    setError(null);
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Are you sure you want to delete this target?")) return;
    try {
      await machineEfficiencyApi.deleteTarget(id);
      loadData();
    } catch (err) {
      console.error("Failed to delete target", err);
    }
  }

  const renderUnitInput = (
    label: string,
    unit: string,
    value: string,
    onChange: (v: string) => void,
    placeholder?: string,
    highlight?: boolean
  ) => (
    <div style={styles.field}>
      <label style={styles.label}>{label}</label>
      <div style={{ display: "flex", alignItems: "center" }}>
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || `Enter ${unit}`}
          style={{
            ...styles.input,
            flex: 1,
            minWidth: 0,
            borderRadius: "6px 0 0 6px",
            borderRight: "none",
            background: highlight ? "#F0FDF4" : "#FFFFFF",
            fontWeight: highlight ? 700 : 400,
          }}
        />
        <span
          style={{
            height: 38,
            display: "inline-flex",
            alignItems: "center",
            padding: "0 10px",
            fontSize: 12,
            fontWeight: 600,
            color: highlight ? "#166534" : "#475569",
            background: highlight ? "#DCFCE7" : "#F1F5F9",
            border: "1px solid #d1d5db",
            borderRadius: "0 6px 6px 0",
            whiteSpace: "nowrap",
          }}
        >
          {unit}
        </span>
      </div>
    </div>
  );

  return (
    <div data-no-enhance="true" style={styles.container}>
      <h2 style={styles.title}>Machine Targets (Master Data)</h2>

      <div style={styles.card}>
        <h3 style={styles.cardTitle}>{editingId ? "Edit Target" : "Add New Target"}</h3>
        <form onSubmit={handleSubmit}>
          {/* Primary Machine Target Fields */}
          <div style={styles.grid4}>
            <div style={styles.field}>
              <label style={styles.label}>Machine *</label>
              <MachineSelect
                value={form.machineId}
                onChange={(val) => setForm({ ...form, machineId: val })}
                disabled={!!editingId}
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Size *</label>
              <input
                style={styles.input}
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
                placeholder="e.g. 5x5, Large, etc."
                required
                disabled={!!editingId}
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Target Value *</label>
              <input
                style={styles.input}
                type="text"
                inputMode="decimal"
                value={form.target}
                onChange={(e) => setForm({ ...form, target: sanitizeDecimal(e.target.value) })}
                placeholder="Target amount"
                required
              />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>UOM *</label>
              <select
                style={styles.input}
                value={form.uom}
                onChange={(e) => setForm({ ...form, uom: e.target.value })}
                required
              >
                <option value="" disabled>
                  Select UOM
                </option>
                {uoms.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Factory Working Standard (Time) Section */}
          <div style={styles.sectionBox}>
            <div style={styles.sectionHeaderGreen}>Factory Working Standard (Time)</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
              {renderUnitInput(
                "Working hours/shift",
                "hours",
                form.workingHoursPerShift,
                (v) => updateTimeField("workingHoursPerShift", v)
              )}
              {renderUnitInput(
                "Planned downtime hours/shift",
                "hours",
                form.plannedDowntimePerShift,
                (v) => updateTimeField("plannedDowntimePerShift", v)
              )}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
            {editingId && (
              <button type="button" onClick={cancelEdit} style={styles.cancelBtn} disabled={submitting}>
                Cancel
              </button>
            )}
            <button type="submit" style={styles.submitBtn} disabled={submitting}>
              {submitting ? "Saving..." : editingId ? "Update Target" : "Add Target"}
            </button>
          </div>
        </form>
        {error && <p style={styles.error}>{error}</p>}
      </div>

      <div style={styles.card}>
        <h3 style={styles.cardTitle}>Existing Targets ({targets.length})</h3>
        {loading ? (
          <p>Loading...</p>
        ) : targets.length === 0 ? (
          <p style={{ color: "#64748B" }}>No targets found.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table data-no-enhance="true" style={styles.table}>
              <thead>
                <tr style={styles.trHead}>
                  <th style={styles.th}>Machine</th>
                  <th style={styles.th}>Size</th>
                  <th style={styles.th}>Target</th>
                  <th style={styles.th}>UOM</th>
                  <th style={styles.th}>Work Hrs/Shift</th>
                  <th style={styles.th}>Planned Downtime/Shift</th>
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {targets.map((t) => (
                  <tr key={t.id} style={styles.tr}>
                    <td style={{ ...styles.td, fontWeight: 600, color: "#0F172A" }}>{t.machineName || t.machineId}</td>
                    <td style={styles.td}>{t.size}</td>
                    <td style={{ ...styles.td, fontWeight: 700 }}>{t.target}</td>
                    <td style={styles.td}>{t.uom}</td>
                    <td style={styles.td}>{t.workingHoursPerShift ?? "—"}</td>
                    <td style={styles.td}>{t.plannedDowntimePerShift ?? "—"}</td>
                    <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                      <button type="button" onClick={() => handleEdit(t)} style={styles.editBtn} title="Edit">
                        ✏️
                      </button>
                      <button type="button" onClick={() => handleDelete(t.id)} style={styles.deleteBtn} title="Delete">
                        🗑️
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

function MachineSelect({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [machines, setMachines] = useState<any[]>([]);

  useEffect(() => {
    axiosInstance.get("/machines").then((r) => setMachines(r.data.data || r.data)).catch(console.error);
  }, []);

  return (
    <select style={styles.input} value={value} onChange={(e) => onChange(e.target.value)} required disabled={disabled}>
      <option value="" disabled>
        Select Machine
      </option>
      {machines.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: "24px 32px", background: "#f8fafc", minHeight: "100vh", fontFamily: "'Inter', system-ui, sans-serif" },
  title: { fontSize: 24, fontWeight: 800, marginBottom: 20, color: "#0f172a" },
  card: { background: "#fff", padding: 24, borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 1px 3px rgba(0,0,0,0.05)", marginBottom: 24 },
  cardTitle: { fontSize: 16, fontWeight: 700, marginBottom: 16, color: "#0f172a" },
  grid4: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 },
  grid3: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 },
  sectionBox: { marginTop: 20, border: "1px solid #e2e8f0", borderRadius: 10, padding: "16px 18px", background: "#fafbfd" },
  sectionHeaderBlue: { fontSize: 13, fontWeight: 700, color: "#1e40af", background: "#dbeafe", display: "inline-block", padding: "4px 12px", borderRadius: 6, marginBottom: 14 },
  sectionHeaderGreen: { fontSize: 13, fontWeight: 700, color: "#166534", background: "#dcfce7", display: "inline-block", padding: "4px 12px", borderRadius: 6, marginBottom: 14 },
  field: { display: "flex", flexDirection: "column", gap: 6 },
  label: { fontSize: 12.5, fontWeight: 600, color: "#334155" },
  input: { height: 38, padding: "0 12px", border: "1px solid #cbd5e1", borderRadius: 6, fontSize: 13.5, color: "#0f172a", background: "#ffffff", boxSizing: "border-box", outline: "none" },
  submitBtn: { height: 40, padding: "0 22px", background: "#2563eb", color: "#fff", border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13.5, cursor: "pointer" },
  cancelBtn: { height: 40, padding: "0 18px", background: "#f1f5f9", color: "#334155", border: "1px solid #cbd5e1", borderRadius: 8, fontWeight: 600, fontSize: 13.5, cursor: "pointer" },
  error: { color: "#dc2626", marginTop: 12, fontSize: 13, fontWeight: 500 },
  table: { width: "100%", borderCollapse: "collapse" },
  trHead: { borderBottom: "2px solid #e2e8f0", background: "#f8fafc", textAlign: "left" },
  th: { padding: "10px 12px", fontSize: 12, fontWeight: 700, color: "#475569", whiteSpace: "nowrap" },
  tr: { borderBottom: "1px solid #f1f5f9" },
  td: { padding: "10px 12px", fontSize: 13, color: "#334155", whiteSpace: "nowrap" },
  editBtn: { background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 4, marginRight: 6, fontSize: 15 },
  deleteBtn: { background: "none", border: "none", color: "#ef4444", cursor: "pointer", padding: 4, fontSize: 15 },
};
