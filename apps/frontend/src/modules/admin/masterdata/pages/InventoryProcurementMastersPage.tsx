import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { axiosInstance } from "../../../../services/api/axiosInstance";

interface LookupRow {
  id: string;
  category: string;
  name: string;
  parent_name: string | null;
  code?: string | null;
  location?: string | null;
  in_charge?: string | null;
  description?: string | null;
  department?: string | null;
  process_name?: string | null;
  meta_json?: string | null;
  approval_status?: string | null;
  created_at?: string;
}

function parseMeta(raw?: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

interface MasterConfig {
  category:
    | "store_location"
    | "group"
    | "sub_group"
    | "contractor"
    | "company_manpower"
    | "supplier"
    | "vendor";
  title: string;
  breadcrumb: string;
  backTo?: string;
  backLabel?: string;
  nameLabel: string;
  codeLabel: string;
  showParentGroup?: boolean;
  showStoreFields?: boolean;
  showPartyFields?: boolean;
  showDepartmentProcess?: boolean;
  showApproval?: boolean;
  hideMasterHeader?: boolean;
  viewMode?: "both" | "form" | "list";
  editBasePath?: string;
  listPath?: string;
  submitLabel: string;
}

function InventoryProcurementMasterView({ config }: { config: MasterConfig }) {
  const navigate = useNavigate();
  const { id: routeEditId } = useParams<{ id?: string }>();
  const mode = config.viewMode || "both";
  const [allLookups, setAllLookups] = useState<LookupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("");
  const [viewingRow, setViewingRow] = useState<LookupRow | null>(null);
  const [busyApprovalId, setBusyApprovalId] = useState("");
  const [toast, setToast] = useState("");

  const [name, setName] = useState("");
  const [parentName, setParentName] = useState("");
  const [code, setCode] = useState("");
  const [location, setLocation] = useState("");
  const [inCharge, setInCharge] = useState("");
  const [department, setDepartment] = useState("");
  const [processName, setProcessName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [emailId, setEmailId] = useState("");
  const [stateName, setStateName] = useState("");
  const [cityName, setCityName] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [gstin, setGstin] = useState("");
  const [description, setDescription] = useState("");
  const [departmentOptions, setDepartmentOptions] = useState<string[]>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadLookups = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get("/purchase/lookups");
      const fetched: LookupRow[] = Array.isArray(res.data?.data) ? res.data.data : [];
      setAllLookups(fetched);
      if (routeEditId) {
        const matched = fetched.find((r) => r.id === routeEditId);
        if (matched) {
          setEditingId(matched.id);
          setName(matched.name || "");
          setParentName(matched.parent_name || "");
          setCode(matched.code || "");
          setLocation(matched.location || "");
          setInCharge(matched.in_charge || "");
          setDepartment(matched.department || "");
          setProcessName(matched.process_name || "");
          const m = parseMeta(matched.meta_json);
          setContactPerson(m.contactPerson || "");
          setEmailId(m.emailId || "");
          setStateName(m.state || "");
          setCityName(m.city || "");
          setBankName(m.bankName || "");
          setBankBranch(m.branch || "");
          setAccountNo(m.accountNo || "");
          setGstin(m.gstin || "");
          setDescription(matched.description || "");
        }
      }
    } catch (err) {
      console.error("Failed to fetch lookups:", err);
      setAllLookups([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
    if (config.showDepartmentProcess) {
      axiosInstance
        .get("/departments")
        .then((res) => {
          const list = Array.isArray(res.data?.data)
            ? res.data.data
            : Array.isArray(res.data)
            ? res.data
            : [];
          const names = Array.from(
            new Set<string>(list.map((d: any) => String(d.name || "").trim()).filter(Boolean))
          ).sort((a, b) => a.localeCompare(b));
          setDepartmentOptions(names);
        })
        .catch(() => setDepartmentOptions([]));
    }
  }, [config.category, config.showDepartmentProcess]);

  const rows = useMemo(
    () => allLookups.filter((r) => r.category === config.category),
    [allLookups, config.category]
  );

  const groupOptions = useMemo(() => {
    const set = new Set<string>();
    allLookups
      .filter((r) => r.category === "group")
      .forEach((r) => set.add(r.name));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allLookups]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (config.showApproval && approvalFilter) {
        const st = r.approval_status || "Pending";
        if (st !== approvalFilter) return false;
      }
      if (!q) return true;
      const m = parseMeta(r.meta_json);
      return [
        r.name,
        r.parent_name,
        r.code,
        r.location,
        r.in_charge,
        r.department,
        r.process_name,
        r.description,
        m.contactPerson,
        m.emailId,
        m.state,
        m.city,
        m.gstin,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, approvalFilter, config.showApproval]);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setParentName("");
    setCode("");
    setLocation("");
    setInCharge("");
    setDepartment("");
    setProcessName("");
    setContactPerson("");
    setEmailId("");
    setStateName("");
    setCityName("");
    setBankName("");
    setBankBranch("");
    setAccountNo("");
    setGstin("");
    setDescription("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert(`Please enter ${config.nameLabel}.`);
      return;
    }
    if (config.showParentGroup && !parentName.trim()) {
      alert("Please select Group Name.");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        category: config.category,
        name: name.trim(),
        parent_name: config.showParentGroup ? parentName.trim() || null : null,
        code: code.trim() || null,
        location: config.showStoreFields || config.showPartyFields ? location.trim() || null : null,
        in_charge: config.showStoreFields || config.showPartyFields ? inCharge.trim() || null : null,
        department: config.showDepartmentProcess ? department.trim() || null : null,
        process_name: config.showDepartmentProcess ? processName.trim() || null : null,
        meta_json: config.showPartyFields
          ? JSON.stringify({
              contactPerson: contactPerson.trim(),
              emailId: emailId.trim(),
              state: stateName.trim(),
              city: cityName.trim(),
              bankName: bankName.trim(),
              branch: bankBranch.trim(),
              accountNo: accountNo.trim(),
              gstin: gstin.trim(),
            })
          : null,
        description: description.trim() || null,
      };

      if (editingId) {
        await axiosInstance.put(`/purchase/lookups/${encodeURIComponent(editingId)}`, payload);
        showToast(`${config.title} updated!`);
        if (config.listPath) {
          setTimeout(() => navigate(config.listPath!), 500);
        }
      } else {
        await axiosInstance.post("/purchase/lookups", payload);
        showToast(`${config.title} created!`);
      }
      resetForm();
      await loadLookups();
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (row: LookupRow) => {
    if (mode === "list" && config.editBasePath) {
      navigate(`${config.editBasePath}/${encodeURIComponent(row.id)}`);
      return;
    }
    setEditingId(row.id);
    setName(row.name || "");
    setParentName(row.parent_name || "");
    setCode(row.code || "");
    setLocation(row.location || "");
    setInCharge(row.in_charge || "");
    setDepartment(row.department || "");
    setProcessName(row.process_name || "");
    const m = parseMeta(row.meta_json);
    setContactPerson(m.contactPerson || "");
    setEmailId(m.emailId || "");
    setStateName(m.state || "");
    setCityName(m.city || "");
    setBankName(m.bankName || "");
    setBankBranch(m.branch || "");
    setAccountNo(m.accountNo || "");
    setGstin(m.gstin || "");
    setDescription(row.description || "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (row: LookupRow) => {
    if (!window.confirm(`Delete "${row.name}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/lookups/${encodeURIComponent(row.id)}`);
      showToast("Deleted.");
      await loadLookups();
    } catch {
      alert("Failed to delete.");
    }
  };

  const handleApprovalChange = async (row: LookupRow, status: string) => {
    setBusyApprovalId(row.id);
    try {
      const res = await axiosInstance.patch(
        `/purchase/lookups/${encodeURIComponent(row.id)}/approval`,
        { status }
      );
      const updated: LookupRow | null = res.data?.data || null;
      if (updated) {
        setAllLookups((prev) => prev.map((it) => (it.id === row.id ? updated : it)));
      } else {
        await loadLookups();
      }
      showToast(`${row.name} marked as ${status}.`);
    } catch {
      alert("Failed to update approval status.");
    } finally {
      setBusyApprovalId("");
    }
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "24px 32px 60px",
        maxWidth: mode === "list" && config.showPartyFields ? 1480 : 1220,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      <style>{`
        .clean-bp-table { width: 100%; border-collapse: collapse; }
        .clean-bp-table th, .clean-bp-table td { border-left: none !important; border-right: none !important; }
        .clean-bp-table tbody tr:hover { background: #F8FAFC; }
      `}</style>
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

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          {!config.hideMasterHeader && (
            <>
              <div style={{ marginBottom: 8 }}>
                <Link
                  to={config.backTo || "/admin/master-data/inventory-procurement"}
                  style={{
                    color: "#2563EB",
                    textDecoration: "none",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  &larr; {config.backLabel || "Back to Inventory and Procurement"}
                </Link>
              </div>
              <div style={{ fontSize: 12, color: "#64748B", fontWeight: 600, marginBottom: 4 }}>
                Master Data / {config.breadcrumb}
              </div>
            </>
          )}
          <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800, color: "#0F172A" }}>
            {mode === "list" ? `${config.title} (${filtered.length})` : config.title}
          </h1>
        </div>

        {mode === "list" && (
          <button
            type="button"
            onClick={loadLookups}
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
        )}
      </div>

      {/* Form Card */}
      {mode !== "list" && (
      <form
        onSubmit={handleSubmit}
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 12,
          padding: "22px 24px",
          marginBottom: 24,
          boxShadow: "0 1px 4px rgba(15, 23, 42, 0.04)",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            gap: 16,
            marginBottom: 16,
          }}
        >
          {config.showParentGroup && (
            <div>
              <label style={labelStyle}>
                Group Name <span style={{ color: "#DC2626" }}>*</span>
              </label>
              <select
                required
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                style={inputStyle}
              >
                <option value="">-- Select Group --</option>
                {groupOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label style={labelStyle}>
              {config.nameLabel} <span style={{ color: "#DC2626" }}>*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={inputStyle}
            />
          </div>

          <div>
            <label style={labelStyle}>{config.codeLabel}</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              style={inputStyle}
            />
          </div>

          {config.showStoreFields && (
            <>
              <div>
                <label style={labelStyle}>Location / Building</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Store In-Charge</label>
                <input
                  type="text"
                  value={inCharge}
                  onChange={(e) => setInCharge(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </>
          )}

          {config.showPartyFields && (
            <>
              <div>
                <label style={labelStyle}>Contact Person</label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Contact No</label>
                <input
                  type="text"
                  value={inCharge}
                  onChange={(e) => setInCharge(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Email Id</label>
                <input
                  type="email"
                  value={emailId}
                  onChange={(e) => setEmailId(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Address</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>State</label>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>City</label>
                <input
                  type="text"
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Bank Name</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Branch</label>
                <input
                  type="text"
                  value={bankBranch}
                  onChange={(e) => setBankBranch(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>Account No.</label>
                <input
                  type="text"
                  value={accountNo}
                  onChange={(e) => setAccountNo(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>GSTIN / UIN</label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </>
          )}

          {config.showDepartmentProcess && (
            <>
              <div>
                <label style={labelStyle}>Department</label>
                <input
                  type="text"
                  list="contractor-department-options"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  style={inputStyle}
                />
                <datalist id="contractor-department-options">
                  {departmentOptions.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div>
                <label style={labelStyle}>Process</label>
                <input
                  type="text"
                  value={processName}
                  onChange={(e) => setProcessName(e.target.value)}
                  style={inputStyle}
                />
              </div>
            </>
          )}

          <div style={{ gridColumn: "1 / -1" }}>
            <label style={labelStyle}>Description / Notes</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              style={{
                height: 38,
                padding: "0 16px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#FFFFFF",
                color: "#334155",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            style={{
              height: 38,
              padding: "0 20px",
              borderRadius: 8,
              border: "none",
              background: "#0F172A",
              color: "#FFFFFF",
              fontSize: 13.5,
              fontWeight: 700,
              cursor: saving ? "not-allowed" : "pointer",
            }}
          >
            {saving ? "Saving..." : editingId ? "Update" : config.submitLabel}
          </button>
        </div>
      </form>
      )}

      {/* List Table */}
      {mode !== "form" && (
      <>
        {/* Standalone Filter Card */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 12,
            padding: "12px 16px",
            marginBottom: 16,
            boxShadow: "0 1px 3px rgba(15, 23, 42, 0.03)",
          }}
        >
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${config.nameLabel}, Code, Contact, City, GSTIN...`}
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
          {config.showApproval && (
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
              <option value="Not Approved">Not Approved</option>
            </select>
          )}
        </div>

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
              className="clean-bp-table"
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: config.showPartyFields ? 1140 : 780,
                fontSize: 13,
              }}
            >
              <thead>
                <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                  {config.showParentGroup && <th style={thStyle}>Group Name</th>}
                  <th style={thStyle}>{config.nameLabel}</th>
                  <th style={thStyle}>{config.codeLabel}</th>
                  {config.showStoreFields && <th style={thStyle}>Location</th>}
                  {config.showStoreFields && <th style={thStyle}>Store In-Charge</th>}
                  {config.showPartyFields && <th style={thStyle}>Contact Person</th>}
                  {config.showPartyFields && <th style={thStyle}>Contact No</th>}
                  {config.showPartyFields && <th style={thStyle}>Email</th>}
                  {config.showPartyFields && <th style={thStyle}>Address</th>}
                  {config.showPartyFields && <th style={thStyle}>State / City</th>}
                  {config.showPartyFields && <th style={thStyle}>GSTIN / UIN</th>}
                  {config.showDepartmentProcess && <th style={thStyle}>Department</th>}
                  {config.showDepartmentProcess && <th style={thStyle}>Process</th>}
                  {!config.showPartyFields && <th style={thStyle}>Description</th>}
                  <th style={{ ...thStyle, textAlign: "center", width: 175 }}>Actions</th>
                  {config.showApproval && (
                    <th style={{ ...thStyle, textAlign: "center", width: 155 }}>Approval</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={12} style={{ padding: 34, textAlign: "center", color: "#64748B" }}>
                      Loading...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ padding: 34, textAlign: "center", color: "#64748B" }}>
                      No records created yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const meta = parseMeta(r.meta_json);
                    const stateCity = [meta.state, meta.city].filter(Boolean).join(", ");
                    return (
                      <tr key={r.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                        {config.showParentGroup && (
                          <td style={{ ...tdStyle, fontWeight: 600, color: "#0284C7" }}>
                            {r.parent_name || "—"}
                          </td>
                        )}
                        <td style={{ ...tdStyle, fontWeight: 700, color: "#0F172A" }}>{r.name}</td>
                        <td style={tdStyle}>
                          {r.code ? (
                            <span
                              style={{
                                background: "#F1F5F9",
                                color: "#334155",
                                padding: "2px 8px",
                                borderRadius: 6,
                                fontFamily: "monospace",
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            >
                              {r.code}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        {config.showStoreFields && <td style={tdStyle}>{r.location || "—"}</td>}
                        {config.showStoreFields && <td style={tdStyle}>{r.in_charge || "—"}</td>}
                        {config.showPartyFields && (
                          <td style={tdStyle}>{meta.contactPerson || "—"}</td>
                        )}
                        {config.showPartyFields && <td style={tdStyle}>{r.in_charge || "—"}</td>}
                        {config.showPartyFields && <td style={tdStyle}>{meta.emailId || "—"}</td>}
                        {config.showPartyFields && <td style={tdStyle}>{r.location || "—"}</td>}
                        {config.showPartyFields && <td style={tdStyle}>{stateCity || "—"}</td>}
                        {config.showPartyFields && (
                          <td style={{ ...tdStyle, fontFamily: "monospace", fontSize: 12 }}>
                            {meta.gstin || "—"}
                          </td>
                        )}
                        {config.showDepartmentProcess && (
                          <td style={tdStyle}>{r.department || "—"}</td>
                        )}
                        {config.showDepartmentProcess && (
                          <td style={tdStyle}>{r.process_name || "—"}</td>
                        )}
                        {!config.showPartyFields && (
                          <td style={tdStyle}>{r.description || "—"}</td>
                        )}
                        <td style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                            {config.showPartyFields && (
                              <button
                                type="button"
                                onClick={() => setViewingRow(r)}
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
                            )}
                            <button
                              type="button"
                              onClick={() => handleEdit(r)}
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
                              onClick={() => handleDelete(r)}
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
                        {config.showApproval && (() => {
                          const st = r.approval_status || "Pending";
                          const isApp = st === "Approved";
                          const isRej = st === "Not Approved";
                          return (
                            <td style={{ ...tdStyle, textAlign: "center", whiteSpace: "nowrap" }}>
                              <select
                                disabled={busyApprovalId === r.id}
                                value={st}
                                onChange={(e) => handleApprovalChange(r, e.target.value)}
                                style={{
                                  height: 32,
                                  padding: "0 10px",
                                  borderRadius: 7,
                                  border: isApp
                                    ? "1px solid #16A34A"
                                    : isRej
                                    ? "1px solid #DC2626"
                                    : "1px solid #CBD5E1",
                                  background: isApp
                                    ? "#DCFCE7"
                                    : isRej
                                    ? "#FEE2E2"
                                    : "#FFFFFF",
                                  color: isApp
                                    ? "#166534"
                                    : isRej
                                    ? "#991B1B"
                                    : "#334155",
                                  fontSize: 12.5,
                                  fontWeight: 700,
                                  outline: "none",
                                  cursor: "pointer",
                                }}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Approved">Approved</option>
                                <option value="Not Approved">Not Approved</option>
                              </select>
                            </td>
                          );
                        })()}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* View Party Details Modal */}
        {viewingRow && (() => {
          const m = parseMeta(viewingRow.meta_json);
          return (
            <div
              onClick={() => setViewingRow(null)}
              style={{
                position: "fixed",
                inset: 0,
                zIndex: 1400,
                background: "rgba(15, 23, 42, 0.5)",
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
                  maxWidth: 640,
                  padding: "20px 24px",
                  boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingBottom: 12,
                    marginBottom: 16,
                    borderBottom: "1px solid #E2E8F0",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                      {viewingRow.name}
                    </div>
                    {viewingRow.code && (
                      <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                        Code: {viewingRow.code}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewingRow(null)}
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
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px 18px",
                    fontSize: 13,
                  }}
                >
                  <div><strong>Contact Person:</strong> {m.contactPerson || "—"}</div>
                  <div><strong>Contact No:</strong> {viewingRow.in_charge || "—"}</div>
                  <div><strong>Email Id:</strong> {m.emailId || "—"}</div>
                  <div><strong>GSTIN / UIN:</strong> {m.gstin || "—"}</div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <strong>Address:</strong> {viewingRow.location || "—"}
                  </div>
                  <div><strong>State:</strong> {m.state || "—"}</div>
                  <div><strong>City:</strong> {m.city || "—"}</div>
                  <div><strong>Bank Name:</strong> {m.bankName || "—"}</div>
                  <div><strong>Branch:</strong> {m.branch || "—"}</div>
                  <div><strong>Account No.:</strong> {m.accountNo || "—"}</div>
                  <div><strong>Approval Status:</strong> {viewingRow.approval_status || "Pending"}</div>
                  {viewingRow.description && (
                    <div style={{ gridColumn: "1 / -1" }}>
                      <strong>Description:</strong> {viewingRow.description}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </>
      )}
    </div>
  );
}

export function StoreCreationMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "store_location",
        title: "Store Creation",
        breadcrumb: "Store Creation",
        nameLabel: "Store Name",
        codeLabel: "Store Code",
        showStoreFields: true,
        submitLabel: "Create Store",
      }}
    />
  );
}

export function GroupCreationMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "group",
        title: "Group Creation",
        breadcrumb: "Group Creation",
        nameLabel: "Group Name",
        codeLabel: "Group Code",
        submitLabel: "Create Group",
      }}
    />
  );
}

export function SubGroupMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "sub_group",
        title: "SubGroup",
        breadcrumb: "Inventory and Procurement / SubGroup",
        nameLabel: "SubGroup Name",
        codeLabel: "SubGroup Code",
        showParentGroup: true,
        submitLabel: "Create SubGroup",
      }}
    />
  );
}

export function ContractorNameMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "contractor",
        title: "Contractor Name",
        breadcrumb: "Contractor Name",
        backTo: "/admin/master-data",
        backLabel: "Back to Master Data",
        nameLabel: "Contractor Name",
        codeLabel: "Contractor Code",
        showDepartmentProcess: true,
        submitLabel: "Add Contractor",
      }}
    />
  );
}

export function CompanyManpowerMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "company_manpower",
        title: "Company Manpower",
        breadcrumb: "Company Manpower",
        backTo: "/admin/master-data",
        backLabel: "Back to Master Data",
        nameLabel: "Manpower Name",
        codeLabel: "Manpower Code",
        showDepartmentProcess: true,
        submitLabel: "Add Company Manpower",
      }}
    />
  );
}

export function SupplierMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "supplier",
        title: "Add Supplier",
        breadcrumb: "Business Partner Management / Supplier Creation / Add Supplier",
        nameLabel: "Supplier Name",
        codeLabel: "Supplier Code",
        showPartyFields: true,
        hideMasterHeader: true,
        viewMode: "form",
        listPath: "/admin/business-partner/suppliers/list",
        submitLabel: "Add Supplier",
      }}
    />
  );
}

export function ListSuppliersPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "supplier",
        title: "List of Suppliers",
        breadcrumb: "Business Partner Management / Supplier Creation / List of Suppliers",
        nameLabel: "Supplier Name",
        codeLabel: "Supplier Code",
        showPartyFields: true,
        showApproval: true,
        hideMasterHeader: true,
        viewMode: "list",
        editBasePath: "/admin/business-partner/suppliers/edit",
        submitLabel: "Add Supplier",
      }}
    />
  );
}

export function VendorMasterPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "vendor",
        title: "Add Vendor",
        breadcrumb: "Business Partner Management / Vendor Creation / Add Vendor",
        nameLabel: "Vendor Name",
        codeLabel: "Vendor Code",
        showPartyFields: true,
        hideMasterHeader: true,
        viewMode: "form",
        listPath: "/admin/business-partner/vendors/list",
        submitLabel: "Add Vendor",
      }}
    />
  );
}

export function ListVendorsPage() {
  return (
    <InventoryProcurementMasterView
      config={{
        category: "vendor",
        title: "List of Vendors",
        breadcrumb: "Business Partner Management / Vendor Creation / List of Vendors",
        nameLabel: "Vendor Name",
        codeLabel: "Vendor Code",
        showPartyFields: true,
        showApproval: true,
        hideMasterHeader: true,
        viewMode: "list",
        editBasePath: "/admin/business-partner/vendors/edit",
        submitLabel: "Add Vendor",
      }}
    />
  );
}

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 11.5,
  fontWeight: 700,
  color: "#475569",
  marginBottom: 6,
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  height: 38,
  padding: "0 12px",
  borderRadius: 8,
  border: "1px solid #CBD5E1",
  fontSize: 13.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const thStyle: React.CSSProperties = {
  padding: "11px 14px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  color: "#475569",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px",
  verticalAlign: "middle",
};
