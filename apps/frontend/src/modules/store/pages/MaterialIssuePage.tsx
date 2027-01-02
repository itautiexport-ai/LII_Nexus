import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import {
  buildImsLedger,
  fetchAllImsRawData,
  formatImsQty,
  getZoneStyle,
  ImsLedgerItem,
  MaterialIssueRecord,
} from "../../inventory/utils/imsEngine";

interface LookupRow {
  id: string;
  category: string;
  name: string;
  department?: string | null;
  location?: string | null;
}

interface IssueFormRow {
  rowId: string;
  itemCode: string;
  itemId: string;
  materialName: string;
  groupName: string;
  subGroupName: string;
  uom: string;
  availableStock: number;
  unitRate: string;
  quantityIssued: string;
  remarks: string;
}

function getTodayIso(): string {
  return new Date().toISOString().split("T")[0];
}

function createEmptyIssueRow(): IssueFormRow {
  return {
    rowId: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    itemCode: "",
    itemId: "",
    materialName: "",
    groupName: "",
    subGroupName: "",
    uom: "Pcs",
    availableStock: 0,
    unitRate: "0",
    quantityIssued: "",
    remarks: "",
  };
}

export default function MaterialIssuePage() {
  const [ledgerItems, setLedgerItems] = useState<ImsLedgerItem[]>([]);
  const [issues, setIssues] = useState<MaterialIssueRecord[]>([]);
  const [lookups, setLookups] = useState<LookupRow[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [jobOrderNos, setJobOrderNos] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // Header state (matches 1 Dec..31 Dec contractor/company + W.O + J.O + Store + Dept)
  const [issueDate, setIssueDate] = useState<string>(() => getTodayIso());
  const [issueToType, setIssueToType] = useState<"Contractor" | "Company">("Contractor");
  const [issueToName, setIssueToName] = useState("");
  const [department, setDepartment] = useState("");
  const [storeLocation, setStoreLocation] = useState("");
  const [workOrderNo, setWorkOrderNo] = useState("");
  const [jobOrderNo, setJobOrderNo] = useState("");
  const [rows, setRows] = useState<IssueFormRow[]>(() => [createEmptyIssueRow()]);

  // History table filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [imsRaw, lookupsRes, deptsRes, jobsRes] = await Promise.all([
        fetchAllImsRawData(),
        axiosInstance.get("/purchase/lookups").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/departments").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/purchase/job-orders").catch(() => ({ data: { data: [] } })),
      ]);

      const builtLedger = buildImsLedger(imsRaw);
      setLedgerItems(builtLedger);
      setIssues(imsRaw.issues);
      setLookups(Array.isArray(lookupsRes.data?.data) ? lookupsRes.data.data : []);

      const deptRows = Array.isArray(deptsRes.data?.data)
        ? deptsRes.data.data
        : Array.isArray(deptsRes.data)
        ? deptsRes.data
        : [];
      setDepartments(
        Array.from(
          new Set<string>(deptRows.map((d: any) => String(d.name || "").trim()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b))
      );

      const jobs = Array.isArray(jobsRes.data?.data) ? jobsRes.data.data : [];
      setJobOrderNos(
        Array.from(
          new Set<string>(jobs.map((j: any) => String(j.jobNo || "").trim()).filter(Boolean))
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const contractorRecords = useMemo(
    () => lookups.filter((l) => l.category === "contractor"),
    [lookups]
  );

  const companyManpowerRecords = useMemo(
    () => lookups.filter((l) => l.category === "company_manpower"),
    [lookups]
  );

  const storeOptions = useMemo(
    () =>
      Array.from(
        new Set(
          lookups
            .filter((l) => l.category === "store_location")
            .map((l) => l.name.trim())
            .filter(Boolean)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [lookups]
  );

  const partyOptions = useMemo(() => {
    if (issueToType === "Contractor") {
      return Array.from(new Set(contractorRecords.map((c) => c.name))).sort((a, b) =>
        a.localeCompare(b)
      );
    }
    const names = new Set<string>(["Company"]);
    companyManpowerRecords.forEach((m) => {
      if (m.name?.trim()) names.add(m.name.trim());
    });
    return Array.from(names).sort((a, b) => (a === "Company" ? -1 : b === "Company" ? 1 : a.localeCompare(b)));
  }, [issueToType, contractorRecords, companyManpowerRecords]);

  const handleSelectParty = (name: string) => {
    setIssueToName(name);
    const pool = issueToType === "Contractor" ? contractorRecords : companyManpowerRecords;
    const rec = pool.find((r) => r.name === name);
    if (rec?.department?.trim()) {
      setDepartment(rec.department.trim());
    }
  };

  const handleSelectItem = (rowId: string, itemKeyOrCode: string) => {
    const matched = ledgerItems.find(
      (it) =>
        (it.itemCode && it.itemCode === itemKeyOrCode) ||
        it.itemId === itemKeyOrCode ||
        it.key === itemKeyOrCode
    );
    setRows((prev) =>
      prev.map((r) => {
        if (r.rowId !== rowId) return r;
        if (!matched) {
          return { ...r, itemCode: itemKeyOrCode };
        }
        if (!storeLocation && matched.storeLocation) {
          setStoreLocation(matched.storeLocation);
        }
        return {
          ...r,
          itemCode: matched.itemCode || "",
          itemId: matched.itemId || "",
          materialName: matched.materialName,
          groupName: matched.groupName,
          subGroupName: matched.subGroupName,
          uom: matched.baseUnit || "Pcs",
          availableStock: matched.availableBaseQty,
          unitRate: String(matched.unitPrice || 0),
        };
      })
    );
  };

  const updateRowField = (rowId: string, field: keyof IssueFormRow, val: string) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: val } : r))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueToName.trim()) {
      alert(`Please select or enter ${issueToType} Name.`);
      return;
    }

    const filled = rows.filter(
      (r) => r.materialName.trim() && (Number(r.quantityIssued) || 0) > 0
    );
    if (filled.length === 0) {
      alert("Please select at least one material and enter Issue Qty > 0.");
      return;
    }

    const overIssued = filled.filter(
      (r) => (Number(r.quantityIssued) || 0) > r.availableStock
    );
    if (overIssued.length > 0) {
      const names = overIssued
        .map(
          (r) =>
            `${r.materialName} (Issue: ${r.quantityIssued}, Available: ${r.availableStock} ${r.uom})`
        )
        .join("\n");
      const proceed = window.confirm(
        `Warning: Issue quantity exceeds current Available Stock for:\n${names}\n\nDo you still want to proceed?`
      );
      if (!proceed) return;
    }

    setSaving(true);
    try {
      await axiosInstance.post("/purchase/material-issues", {
        issueDate,
        issueToType,
        issueToName: issueToName.trim(),
        department: department.trim(),
        storeLocation: storeLocation.trim(),
        workOrderNo: workOrderNo.trim(),
        jobOrderNo: jobOrderNo.trim(),
        items: filled.map((r) => ({
          itemId: r.itemId || null,
          itemCode: r.itemCode || null,
          materialName: r.materialName,
          groupName: r.groupName,
          subGroupName: r.subGroupName,
          uom: r.uom,
          quantityIssued: Number(r.quantityIssued) || 0,
          unitRate: Number(r.unitRate) || 0,
          remarks: r.remarks.trim(),
        })),
      });

      showToast(
        `Issued ${filled.length} item(s) to ${issueToName}! Out Stock & Debit Note updated.`
      );
      setRows([createEmptyIssueRow()]);
      setWorkOrderNo("");
      setJobOrderNo("");
      await loadData();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save Material Issue.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIssue = async (iss: MaterialIssueRecord) => {
    if (!window.confirm(`Delete issue "${iss.issueNo}" (${iss.materialName} — ${iss.quantityIssued} ${iss.uom})?`)) {
      return;
    }
    try {
      await axiosInstance.delete(`/purchase/material-issues/${encodeURIComponent(iss.id)}`);
      showToast(`Deleted ${iss.issueNo}`);
      await loadData();
    } catch {
      alert("Failed to delete Material Issue.");
    }
  };

  const filteredIssues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((iss) => {
      if (typeFilter && iss.issueToType !== typeFilter) return false;
      if (dateFilter && !String(iss.issueDate || "").startsWith(dateFilter)) return false;
      if (!q) return true;
      return [
        iss.issueNo,
        iss.itemCode,
        iss.materialName,
        iss.issueToName,
        iss.department,
        iss.storeLocation,
        iss.workOrderNo,
        iss.jobOrderNo,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [issues, search, typeFilter, dateFilter]);

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "20px 26px 60px",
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

      {/* Top Header */}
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
        <div>
          <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
            Store / Material Issue (Daily Outward)
          </div>
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800, color: "#0F172A" }}>
            Material Issue (Out Stock)
          </h1>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link
            to="/admin/inventory/stock-list"
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #0F766E",
              background: "#F0FDFA",
              color: "#0F766E",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            View IMS Stock List →
          </Link>
          <Link
            to="/admin/inventory/debit-note"
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #1D4ED8",
              background: "#EFF6FF",
              color: "#1D4ED8",
              fontSize: 12.5,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            Contractor Debit Notes →
          </Link>
        </div>
      </div>

      {/* Issue Form Card */}
      <form
        onSubmit={handleSubmit}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "20px 22px",
          marginBottom: 24,
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 14,
            marginBottom: 18,
          }}
        >
          <div>
            <label style={labelStyle}>Issue Date</label>
            <input
              type="date"
              required
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>Issue To Type</label>
            <select
              value={issueToType}
              onChange={(e) => {
                const next = e.target.value === "Company" ? "Company" : "Contractor";
                setIssueToType(next);
                setIssueToName(next === "Company" ? "Company" : "");
              }}
              style={{ ...inputStyle, fontWeight: 700 }}
            >
              <option value="Contractor">Contractor</option>
              <option value="Company">Company (In-House)</option>
            </select>
          </div>

          <div>
            <label style={labelStyle}>
              {issueToType === "Contractor" ? "Contractor Name" : "Company / Manpower"} *
            </label>
            <input
              type="text"
              required
              list="issue-party-options"
              value={issueToName}
              onChange={(e) => handleSelectParty(e.target.value)}
              placeholder={
                issueToType === "Contractor" ? "Select or type Contractor" : "Company or Manpower"
              }
              style={inputStyle}
            />
            <datalist id="issue-party-options">
              {partyOptions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          <div>
            <label style={labelStyle}>Department</label>
            <input
              type="text"
              list="issue-dept-options"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              style={inputStyle}
            />
            <datalist id="issue-dept-options">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>

          <div>
            <label style={labelStyle}>Store</label>
            <input
              type="text"
              list="issue-store-options"
              value={storeLocation}
              onChange={(e) => setStoreLocation(e.target.value)}
              style={inputStyle}
            />
            <datalist id="issue-store-options">
              {storeOptions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div>
            <label style={labelStyle}>W.O (Work Order)</label>
            <input
              type="text"
              value={workOrderNo}
              onChange={(e) => setWorkOrderNo(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>J.O (Job Order)</label>
            <input
              type="text"
              list="issue-jo-options"
              value={jobOrderNo}
              onChange={(e) => setJobOrderNo(e.target.value)}
              style={inputStyle}
            />
            <datalist id="issue-jo-options">
              {jobOrderNos.map((jo) => (
                <option key={jo} value={jo} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Multi-Row Material Issue Table */}
        <div
          style={{
            border: "1px solid #CBD5E1",
            borderRadius: 10,
            overflow: "hidden",
            marginBottom: 16,
          }}
        >
          <div style={{ overflowX: "auto" }}>
            <table
              data-no-enhance="true"
              style={{ width: "100%", borderCollapse: "collapse", minWidth: 1080, fontSize: 13 }}
            >
              <thead>
                <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                  <th style={{ ...thStyle, width: 46, textAlign: "center" }}>#</th>
                  <th style={{ ...thStyle, width: 220 }}>Item Code / Select Item</th>
                  <th style={{ ...thStyle, minWidth: 200 }}>Material Name</th>
                  <th style={{ ...thStyle, width: 130 }}>Group</th>
                  <th style={{ ...thStyle, width: 145, textAlign: "right" }}>Available Stock</th>
                  <th style={{ ...thStyle, width: 85, textAlign: "center" }}>Unit</th>
                  <th style={{ ...thStyle, width: 115, textAlign: "center" }}>Issue Qty *</th>
                  <th style={{ ...thStyle, width: 110, textAlign: "right" }}>Rate (₹)</th>
                  <th style={{ ...thStyle, width: 120, textAlign: "right" }}>Amount (₹)</th>
                  <th style={{ ...thStyle, minWidth: 150 }}>Remarks</th>
                  <th style={{ ...thStyle, width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => {
                  const qty = Number(row.quantityIssued) || 0;
                  const rate = Number(row.unitRate) || 0;
                  const amount = qty * rate;
                  const matchedLedger = ledgerItems.find(
                    (it) =>
                      (row.itemId && it.itemId === row.itemId) ||
                      (row.itemCode && it.itemCode === row.itemCode)
                  );
                  const zStyle = matchedLedger
                    ? getZoneStyle(matchedLedger.zone)
                    : { bg: "#F1F5F9", border: "#CBD5E1", text: "#334155" };

                  return (
                    <tr key={row.rowId} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: "center",
                          fontWeight: 700,
                          background: "#F8FAFC",
                        }}
                      >
                        {idx + 1}
                      </td>
                      <td style={tdStyle}>
                        <select
                          value={row.itemCode || row.itemId}
                          onChange={(e) => handleSelectItem(row.rowId, e.target.value)}
                          style={{ ...cellInputStyle, fontWeight: 700 }}
                        >
                          <option value="">-- Select Item --</option>
                          {ledgerItems.map((it) => {
                            const val = it.itemCode || it.itemId || it.key;
                            return (
                              <option key={it.key} value={val}>
                                {it.itemCode ? `${it.itemCode} — ` : ""}
                                {it.materialName} (Avail: {formatImsQty(it.availableBaseQty)}{" "}
                                {it.baseUnit})
                              </option>
                            );
                          })}
                        </select>
                      </td>
                      <td style={tdStyle}>
                        <input
                          type="text"
                          value={row.materialName}
                          onChange={(e) =>
                            updateRowField(row.rowId, "materialName", e.target.value)
                          }
                          style={{ ...cellInputStyle, fontWeight: 600 }}
                        />
                      </td>
                      <td style={{ ...tdStyle, color: "#475569", fontSize: 12 }}>
                        {row.groupName || "—"}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>
                        {row.materialName ? (
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: zStyle.bg,
                              border: `1px solid ${zStyle.border}`,
                              color: zStyle.text,
                              fontWeight: 800,
                              fontSize: 12,
                            }}
                          >
                            {formatImsQty(row.availableStock)} {row.uom}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td style={tdStyle}>
                        <input
                          type="text"
                          value={row.uom}
                          onChange={(e) => updateRowField(row.rowId, "uom", e.target.value)}
                          style={{ ...cellInputStyle, textAlign: "center" }}
                        />
                      </td>
                      <td style={tdStyle}>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.quantityIssued}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "quantityIssued",
                              e.target.value.replace(/[^0-9.]/g, "")
                            )
                          }
                          style={{
                            ...cellInputStyle,
                            textAlign: "center",
                            fontWeight: 800,
                            borderColor:
                              qty > row.availableStock && row.materialName
                                ? "#DC2626"
                                : "#CBD5E1",
                          }}
                        />
                      </td>
                      <td style={tdStyle}>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.unitRate}
                          onChange={(e) =>
                            updateRowField(
                              row.rowId,
                              "unitRate",
                              e.target.value.replace(/[^0-9.]/g, "")
                            )
                          }
                          style={{ ...cellInputStyle, textAlign: "right" }}
                        />
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: "right",
                          fontWeight: 800,
                          background: "#F8FAFC",
                        }}
                      >
                        {amount.toFixed(2)}
                      </td>
                      <td style={tdStyle}>
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) => updateRowField(row.rowId, "remarks", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() =>
                            setRows((prev) =>
                              prev.length <= 1
                                ? [createEmptyIssueRow()]
                                : prev.filter((x) => x.rowId !== row.rowId)
                            )
                          }
                          style={{
                            border: "none",
                            background: "transparent",
                            color: "#DC2626",
                            fontSize: 16,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div
            style={{
              padding: "10px 14px",
              background: "#F8FAFC",
              borderTop: "1px solid #E2E8F0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, createEmptyIssueRow()])}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                border: "1px dashed #1E293B",
                background: "#FFFFFF",
                color: "#1E293B",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              + Add Row
            </button>

            <button
              type="submit"
              disabled={saving}
              style={{
                height: 38,
                padding: "0 24px",
                borderRadius: 8,
                border: "none",
                background: saving ? "#94A3B8" : "#0F766E",
                color: "#FFFFFF",
                fontSize: 13.5,
                fontWeight: 700,
                cursor: saving ? "not-allowed" : "pointer",
              }}
            >
              {saving ? "Saving Issue..." : "Save Material Issue"}
            </button>
          </div>
        </div>
      </form>

      {/* Material Issues Log Table */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "18px 20px",
          boxShadow: "0 2px 8px rgba(15, 23, 42, 0.03)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>
            Daily Outward / Material Issue Log ({filteredIssues.length})
          </h2>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Issue No, Item, Contractor, W.O, J.O..."
              style={{ ...inputStyle, width: 280, height: 34 }}
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              style={{ ...inputStyle, width: 150, height: 34 }}
            >
              <option value="">All Types</option>
              <option value="Contractor">Contractor</option>
              <option value="Company">Company</option>
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              style={{ ...inputStyle, width: 155, height: 34 }}
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                style={{
                  height: 34,
                  padding: "0 10px",
                  borderRadius: 6,
                  border: "1px solid #CBD5E1",
                  background: "#F8FAFC",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                Clear Date
              </button>
            )}
          </div>
        </div>

        <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
          <table
            data-no-enhance="true"
            style={{ width: "100%", borderCollapse: "collapse", minWidth: 1050, fontSize: 13 }}
          >
            <thead>
              <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                <th style={logThStyle}>Issue No</th>
                <th style={logThStyle}>Date</th>
                <th style={logThStyle}>Item Code</th>
                <th style={logThStyle}>Material Name</th>
                <th style={logThStyle}>Issued To</th>
                <th style={logThStyle}>Dept / Store</th>
                <th style={logThStyle}>W.O / J.O</th>
                <th style={{ ...logThStyle, textAlign: "right" }}>Out Qty</th>
                <th style={{ ...logThStyle, textAlign: "right" }}>Rate</th>
                <th style={{ ...logThStyle, textAlign: "right" }}>Amount</th>
                <th style={{ ...logThStyle, textAlign: "center" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} style={{ padding: 28, textAlign: "center", color: "#64748B" }}>
                    Loading...
                  </td>
                </tr>
              ) : filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ padding: 28, textAlign: "center", color: "#64748B" }}>
                    No Material Issues recorded yet.
                  </td>
                </tr>
              ) : (
                filteredIssues.map((iss) => (
                  <tr key={iss.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                    <td style={{ ...tdStyle, fontWeight: 700, fontFamily: "monospace" }}>
                      {iss.issueNo}
                    </td>
                    <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{iss.issueDate}</td>
                    <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: 700 }}>
                      {iss.itemCode || "—"}
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{iss.materialName}</td>
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 700 }}>{iss.issueToName}</span>{" "}
                      <span style={{ fontSize: 11, color: "#64748B" }}>({iss.issueToType})</span>
                    </td>
                    <td style={tdStyle}>
                      {[iss.department, iss.storeLocation].filter(Boolean).join(" / ") || "—"}
                    </td>
                    <td style={tdStyle}>
                      {[
                        iss.workOrderNo ? `WO: ${iss.workOrderNo}` : "",
                        iss.jobOrderNo ? `JO: ${iss.jobOrderNo}` : "",
                      ]
                        .filter(Boolean)
                        .join(" • ") || "—"}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 800, color: "#DC2626" }}>
                      -{formatImsQty(iss.quantityIssued)} {iss.uom}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right" }}>
                      {Number(iss.unitRate || 0).toFixed(2)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
                      {(Number(iss.quantityIssued || 0) * Number(iss.unitRate || 0)).toFixed(2)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: "center" }}>
                      <button
                        type="button"
                        onClick={() => handleDeleteIssue(iss)}
                        style={{
                          padding: "4px 9px",
                          borderRadius: 6,
                          border: "1px solid #FECACA",
                          background: "#FEF2F2",
                          color: "#DC2626",
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#334155",
  marginBottom: 4,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 36,
  padding: "0 10px",
  borderRadius: 7,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const cellInputStyle: React.CSSProperties = {
  width: "100%",
  height: 32,
  padding: "0 8px",
  borderRadius: 6,
  border: "1px solid #CBD5E1",
  fontSize: 12.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "9px 10px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const logThStyle: React.CSSProperties = {
  padding: "10px 12px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  padding: "7px 8px",
  verticalAlign: "middle",
};
