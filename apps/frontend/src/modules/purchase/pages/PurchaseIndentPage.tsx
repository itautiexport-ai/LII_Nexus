import React, { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { masterDataApi } from "../../admin/masterdata/api/masterDataApi";
import { PurchaseItem } from "./ItemCreationPage";

interface IndentLineItem {
  itemCode: string;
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
  requestedBySignature: string;
  deptHeadName: string;
  deptHeadDesignation: string;
  deptHeadSignature: string;
  approvalStatus: "" | "Approved" | "Rejected";
  approvalSignature: string;
  approvalDate: string;
  createdAt?: string;
}

const PURPOSE_OPTIONS = ["Production", "Project", "Maintenance", "Others"] as const;
const PRIORITY_OPTIONS: Array<"Normal" | "High" | "Urgent"> = ["Normal", "High", "Urgent"];

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

function formatDisplayDate(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function generateDefaultIndentNo(count: number): string {
  const now = new Date();
  const y = now.getFullYear() % 100;
  const fyStart = now.getMonth() >= 3 ? y : y - 1;
  const fyEnd = (fyStart + 1) % 100;
  const fy = `${String(fyStart).padStart(2, "0")}-${String(fyEnd).padStart(2, "0")}`;
  return `IND/${fy}/${String(count + 1).padStart(4, "0")}`;
}

function createEmptyRow(): IndentLineItem {
  return {
    itemCode: "",
    itemDescription: "",
    specification: "",
    uom: "",
    requiredQty: "",
    remarks: "",
  };
}

function createDefaultRows(): IndentLineItem[] {
  return Array.from({ length: 3 }, () => createEmptyRow());
}

function escapeHtml(val: string): string {
  return String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export default function PurchaseIndentPage() {
  const { id: routeEditId } = useParams<{ id?: string }>();
  const location = useLocation();
  const [savedIndents, setSavedIndents] = useState<IndentRecord[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [uoms, setUoms] = useState<string[]>([]);
  const [jobNos, setJobNos] = useState<string[]>([]);

  const [showList, setShowList] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  // Form State
  const [editingId, setEditingId] = useState("");
  const [indentNo, setIndentNo] = useState(() => generateDefaultIndentNo(0));
  const [indentDate, setIndentDate] = useState(() => getTodayIso());
  const [requiredBy, setRequiredBy] = useState("");

  const [department, setDepartment] = useState("");
  const [projectJobNo, setProjectJobNo] = useState("");
  const [purposes, setPurposes] = useState<string[]>(["Production"]);
  const [purposeOther, setPurposeOther] = useState("");
  const [priority, setPriority] = useState<"Normal" | "High" | "Urgent">("Normal");

  const [items, setItems] = useState<IndentLineItem[]>(() => createDefaultRows());
  const [remarks, setRemarks] = useState("");

  const [requestedByName, setRequestedByName] = useState("");
  const [requestedByDesignation, setRequestedByDesignation] = useState("");
  const [requestedBySignature, setRequestedBySignature] = useState("");

  const [deptHeadName, setDeptHeadName] = useState("");
  const [deptHeadDesignation, setDeptHeadDesignation] = useState("");
  const [deptHeadSignature, setDeptHeadSignature] = useState("");

  const [approvalStatus, setApprovalStatus] = useState<"" | "Approved" | "Rejected">("");
  const [approvalSignature, setApprovalSignature] = useState("");
  const [approvalDate, setApprovalDate] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [indentsRes, itemsRes, deptsRes, uomList, jobsRes] = await Promise.all([
        axiosInstance.get("/purchase/indents").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/purchase/items").catch(() => ({ data: { data: [] } })),
        axiosInstance.get("/departments").catch(() => ({ data: { data: [] } })),
        masterDataApi.getUoms().catch(() => []),
        axiosInstance.get("/purchase/job-orders").catch(() => ({ data: { data: [] } })),
      ]);

      const list: IndentRecord[] = Array.isArray(indentsRes.data?.data) ? indentsRes.data.data : [];
      setSavedIndents(list);
      if (routeEditId) {
        const matched = list.find((r) => r.id === routeEditId);
        if (matched) {
          handleEdit(matched);
        }
      } else if (!editingId) {
        setIndentNo((prev) =>
          prev === generateDefaultIndentNo(0) ? generateDefaultIndentNo(list.length) : prev
        );
      }

      setPurchaseItems(Array.isArray(itemsRes.data?.data) ? itemsRes.data.data : []);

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

      setUoms(
        Array.from(
          new Set<string>(
            (Array.isArray(uomList) ? uomList : [])
              .map((u: any) => String(u.name || "").trim())
              .filter(Boolean)
          )
        ).sort((a, b) => a.localeCompare(b))
      );

      const joList = Array.isArray(jobsRes.data?.data) ? jobsRes.data.data : [];
      setJobNos(
        Array.from(
          new Set<string>(joList.map((j: any) => String(j.jobNo || "").trim()).filter(Boolean))
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const prefill = (location.state as any)?.prefillItems;
    if (!routeEditId && Array.isArray(prefill) && prefill.length > 0) {
      setItems(
        prefill.map((p: any) => ({
          itemCode: String(p.itemCode || ""),
          itemDescription: String(p.itemDescription || ""),
          specification: String(p.specification || ""),
          uom: String(p.uom || "Pcs"),
          requiredQty: String(p.requiredQty || ""),
          remarks: String(p.remarks || "Auto Reorder (Below MAX Level)"),
        }))
      );
      setRemarks("Auto-generated from IMS For Indent low-stock shortlist");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePurpose = (p: string) => {
    setPurposes((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const updateRow = (idx: number, field: keyof IndentLineItem, val: string) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (field === "itemCode") {
          const matched = purchaseItems.find(
            (it) => String(it.item_code || "").trim().toLowerCase() === val.trim().toLowerCase()
          );
          if (matched) {
            return {
              ...row,
              itemCode: val,
              itemDescription: matched.material_name || row.itemDescription,
              specification: matched.description || row.specification,
              uom: matched.stock_unit || matched.billing_unit || row.uom,
            };
          }
        }
        if (field === "itemDescription") {
          const matched = purchaseItems.find(
            (it) => String(it.material_name || "").trim().toLowerCase() === val.trim().toLowerCase()
          );
          if (matched) {
            return {
              ...row,
              itemCode: matched.item_code || row.itemCode,
              itemDescription: val,
              specification: matched.description || row.specification,
              uom: matched.stock_unit || matched.billing_unit || row.uom,
            };
          }
        }
        return { ...row, [field]: val };
      })
    );
  };

  const addRow = () => setItems((prev) => [...prev, createEmptyRow()]);

  const removeRow = (idx: number) => {
    setItems((prev) => (prev.length <= 1 ? [createEmptyRow()] : prev.filter((_, i) => i !== idx)));
  };

  const resetForm = (nextCount?: number) => {
    setEditingId("");
    setIndentNo(generateDefaultIndentNo(nextCount ?? savedIndents.length));
    setIndentDate(getTodayIso());
    setRequiredBy("");
    setDepartment("");
    setProjectJobNo("");
    setPurposes(["Production"]);
    setPurposeOther("");
    setPriority("Normal");
    setItems(createDefaultRows());
    setRemarks("");
    setRequestedByName("");
    setRequestedByDesignation("");
    setRequestedBySignature("");
    setDeptHeadName("");
    setDeptHeadDesignation("");
    setDeptHeadSignature("");
    setApprovalStatus("");
    setApprovalSignature("");
    setApprovalDate("");
  };

  const handleSave = async () => {
    const filledItems = items.filter(
      (r) =>
        r.itemCode.trim() ||
        r.itemDescription.trim() ||
        r.specification.trim() ||
        r.requiredQty.trim()
    );
    if (filledItems.length === 0) {
      alert("Please add at least one item in the Indent Request.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        id: editingId || undefined,
        indentNo: indentNo.trim(),
        indentDate,
        requiredBy,
        department: department.trim(),
        projectJobNo: projectJobNo.trim(),
        purposes,
        purposeOther: purposeOther.trim(),
        priority,
        items: filledItems,
        remarks: remarks.trim(),
        requestedByName: requestedByName.trim(),
        requestedByDesignation: requestedByDesignation.trim(),
        requestedBySignature: requestedBySignature.trim(),
        deptHeadName: deptHeadName.trim(),
        deptHeadDesignation: deptHeadDesignation.trim(),
        deptHeadSignature: deptHeadSignature.trim(),
        approvalStatus,
        approvalSignature: approvalSignature.trim(),
        approvalDate,
      };
      const res = await axiosInstance.post("/purchase/indents", payload);
      const saved: IndentRecord = res.data?.data;
      if (saved?.id) setEditingId(saved.id);
      if (saved?.indentNo) setIndentNo(saved.indentNo);
      await loadData();
      showToast(`Indent "${saved?.indentNo || indentNo}" saved successfully.`);
    } catch (err: any) {
      alert(err?.response?.data?.error?.message || "Failed to save Indent Request.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (rec: IndentRecord) => {
    setEditingId(rec.id);
    setIndentNo(rec.indentNo || "");
    setIndentDate(rec.indentDate || getTodayIso());
    setRequiredBy(rec.requiredBy || "");
    setDepartment(rec.department || "");
    setProjectJobNo(rec.projectJobNo || "");
    setPurposes(Array.isArray(rec.purposes) ? rec.purposes : []);
    setPurposeOther(rec.purposeOther || "");
    setPriority((rec.priority as any) || "Normal");
    const recItems = Array.isArray(rec.items) && rec.items.length > 0 ? rec.items : [];
    const padded = [...recItems];
    while (padded.length < 3) padded.push(createEmptyRow());
    setItems(padded);
    setRemarks(rec.remarks || "");
    setRequestedByName(rec.requestedByName || "");
    setRequestedByDesignation(rec.requestedByDesignation || "");
    setRequestedBySignature(rec.requestedBySignature || "");
    setDeptHeadName(rec.deptHeadName || "");
    setDeptHeadDesignation(rec.deptHeadDesignation || "");
    setDeptHeadSignature(rec.deptHeadSignature || "");
    setApprovalStatus((rec.approvalStatus as any) || "");
    setApprovalSignature(rec.approvalSignature || "");
    setApprovalDate(rec.approvalDate || "");
    setShowList(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (rec: IndentRecord) => {
    if (!window.confirm(`Delete Indent "${rec.indentNo}"?`)) return;
    try {
      await axiosInstance.delete(`/purchase/indents/${encodeURIComponent(rec.id)}`);
      if (editingId === rec.id) resetForm(Math.max(0, savedIndents.length - 1));
      await loadData();
      showToast(`Deleted ${rec.indentNo}`);
    } catch {
      alert("Failed to delete Indent.");
    }
  };

  const handlePrint = (rec?: IndentRecord) => {
    const d = rec || {
      indentNo,
      indentDate,
      requiredBy,
      department,
      projectJobNo,
      purposes,
      purposeOther,
      priority,
      items,
      remarks,
      requestedByName,
      requestedByDesignation,
      requestedBySignature,
      deptHeadName,
      deptHeadDesignation,
      deptHeadSignature,
      approvalStatus,
      approvalSignature,
      approvalDate,
    };

    const printRows = [...(d.items || [])];
    while (printRows.length < 3) printRows.push(createEmptyRow());

    const checkBox = (checked: boolean) => (checked ? "&#9745;" : "&#9744;");

    const rowsHtml = printRows
      .map(
        (r, i) => `
        <tr>
          <td style="text-align:center;font-weight:600;">${i + 1}</td>
          <td style="text-align:center;font-family:monospace;font-weight:600;">${escapeHtml(r.itemCode)}</td>
          <td>${escapeHtml(r.itemDescription)}</td>
          <td>${escapeHtml(r.specification)}</td>
          <td style="text-align:center;">${escapeHtml(r.uom)}</td>
          <td style="text-align:center;font-weight:600;">${escapeHtml(r.requiredQty)}</td>
          <td>${escapeHtml(r.remarks)}</td>
        </tr>
      `
      )
      .join("");

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Indent Request - ${escapeHtml(d.indentNo)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Inter', Arial, Helvetica, sans-serif; color: #0F172A; }
    body { margin: 0; padding: 12px; background: #fff; }
    .sheet { border: 1.5px solid #CBD5E1; border-radius: 10px; padding: 20px 24px; }
    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
    .title { font-size: 26px; font-weight: 800; letter-spacing: 0.04em; color: #0F172A; }
    .meta-box { border: 1px solid #CBD5E1; background: #F8FAFC; border-radius: 8px; padding: 8px 14px; font-size: 12px; min-width: 240px; }
    .meta-box div { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; }
    .info-bar { display: flex; border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; font-size: 12.5px; gap: 20px; }
    .info-col { flex: 1; display: flex; flex-direction: column; gap: 8px; }
    .info-col.right { border-left: 1px solid #CBD5E1; padding-left: 20px; flex: 1.3; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px; }
    th { background: #1E293B; color: #fff; padding: 8px 10px; border: 1px solid #1E293B; text-align: center; font-weight: 700; }
    td { border: 1px solid #CBD5E1; padding: 8px 10px; height: 30px; }
    .remarks { border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; font-size: 12.5px; min-height: 46px; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #CBD5E1; border-radius: 8px; overflow: hidden; font-size: 12px; }
    .sign-col { border-right: 1px solid #CBD5E1; }
    .sign-col:last-child { border-right: none; }
    .sign-head { background: #E2E8F0; text-align: center; font-weight: 700; padding: 7px; border-bottom: 1px solid #CBD5E1; }
    .sign-body { padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="title">INDENT REQUEST</div>
      <div class="meta-box">
        <div><strong>Indent No. :</strong><span>${escapeHtml(d.indentNo)}</span></div>
        <div><strong>Indent Date :</strong><span>${escapeHtml(formatDisplayDate(d.indentDate))}</span></div>
        <div><strong>Required By :</strong><span>${escapeHtml(formatDisplayDate(d.requiredBy))}</span></div>
      </div>
    </div>

    <div class="info-bar">
      <div class="info-col">
        <div><strong>Department :</strong> ${escapeHtml(d.department)}</div>
        <div><strong>Project / Job No. :</strong> ${escapeHtml(d.projectJobNo)}</div>
      </div>
      <div class="info-col right">
        <div>
          <strong>Purpose :</strong>&nbsp;
          ${PURPOSE_OPTIONS.map((p) => `${checkBox((d.purposes || []).includes(p))} ${p}`).join("&nbsp;&nbsp;&nbsp;")}
          ${d.purposeOther ? ` (${escapeHtml(d.purposeOther)})` : ""}
        </div>
        <div>
          <strong>Priority :</strong>&nbsp;
          ${PRIORITY_OPTIONS.map((pr) => `${checkBox(d.priority === pr)} ${pr}`).join("&nbsp;&nbsp;&nbsp;")}
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:6%;">Sr. No.</th>
          <th style="width:12%;">Item Code</th>
          <th style="width:26%;">Item Name</th>
          <th style="width:20%;">Description</th>
          <th style="width:8%;">UOM</th>
          <th style="width:11%;">Required Qty</th>
          <th style="width:17%;">Remarks</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="remarks"><strong>Remarks :</strong> ${escapeHtml(d.remarks)}</div>

    <div class="sign-grid">
      <div class="sign-col">
        <div class="sign-head">Requested By</div>
        <div class="sign-body">
          <div><strong>Name :</strong> ${escapeHtml(d.requestedByName)}</div>
          <div><strong>Designation :</strong> ${escapeHtml(d.requestedByDesignation)}</div>
        </div>
      </div>
      <div class="sign-col">
        <div class="sign-head">Department Head</div>
        <div class="sign-body">
          <div><strong>Name :</strong> ${escapeHtml(d.deptHeadName)}</div>
          <div><strong>Designation :</strong> ${escapeHtml(d.deptHeadDesignation)}</div>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const w = window.open("", "_blank", "width=1050,height=780");
    if (!w) {
      alert("Popup blocked. Please allow popups to print.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
  };

  return (
    <div
      data-no-enhance="true"
      style={{
        padding: "22px 28px 60px",
        maxWidth: 1340,
        margin: "0 auto",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        color: "#0F172A",
      }}
    >
      {/* Top Page Toolbar */}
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
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#0F172A" }}>
            Indent Creation
          </h1>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => handlePrint()}
            style={{
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #0F766E",
              background: "#F0FDFA",
              color: "#0F766E",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Print / PDF
          </button>
        </div>
      </div>

      {toast && (
        <div
          style={{
            marginBottom: 14,
            padding: "10px 16px",
            borderRadius: 8,
            background: "#ECFDF5",
            border: "1px solid #6EE7B7",
            color: "#065F46",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          ✓ {toast}
        </div>
      )}

      {showList ? (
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
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                  <th style={listThStyle}>Indent No.</th>
                  <th style={listThStyle}>Indent Date</th>
                  <th style={listThStyle}>Required By</th>
                  <th style={listThStyle}>Department</th>
                  <th style={listThStyle}>Project / Job No.</th>
                  <th style={listThStyle}>Priority</th>
                  <th style={{ ...listThStyle, textAlign: "center" }}>Items</th>
                  <th style={listThStyle}>Approval</th>
                  <th style={{ ...listThStyle, textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 32, textAlign: "center", color: "#64748B" }}>
                      Loading saved indents...
                    </td>
                  </tr>
                ) : savedIndents.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 32, textAlign: "center", color: "#64748B" }}>
                      No Indent Requests saved yet.
                    </td>
                  </tr>
                ) : (
                  savedIndents.map((rec) => (
                    <tr key={rec.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "11px 14px", fontWeight: 700, color: "#0F172A" }}>
                        {rec.indentNo}
                      </td>
                      <td style={{ padding: "11px 14px" }}>{formatDisplayDate(rec.indentDate) || "—"}</td>
                      <td style={{ padding: "11px 14px" }}>{formatDisplayDate(rec.requiredBy) || "—"}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.department || "—"}</td>
                      <td style={{ padding: "11px 14px" }}>{rec.projectJobNo || "—"}</td>
                      <td style={{ padding: "11px 14px" }}>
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
                      <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 700 }}>
                        {rec.items?.length || 0}
                      </td>
                      <td style={{ padding: "11px 14px" }}>
                        {rec.approvalStatus ? (
                          <span
                            style={{
                              padding: "3px 9px",
                              borderRadius: 999,
                              fontSize: 11.5,
                              fontWeight: 700,
                              background:
                                rec.approvalStatus === "Approved" ? "#DCFCE7" : "#FEE2E2",
                              color: rec.approvalStatus === "Approved" ? "#166534" : "#991B1B",
                            }}
                          >
                            {rec.approvalStatus}
                          </span>
                        ) : (
                          <span style={{ color: "#94A3B8", fontSize: 12 }}>Pending</span>
                        )}
                      </td>
                      <td style={{ padding: "11px 14px", textAlign: "center", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => handleEdit(rec)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #CBD5E1",
                              background: "#FFFFFF",
                              color: "#1E293B",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Open / Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrint(rec)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: 6,
                              border: "1px solid #0F766E",
                              background: "#F0FDFA",
                              color: "#0F766E",
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                          >
                            Print
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(rec)}
                            style={{
                              padding: "4px 10px",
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Professional Indent Request Document Sheet */
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: 14,
            padding: "26px 28px",
            boxShadow: "0 4px 20px rgba(15, 23, 42, 0.05)",
          }}
        >
          {/* 1. Document Header: Title on Left | Indent No, Date, Required By Box on Right */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              marginBottom: 20,
              paddingBottom: 16,
              borderBottom: "1px solid #E2E8F0",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: 26,
                  fontWeight: 800,
                  letterSpacing: "0.04em",
                  color: "#0F172A",
                }}
              >
                INDENT REQUEST
              </div>
              <div style={{ fontSize: 12.5, color: "#64748B", marginTop: 2 }}>
                Material Purchase Requisition Form
              </div>
            </div>

            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #CBD5E1",
                borderRadius: 10,
                padding: "12px 16px",
                display: "grid",
                gridTemplateColumns: "102px 175px",
                gap: "8px 10px",
                alignItems: "center",
              }}
            >
              <label style={metaLabelStyle}>Indent No. :</label>
              <input
                type="text"
                value={indentNo}
                onChange={(e) => setIndentNo(e.target.value)}
                style={{ ...fieldInputStyle, fontWeight: 700 }}
              />

              <label style={metaLabelStyle}>Indent Date :</label>
              <input
                type="date"
                value={indentDate}
                onChange={(e) => setIndentDate(e.target.value)}
                style={fieldInputStyle}
              />

              <label style={metaLabelStyle}>Required By :</label>
              <input
                type="date"
                value={requiredBy}
                onChange={(e) => setRequiredBy(e.target.value)}
                style={fieldInputStyle}
              />
            </div>
          </div>

          {/* 2. Department / Project & Purpose / Priority Band */}
          <div
            style={{
              border: "1px solid #CBD5E1",
              borderRadius: 10,
              padding: "16px 20px",
              marginBottom: 20,
              display: "grid",
              gridTemplateColumns: "1fr 1.35fr",
              gap: 24,
              background: "#FFFFFF",
            }}
          >
            {/* Left: Department & Project/Job No */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "130px 1fr",
                gap: "12px 10px",
                alignItems: "center",
              }}
            >
              <label style={metaLabelStyle}>Department :</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                style={fieldInputStyle}
              >
                <option value="">-- Select Department --</option>
                {Array.from(
                  new Set([...departments, ...(department ? [department] : [])])
                )
                  .sort((a, b) => a.localeCompare(b))
                  .map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
              </select>

              <label style={metaLabelStyle}>Project / Job No. :</label>
              <input
                type="text"
                list="indent-job-options"
                value={projectJobNo}
                onChange={(e) => setProjectJobNo(e.target.value)}
                style={fieldInputStyle}
              />
            </div>

            {/* Right: Purpose & Priority */}
            <div
              style={{
                borderLeft: "1px solid #E2E8F0",
                paddingLeft: 24,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
                <span style={{ ...metaLabelStyle, minWidth: 74 }}>Purpose :</span>
                {PURPOSE_OPTIONS.map((p) => {
                  const checked = purposes.includes(p);
                  return (
                    <label
                      key={p}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 13,
                        fontWeight: checked ? 700 : 500,
                        color: "#0F172A",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePurpose(p)}
                        style={{ width: 15, height: 15, accentColor: "#1E293B", cursor: "pointer" }}
                      />
                      <span>{p}</span>
                    </label>
                  );
                })}
                {purposes.includes("Others") && (
                  <input
                    type="text"
                    value={purposeOther}
                    onChange={(e) => setPurposeOther(e.target.value)}
                    placeholder="Specify"
                    style={{ ...fieldInputStyle, width: 130 }}
                  />
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
                <span style={{ ...metaLabelStyle, minWidth: 74 }}>Priority :</span>
                {PRIORITY_OPTIONS.map((pr) => {
                  const active = priority === pr;
                  return (
                    <label
                      key={pr}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 13,
                        fontWeight: active ? 700 : 500,
                        color:
                          active && pr === "Urgent"
                            ? "#DC2626"
                            : active && pr === "High"
                            ? "#D97706"
                            : "#0F172A",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => setPriority(pr)}
                        style={{ width: 15, height: 15, accentColor: "#1E293B", cursor: "pointer" }}
                      />
                      <span>{pr}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Line Items Table */}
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
                style={{ width: "100%", borderCollapse: "collapse", minWidth: 960, fontSize: 13 }}
              >
                <thead>
                  <tr style={{ background: "#1E293B", color: "#FFFFFF" }}>
                    <th style={{ ...gridThStyle, width: 64, textAlign: "center" }}>Sr. No.</th>
                    <th style={{ ...gridThStyle, width: 150 }}>Item Code</th>
                    <th style={{ ...gridThStyle, minWidth: 230 }}>Item Name</th>
                    <th style={{ ...gridThStyle, minWidth: 190 }}>Description</th>
                    <th style={{ ...gridThStyle, width: 110 }}>UOM</th>
                    <th style={{ ...gridThStyle, width: 125 }}>Required Quantity</th>
                    <th style={{ ...gridThStyle, minWidth: 170 }}>Remarks</th>
                    <th style={{ ...gridThStyle, width: 40 }} />
                  </tr>
                </thead>
                <tbody>
                  {items.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: "1px solid #E2E8F0" }}>
                      <td
                        style={{
                          padding: "8px 10px",
                          textAlign: "center",
                          fontWeight: 700,
                          color: "#334155",
                          borderRight: "1px solid #E2E8F0",
                          background: "#F8FAFC",
                        }}
                      >
                        {idx + 1}
                      </td>
                      <td style={gridTdStyle}>
                        <select
                          value={row.itemCode}
                          onChange={(e) => updateRow(idx, "itemCode", e.target.value)}
                          style={{ ...cellInputStyle, fontFamily: "monospace", fontWeight: 600 }}
                        >
                          <option value="">-- Select --</option>
                          {purchaseItems
                            .filter((it) => it.item_code)
                            .map((it) => (
                              <option key={it.id} value={it.item_code || ""}>
                                {it.item_code} — {it.material_name}
                              </option>
                            ))}
                          {row.itemCode &&
                            !purchaseItems.some((it) => it.item_code === row.itemCode) && (
                              <option value={row.itemCode}>{row.itemCode}</option>
                            )}
                        </select>
                      </td>
                      <td style={gridTdStyle}>
                        <input
                          type="text"
                          list="indent-item-names"
                          value={row.itemDescription}
                          onChange={(e) => updateRow(idx, "itemDescription", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td style={gridTdStyle}>
                        <input
                          type="text"
                          value={row.specification}
                          onChange={(e) => updateRow(idx, "specification", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td style={gridTdStyle}>
                        <input
                          type="text"
                          list="indent-uom-options"
                          value={row.uom}
                          onChange={(e) => updateRow(idx, "uom", e.target.value)}
                          style={{ ...cellInputStyle, textAlign: "center" }}
                        />
                      </td>
                      <td style={gridTdStyle}>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={row.requiredQty}
                          onChange={(e) => updateRow(idx, "requiredQty", e.target.value)}
                          style={{ ...cellInputStyle, textAlign: "center", fontWeight: 700 }}
                        />
                      </td>
                      <td style={gridTdStyle}>
                        <input
                          type="text"
                          value={row.remarks}
                          onChange={(e) => updateRow(idx, "remarks", e.target.value)}
                          style={cellInputStyle}
                        />
                      </td>
                      <td style={{ padding: 6, textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          title="Remove row"
                          style={{
                            border: "none",
                            background: "transparent",
                            color: "#DC2626",
                            fontSize: 16,
                            fontWeight: 700,
                            cursor: "pointer",
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ padding: "10px 14px", background: "#F8FAFC", borderTop: "1px solid #E2E8F0" }}>
              <button
                type="button"
                onClick={addRow}
                style={{
                  padding: "5px 12px",
                  borderRadius: 6,
                  border: "1px dashed #334155",
                  background: "#FFFFFF",
                  color: "#1E293B",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                + Add Row
              </button>
            </div>
          </div>

          {/* 4. General Remarks Box */}
          <div
            style={{
              border: "1px solid #CBD5E1",
              borderRadius: 10,
              padding: "12px 16px",
              marginBottom: 20,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <label style={{ ...metaLabelStyle, whiteSpace: "nowrap" }}>Remarks :</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              style={{ ...fieldInputStyle, flex: 1 }}
            />
          </div>

          {/* 5. Bottom 2-Column Sign-Off Block */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              border: "1px solid #CBD5E1",
              borderRadius: 10,
              overflow: "hidden",
            }}
          >
            {/* Requested By */}
            <div style={{ borderRight: "1px solid #CBD5E1" }}>
              <div style={signHeaderStyle}>Requested By</div>
              <div style={signBodyStyle}>
                <label style={signLabelStyle}>Name :</label>
                <input
                  type="text"
                  value={requestedByName}
                  onChange={(e) => setRequestedByName(e.target.value)}
                  style={fieldInputStyle}
                />
                <label style={signLabelStyle}>Designation :</label>
                <input
                  type="text"
                  value={requestedByDesignation}
                  onChange={(e) => setRequestedByDesignation(e.target.value)}
                  style={fieldInputStyle}
                />
              </div>
            </div>

            {/* Department Head */}
            <div>
              <div style={signHeaderStyle}>Department Head</div>
              <div style={signBodyStyle}>
                <label style={signLabelStyle}>Name :</label>
                <input
                  type="text"
                  value={deptHeadName}
                  onChange={(e) => setDeptHeadName(e.target.value)}
                  style={fieldInputStyle}
                />
                <label style={signLabelStyle}>Designation :</label>
                <input
                  type="text"
                  value={deptHeadDesignation}
                  onChange={(e) => setDeptHeadDesignation(e.target.value)}
                  style={fieldInputStyle}
                />
              </div>
            </div>
          </div>

          {/* Bottom Save Action */}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              marginTop: 20,
              paddingTop: 16,
              borderTop: "1px solid #E2E8F0",
            }}
          >
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              style={{
                padding: "10px 26px",
                borderRadius: 8,
                border: "none",
                background: saving ? "#94A3B8" : "#1E293B",
                color: "#FFFFFF",
                fontSize: 14,
                fontWeight: 700,
                cursor: saving ? "not-allowed" : "pointer",
              }}
            >
              {saving ? "Saving..." : editingId ? "Update Indent" : "Save Indent"}
            </button>
          </div>

          {/* Datalists for linked Master Data */}
          <datalist id="indent-dept-options">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <datalist id="indent-job-options">
            {jobNos.map((j) => (
              <option key={j} value={j} />
            ))}
          </datalist>
          <datalist id="indent-item-names">
            {purchaseItems
              .filter((it) => it.material_name)
              .map((it) => (
                <option key={it.id} value={it.material_name} />
              ))}
          </datalist>
          <datalist id="indent-uom-options">
            {uoms.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
        </div>
      )}
    </div>
  );
}

const metaLabelStyle: React.CSSProperties = {
  fontSize: 12.5,
  fontWeight: 700,
  color: "#1E293B",
};

const fieldInputStyle: React.CSSProperties = {
  width: "100%",
  height: 34,
  padding: "0 10px",
  borderRadius: 6,
  border: "1px solid #CBD5E1",
  fontSize: 13,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const gridThStyle: React.CSSProperties = {
  padding: "10px 10px",
  textAlign: "left",
  fontSize: 12,
  fontWeight: 700,
  borderRight: "1px solid #334155",
  whiteSpace: "nowrap",
};

const gridTdStyle: React.CSSProperties = {
  padding: 6,
  borderRight: "1px solid #E2E8F0",
};

const cellInputStyle: React.CSSProperties = {
  width: "100%",
  height: 32,
  padding: "0 8px",
  borderRadius: 5,
  border: "1px solid #E2E8F0",
  fontSize: 12.5,
  color: "#0F172A",
  background: "#FFFFFF",
  outline: "none",
  boxSizing: "border-box",
};

const signHeaderStyle: React.CSSProperties = {
  background: "#E2E8F0",
  padding: "9px 12px",
  textAlign: "center",
  fontSize: 13,
  fontWeight: 700,
  color: "#0F172A",
  borderBottom: "1px solid #CBD5E1",
};

const signBodyStyle: React.CSSProperties = {
  padding: "14px 16px",
  display: "grid",
  gridTemplateColumns: "92px 1fr",
  gap: "10px 8px",
  alignItems: "center",
};

const signLabelStyle: React.CSSProperties = {
  fontSize: 12.5,
  fontWeight: 600,
  color: "#334155",
};

const listThStyle: React.CSSProperties = {
  padding: "11px 14px",
  textAlign: "left",
  fontSize: 11.5,
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  whiteSpace: "nowrap",
};
