import React, { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { fmsApi, FmsStep } from "../api/fmsApi";
import { employeesApi, EmployeeRecord } from "../../admin/organization/employees/api/employeesApi";
import { useAuthStore } from "../../auth/hooks/useAuthStore";
import { useIsSystemAdmin } from "../../auth/hooks/usePermissions";
import { axiosInstance } from "../../../services/api/axiosInstance";
import { useTableFreeze } from "../../../shared/hooks/useTableFreeze";
import { formatIndianShortDateTime, parseUtcDateTime } from "../../../shared/utils/dateUtils";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import "./Fms.css";

const isTaskOwnerMerchant = (employee: EmployeeRecord) =>
  employee.status === "active" && !!employee.userId &&
  /\bmerchant\b/i.test(employee.designationTitle || "");

export function FmsGridViewPage() {
  const { fmsId } = useParams();
  const navigate = useNavigate();
  const [steps, setSteps] = useState<FmsStep[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [instances, setInstances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [fmsName, setFmsName] = useState<string>("");
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  const [selectedInstances, setSelectedInstances] = useState<string[]>([]);
  const gridTableRef = useRef<HTMLTableElement>(null);

  const isOwnerAssignable = (instance: any) => instance.status === "In Progress" &&
    (instance.steps || []).some((instanceStep: any) => {
      const definition = steps.find(step => step.id === instanceStep.fmsStepId);
      return definition && (!definition.doerEmployeeIds || definition.doerEmployeeIds.length === 0) &&
        ["Pending", "In Progress", "Under Process"].includes(instanceStep.status);
    });

  const visibleAssignableIds = () => {
    const visibleRows = gridTableRef.current?.querySelectorAll<HTMLTableRowElement>("tbody > tr[data-fms-instance-id]");
    const visible = visibleRows ? new Set(Array.from(visibleRows)
      .filter(row => !row.hidden && window.getComputedStyle(row).display !== "none")
      .map(row => row.dataset.fmsInstanceId)) : null;
    return instances.filter(instance => isOwnerAssignable(instance) && (!visible || visible.has(instance.id)))
      .map(instance => instance.id as string);
  };

  const selectEligibleOrders = (checked = true) => {
    const ids = visibleAssignableIds();
    if (checked && new Set([...selectedInstances.filter(id => instances.some(instance => instance.id === id && isOwnerAssignable(instance))), ...ids]).size > 100) { alert("Select up to 100 eligible orders per batch. Narrow the table filters first."); return; }
    setSelectedInstances(previous => checked
      ? [...new Set([...previous.filter(id => instances.some(instance => instance.id === id && isOwnerAssignable(instance))), ...ids])]
      : previous.filter(id => !ids.includes(id)));
  };

  const [showOwnerDialog, setShowOwnerDialog] = useState(false);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [ownerCandidates, setOwnerCandidates] = useState<EmployeeRecord[]>([]);
  const [ownerEmployeeId, setOwnerEmployeeId] = useState("");
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [savingOwner, setSavingOwner] = useState(false);

  useEffect(() => {
    if (!showOwnerDialog) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      employeesApi.listForDropdown(ownerSearch).then(records => {
        if (!cancelled) setOwnerCandidates(records.filter(isTaskOwnerMerchant));
      }).catch(() => { if (!cancelled) setOwnerError("Could not load merchants. Please retry."); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [showOwnerDialog, ownerSearch]);

  const openOwnerDialog = () => {
    const selected = instances.filter(instance => selectedInstances.includes(instance.id));
    if (!selected.length || selected.length > 100 || selected.some(instance => !isOwnerAssignable(instance))) {
      alert("Select up to 100 ongoing orders with remaining merchant tasks. Use Select eligible orders to exclude completed orders."); return;
    }
    setOwnerSearch(""); setOwnerEmployeeId(""); setOwnerError(null);
    setOwnerCandidates(employees.filter(isTaskOwnerMerchant));
    setShowOwnerDialog(true);
  };

  const assignOwner = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingOwner || !ownerEmployeeId) return;
    const selected = instances.filter(instance => selectedInstances.includes(instance.id));
    setSavingOwner(true); setOwnerError(null);
    try {
      const results = await fmsApi.assignTaskOwner({ instanceIds: selected.map(instance => instance.id),
        taskOwnerEmployeeId: ownerEmployeeId,
        expectedOwners: Object.fromEntries(selected.map(instance => [instance.id, instance.taskOwnerId || instance.creatorId || null])) });
      setShowOwnerDialog(false); setSelectedInstances([]);
      await fetchData();
      alert(`Task owner assigned for ${results.length} FMS instance(s). Original creator and completed history preserved.`);
    } catch (error: any) {
      setOwnerError(error.response?.data?.message || "Task ownership could not be updated.");
    } finally { setSavingOwner(false); }
  };

  const [noteModal, setNoteModal] = useState<{
    instanceStepId: string;
    referenceTitle: string;
    stepName: string;
    notes: Array<{ id?: string; text: string; authorName?: string; createdAt?: string }>;
    canAdd: boolean;
  } | null>(null);
  const [newNoteText, setNewNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [updatingNote, setUpdatingNote] = useState(false);

  const extractStepNotes = (stepData: any): Array<{ id?: string; text: string; authorName?: string; createdAt?: string; updatedAt?: string }> => {
    const notes = Array.isArray(stepData?.inputData?.notes) ? stepData.inputData.notes : [];
    if (notes.length > 0) return notes;
    if (stepData?.inputData?.comments && String(stepData.inputData.comments).trim()) {
      return [{ id: "legacy-comment", text: String(stepData.inputData.comments).trim(), authorName: stepData.completedByName || "User", createdAt: stepData.completedAt }];
    }
    return [];
  };

  const handleSaveGridNote = async () => {
    if (!noteModal || !newNoteText.trim()) return;
    try {
      setSavingNote(true);
      const res = await fmsApi.addStepNote(noteModal.instanceStepId, newNoteText.trim());
      setNewNoteText("");
      setNoteModal((prev) => (prev ? { ...prev, notes: res.notes || prev.notes } : prev));
      fetchData();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleUpdateGridNote = async (noteId: string) => {
    if (!noteModal || !editingNoteText.trim()) return;
    try {
      setUpdatingNote(true);
      const res = await fmsApi.updateStepNote(noteModal.instanceStepId, noteId, editingNoteText.trim());
      setEditingNoteId(null);
      setEditingNoteText("");
      setNoteModal((prev) => (prev ? { ...prev, notes: res.notes || prev.notes } : prev));
      fetchData();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to update note.");
    } finally {
      setUpdatingNote(false);
    }
  };

  const user = useAuthStore((s) => s.user);
  const isSystemAdmin = useIsSystemAdmin();

  const availableColumns = useMemo(() => [
    ...(isSystemAdmin ? [{ key: "checkbox", label: "Selection Checkbox", width: 44 }] : []),
    { key: "refId", label: "Reference ID", width: 140 },
    { key: "aliasName", label: "Alias Name", width: 160 },
    { key: "createdBy", label: "Created By", width: 140 },
    { key: "date", label: "Date", width: 120 },
    { key: "status", label: "Overall Status", width: 120 },
    ...(isSystemAdmin ? [{ key: "actions", label: "Actions", width: 90 }] : []),
  ], [isSystemAdmin]);

  const {
    getContainerStyle,
    getStickyHeaderStyle,
    getStickyCellStyle,
  } = useTableFreeze({
    tableKey: "fms_grid",
    availableColumns,
    minimumFreezeColumns: isSystemAdmin ? 3 : 2,
    defaultSettings: {
      freezeColumns: 0,
      freezeHeader: true,
      tableMaxHeight: "72vh",
    },
  });

  const fetchData = async () => {
    try {
      let currentEmployeeId = null;
      if (user) {
        try {
          const empRes = await axiosInstance.get("/employees/me");
          currentEmployeeId = empRes.data?.data?.id;
          setMyEmployeeId(currentEmployeeId);
        } catch (e) {
          console.warn("Could not fetch current employee profile");
        }
      }

      const [stepsRes, fmsListRes, instancesRes] = await Promise.all([
        fmsApi.getSteps(fmsId as string),
        fmsApi.getAll(),
        fmsApi.getInstances(fmsId as string)
      ]);

      let empRes: any[] = [];
      try {
        empRes = await employeesApi.listForDropdown();
      } catch (e) {
        console.warn("Failed to load employees list (possibly lack of permissions)");
      }

      setSteps(stepsRes);
      setEmployees(empRes);
      setInstances(instancesRes);
      const fms = fmsListRes.find((f) => f.id === fmsId);
      if (fms) setFmsName(fms.name);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (fmsId) {
      fetchData();
    }
  }, [fmsId]);

  const handleDelete = async (instanceId: string) => {
    if (!window.confirm("Are you sure you want to delete this instance? This action cannot be undone.")) return;
    try {
      await fmsApi.deleteInstance(instanceId);
      // Refresh list
      fetchData();
    } catch (err) {
      console.error(err);
      alert("Failed to delete instance");
    }
  };

  const handleBulkDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedInstances.length} selected instances? This action cannot be undone.`)) return;
    try {
      setLoading(true);
      await Promise.all(selectedInstances.map(id => fmsApi.deleteInstance(id)));
      setSelectedInstances([]);
      await fetchData();
    } catch (err) {
      console.error(err);
      alert("Failed to delete some instances.");
      setLoading(false);
    }
  };

  const handleCompleteTask = async (instanceStepId: string, stepName: string, status: string) => {
    const displayStatus = status === 'Skipped' ? 'Not Applicable' : status;
    if (!window.confirm(`Are you sure you want to change the status of '${stepName}' to ${displayStatus}?`)) return;
    try {
      await fmsApi.completeTask(instanceStepId, { status });
      fetchData();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to update status");
    }
  };

  if (loading) return <div>Loading...</div>;

  const visibleSteps = steps;

  return (
    <div className="fms-container" style={{ maxWidth: "1400px", padding: "32px" }}>
      <div style={{
        background: "#ffffff",
        borderRadius: "12px",
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)",
        border: "1px solid #f1f5f9",
        overflow: "hidden"
      }}>
        {/* Sleek Header */}
        <div style={{
          padding: "24px 32px",
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
          color: "white",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}>
          <div>
            <h2 style={{
              margin: 0,
              fontSize: "1.25rem",
              fontWeight: 600,
              letterSpacing: "0.025em",
              display: "flex",
              alignItems: "center",
              gap: "12px"
            }}>
              <span style={{
                background: "rgba(255,255,255,0.1)",
                padding: "6px 10px",
                borderRadius: "6px",
                fontSize: "0.85rem"
              }}>
                GRID VIEW
              </span>
              {fmsName}
            </h2>
            <p style={{ margin: "6px 0 0", color: "#94a3b8", fontSize: "0.9rem" }}>Track and manage all instances for this process</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
            {isSystemAdmin && (
              <>
                <button type="button" onClick={() => selectEligibleOrders()} className="fms-btn-primary"
                  title="Select ongoing orders with remaining merchant tasks in the current filtered page">
                  Select eligible orders
                </button>
                {selectedInstances.length > 0 && <button type="button" onClick={() => setSelectedInstances([])}>Clear selection</button>}
              </>
            )}
            {isSystemAdmin && selectedInstances.length > 0 && (
              <button type="button" onClick={openOwnerDialog} className="fms-btn-primary">
                Assign Task Owner ({selectedInstances.length})
              </button>
            )}
            {isSystemAdmin && selectedInstances.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="fms-btn-primary"
                style={{
                  background: "#dc2626",
                  color: "#fff",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: "6px",
                  fontSize: "0.9rem",
                  fontWeight: "bold",
                  cursor: "pointer",
                  transition: "all 0.2s ease"
                }}
              >
                DELETE SELECTED ({selectedInstances.length})
              </button>
            )}
            <button
              onClick={() => navigate("/admin/fms/list")}
              className="fms-btn-primary"
            style={{
              background: "#ffc107",
              color: "#333",
              border: "none",
              padding: "8px 16px",
              borderRadius: "6px",
              fontSize: "0.9rem",
              fontWeight: "bold",
              cursor: "pointer",
              transition: "all 0.2s ease"
            }}
          >
            BACK TO LIST
            </button>
          </div>
        </div>

        {/* Table Area */}
        <div style={getContainerStyle()}>
          {steps.length === 0 ? (
            <div style={{ padding: "4rem 2rem", textAlign: "center", color: "#64748b" }}>
              <p style={{ fontSize: "1.1rem", marginBottom: "8px" }}>No steps configured for this FMS.</p>
              <p style={{ fontSize: "0.9rem" }}>Please add steps to the FMS Manager first.</p>
            </div>
          ) : (
            <table ref={gridTableRef} style={{ width: "max-content", minWidth: "100%", borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" }}>
              <thead>
                {/* Row 1: Step Group Super-Headers & Category Indicators */}
                <tr>
                  {isSystemAdmin && (
                    <th style={getStickyHeaderStyle(0, { topOffset: 0, customStyle: { ...metaTopHeaderStyle, textAlign: "center" } })}></th>
                  )}
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 1 : 0, { topOffset: 0, customStyle: metaTopHeaderStyle })}>INFO</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 2 : 1, { topOffset: 0, customStyle: metaTopHeaderStyle })}>DETAILS</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 3 : 2, { topOffset: 0, customStyle: metaTopHeaderStyle })}>CREATOR</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 4 : 3, { topOffset: 0, customStyle: metaTopHeaderStyle })}>DATE</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 5 : 4, { topOffset: 0, customStyle: { ...metaTopHeaderStyle, textAlign: "center" } })}>STATUS</th>
                  {isSystemAdmin && (
                    <th style={getStickyHeaderStyle(6, { topOffset: 0, customStyle: { ...metaTopHeaderStyle, textAlign: "center" } })}>ACTION</th>
                  )}
                  {visibleSteps.map((step, sIdx) => {
                    const originalIndex = steps.findIndex(s => s.id === step.id);
                    return (
                      <th
                        key={step.id}
                        colSpan={6}
                        data-no-filter="true"
                        style={getStickyHeaderStyle(undefined, {
                          topOffset: 0,
                          customStyle: stepGroupHeaderStyle,
                        })}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
                          <span style={{
                            background: "#dbeafe",
                            color: "#1d4ed8",
                            padding: "2px 8px",
                            borderRadius: "4px",
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            letterSpacing: "0.05em"
                          }}>
                            STEP {originalIndex !== -1 ? originalIndex + 1 : sIdx + 1}
                          </span>
                          <span
                            title={step.stepName}
                            style={{
                              fontSize: "0.75rem",
                              color: "#0f172a",
                              fontWeight: 600,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              maxWidth: "400px"
                            }}
                          >
                            {step.stepName}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>

                {/* Row 2: Field Subheaders */}
                <tr>
                  {isSystemAdmin && (
                    <th style={getStickyHeaderStyle(0, { topOffset: "38px", customStyle: { ...headerStyle, textAlign: "center" } })}>
                      <input
                        type="checkbox"
                        aria-label="Select all eligible orders on this page"
                        title="Select ongoing orders with remaining merchant tasks; completed orders stay unselected"
                        checked={instances.some(isOwnerAssignable) && instances.filter(isOwnerAssignable).every(instance => selectedInstances.includes(instance.id))}
                        onChange={(e) => selectEligibleOrders(e.target.checked)}
                        style={{ cursor: "pointer" }}
                      />
                    </th>
                  )}
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 1 : 0, { topOffset: "38px", customStyle: headerStyle })}>Reference ID</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 2 : 1, { topOffset: "38px", customStyle: headerStyle })}>Alias Name</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 3 : 2, { topOffset: "38px", customStyle: headerStyle })}>Created By</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 4 : 3, { topOffset: "38px", customStyle: headerStyle })}>Date</th>
                  <th style={getStickyHeaderStyle(isSystemAdmin ? 5 : 4, { topOffset: "38px", customStyle: { ...headerStyle, textAlign: "center" } })}>Overall Status</th>
                  {isSystemAdmin && <th style={getStickyHeaderStyle(6, { topOffset: "38px", customStyle: { ...headerStyle, textAlign: "center" } })}>Actions</th>}
                  {visibleSteps.map((step) => (
                    <React.Fragment key={`sub-${step.id}`}>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "150px", minWidth: "150px", maxWidth: "150px" } })} data-no-filter="true">Doer</th>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "155px", minWidth: "155px", maxWidth: "155px" } })} data-no-filter="true">Plan Date</th>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "155px", minWidth: "155px", maxWidth: "155px" } })} data-no-filter="true">Actual Date</th>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "100px", minWidth: "100px", maxWidth: "100px" } })} data-no-filter="true">Delay</th>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "135px", minWidth: "135px", maxWidth: "135px" } })} data-no-filter="true">Status</th>
                      <th style={getStickyHeaderStyle(undefined, { topOffset: "38px", customStyle: { ...subHeaderStyle, width: "170px", minWidth: "170px", maxWidth: "170px" } })} data-no-filter="true">Note</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {instances.length === 0 ? (
                  <tr>
                    <td colSpan={5 + steps.length * 6 + (isSystemAdmin ? 2 : 0)} style={{ padding: "3rem", textAlign: "center", color: "#94a3b8" }}>
                      No forms submitted yet.
                    </td>
                  </tr>
                ) : (
                  instances.map((instance) => {
                    // Calculate Plan Dates dynamically:
                    // If a predecessor step is completed, its Actual Date (completedAt) is used as the base
                    // for subsequent steps, ensuring that succeeding steps get their full allotted timeline.
                    const planDates: Record<string, Date> = {};
                    const instanceCreatedDate = parseUtcDateTime(instance.createdAt) || new Date();

                    // Map step instance data for fast lookup by fmsStepId, stepName, or instance step id
                    const stepInstanceDataMap = new Map<string, any>();
                    if (instance.steps) {
                      for (const s of instance.steps) {
                        if (s.fmsStepId) stepInstanceDataMap.set(s.fmsStepId, s);
                        if (s.stepName) stepInstanceDataMap.set(s.stepName, s);
                        if (s.id) stepInstanceDataMap.set(s.id, s);
                      }
                    }

                    // Helper to get effective completion date of a prerequisite step:
                    // If completed/skipped with a completedAt date, use that Actual Date.
                    // Otherwise, use the step's calculated planDate.
                    const getPrerequisiteEffectiveDate = (prereqStepId: string): Date | null => {
                      const sData = stepInstanceDataMap.get(prereqStepId);
                      if (sData && (sData.status === 'Completed' || sData.status === 'Skipped') && sData.completedAt) {
                        return parseUtcDateTime(sData.completedAt);
                      }
                      if (planDates[prereqStepId]) {
                        return planDates[prereqStepId];
                      }
                      return null;
                    };

                    for (let stepIdx = 0; stepIdx < steps.length; stepIdx++) {
                      const step = steps[stepIdx];
                      let startDate: Date;

                      // Parse explicit dependencies (dependsOnStepIds)
                      let explicitDeps: string[] = [];
                      if (Array.isArray(step.dependsOnStepIds)) {
                        explicitDeps = step.dependsOnStepIds.filter(Boolean);
                      } else if (typeof step.dependsOnStepIds === 'string') {
                        try {
                          explicitDeps = JSON.parse(step.dependsOnStepIds).filter(Boolean);
                        } catch (e) {
                          explicitDeps = [];
                        }
                      }

                      if (explicitDeps.length > 0) {
                        // Calculate start date as the latest effective date among all prerequisites
                        let maxPrereqTime = 0;
                        let hasFoundPrereq = false;
                        for (const depId of explicitDeps) {
                          const prereqDate = getPrerequisiteEffectiveDate(depId);
                          if (prereqDate) {
                            hasFoundPrereq = true;
                            if (prereqDate.getTime() > maxPrereqTime) {
                              maxPrereqTime = prereqDate.getTime();
                            }
                          }
                        }
                        startDate = (hasFoundPrereq && maxPrereqTime > 0)
                          ? new Date(maxPrereqTime)
                          : new Date(instanceCreatedDate.getTime());
                      } else if (step.isSequential) {
                        // Sequential step without explicit dependsOnStepIds depends on the previous step
                        if (stepIdx > 0) {
                          const prevStep = steps[stepIdx - 1];
                          const prevEffectiveDate = getPrerequisiteEffectiveDate(prevStep.id);
                          startDate = prevEffectiveDate
                            ? new Date(prevEffectiveDate.getTime())
                            : new Date(instanceCreatedDate.getTime());
                        } else {
                          startDate = new Date(instanceCreatedDate.getTime());
                        }
                      } else {
                        // Parallel / Initial step starts at instance creation
                        startDate = new Date(instanceCreatedDate.getTime());
                      }

                      // Plan Date = startDate + timeline
                      const calculatedPlanDate = new Date(startDate.getTime());
                      const timeline = step.timelineHours || 0;
                      if (step.timelineUnit === "days") {
                        calculatedPlanDate.setTime(calculatedPlanDate.getTime() + timeline * 24 * 60 * 60 * 1000);
                      } else {
                        calculatedPlanDate.setTime(calculatedPlanDate.getTime() + timeline * 60 * 60 * 1000);
                      }
                      planDates[step.id] = calculatedPlanDate;
                    }

                    return (
                      <tr key={instance.id} data-fms-instance-id={instance.id} style={{ transition: "background-color 0.2s ease" }} className="grid-row-hover">
                        {isSystemAdmin && (
                          <td style={getStickyCellStyle(0, { customStyle: { ...cellStyle, textAlign: "center", width: "44px" } })}>
                            <input
                              type="checkbox"
                              aria-label={`Select order ${instance.referenceTitle}${(instance.formData?.aliasName || instance.formData?.alias_name) ? " — " + (instance.formData?.aliasName || instance.formData?.alias_name) : ""}`}
                              checked={selectedInstances.includes(instance.id)}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedInstances(previous => previous.includes(instance.id) ? previous : [...previous, instance.id]);
                                else setSelectedInstances(previous => previous.filter(id => id !== instance.id));
                              }}
                              style={{ cursor: "pointer" }}
                            />
                          </td>
                        )}
                        <td style={getStickyCellStyle(isSystemAdmin ? 1 : 0, { customStyle: { ...cellStyle, minWidth: "140px" } })}>
                          <span style={{ fontWeight: 600, color: "#0f172a", fontSize: "0.8rem" }}>{instance.referenceTitle}</span>
                          {instance.formData && typeof instance.formData === "object" && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 2 }}>
                              {Object.entries(instance.formData)
                                .filter(([, v]: [string, any]) => v && typeof v === "object" && v.fileUrl)
                                .map(([k, v]: [string, any]) => (
                                  <a
                                    key={k}
                                    href={getAssetUrl(v.fileUrl)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ fontSize: "0.7rem", color: "#2563eb", fontWeight: 600, textDecoration: "none" }}
                                  >
                                    📎 {v.fileName || k.replace(/_/g, " ")}
                                  </a>
                                ))}
                            </div>
                          )}
                        </td>
                        <td style={getStickyCellStyle(isSystemAdmin ? 2 : 1, { customStyle: { ...cellStyle, minWidth: "160px" } })}>
                          <span style={{ color: "#334155", fontSize: "0.8rem" }}>{instance.formData?.aliasName || instance.formData?.alias_name || "-"}</span>
                        </td>
                        <td style={getStickyCellStyle(isSystemAdmin ? 3 : 2, { customStyle: { ...cellStyle, minWidth: "140px" } })}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <div style={{
                              width: "24px", height: "24px",
                              borderRadius: "50%", background: "#e2e8f0",
                              display: "flex", alignItems: "center", justifyContent: "center",
                              fontSize: "0.7rem", fontWeight: "bold", color: "#64748b"
                            }}>
                              {(instance.creatorName || "S")[0].toUpperCase()}
                            </div>
                            <span style={{ color: "#334155", fontSize: "0.8rem", fontWeight: 500 }}>{instance.creatorName}</span>
                          </div>
                        </td>
                        <td style={getStickyCellStyle(isSystemAdmin ? 4 : 3, { customStyle: { ...cellStyle, color: "#64748b", fontSize: "0.75rem", minWidth: "120px" } })}>
                          {formatIndianShortDateTime(instance.createdAt)}
                        </td>
                        <td style={getStickyCellStyle(isSystemAdmin ? 5 : 4, { customStyle: { ...cellStyle, textAlign: "center", minWidth: "120px" } })}>
                          <span style={{
                            padding: "4px 10px",
                            borderRadius: "20px",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.025em",
                            backgroundColor: instance.status === 'Completed' ? '#dcfce7' : '#fef9c3',
                            color: instance.status === 'Completed' ? '#166534' : '#854d0e',
                            border: `1px solid ${instance.status === 'Completed' ? '#bbf7d0' : '#fef08a'}`
                          }}>
                            {instance.status}
                          </span>
                        </td>
                        {isSystemAdmin && (
                          <td style={getStickyCellStyle(6, { customStyle: { ...cellStyle, textAlign: "center", minWidth: "90px" } })}>
                            <button
                              onClick={() => handleDelete(instance.id)}
                              style={{
                                background: "#fee2e2",
                                color: "#dc2626",
                                border: "1px solid #fca5a5",
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "0.7rem",
                                fontWeight: 600,
                                cursor: "pointer"
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                        {visibleSteps.map((step) => {
                          const stepData = instance.steps?.find((s: any) =>
                            (s.fmsStepId && s.fmsStepId === step.id) ||
                            (s.stepName && s.stepName.trim().toLowerCase() === step.stepName.trim().toLowerCase()) ||
                            (s.id && s.id === step.id)
                          );
                          const isConfigured = !!stepData;

                          // Check if step was marked Not Applicable (Skipped)
                          const isStepNotApplicable = Boolean(
                            stepData && (
                              stepData.status === 'Skipped' ||
                              stepData.status === 'Not Applicable' ||
                              stepData.status === 'not_applicable' ||
                              stepData.inputData?.status === 'Skipped' ||
                              stepData.inputData?.status === 'Not Applicable'
                            )
                          );

                          const isCompleted = Boolean(
                            stepData && !isStepNotApplicable && (
                              stepData.status === 'Completed' ||
                              stepData.inputData?.status === 'Completed'
                            )
                          );

                          // Resolve Doer Names
                          let doerNames = "Unassigned";
                          const isCreatorStep = !step.doerEmployeeIds || step.doerEmployeeIds.length === 0;

                          if (isCreatorStep) {
                            doerNames = (isCompleted || isStepNotApplicable)
                              ? stepData?.completedByName || instance.creatorName || "Unassigned"
                              : instance.taskOwnerName || instance.creatorName || "Unassigned";
                          } else if (step.doerEmployeeIds && step.doerEmployeeIds.length > 0) {
                            doerNames = step.doerEmployeeIds.map(id => {
                              const emp = employees.find(e => e.id === id);
                              return emp ? emp.fullName : id;
                            }).join(", ");
                          }

                          // Plan Date
                          const planDate = planDates[step.id];
                          const formattedPlanDate = formatIndianShortDateTime(planDate);

                          // Actual Date
                          const formattedActualDate = isStepNotApplicable
                            ? "Not Applicable"
                            : (isCompleted && stepData?.completedAt)
                              ? formatIndianShortDateTime(stepData.completedAt)
                              : "—";

                          // Status styling
                          let bgColor = "transparent";
                          let statusColor = "#64748b";
                          let dotColor = "#94a3b8";
                          const statusText = isStepNotApplicable
                            ? "Not Applicable"
                            : isCompleted
                              ? "Completed"
                              : isConfigured
                                ? stepData.status
                                : "Pending";
                          let delayText = "-";
                          let isDelayed = false;

                          if (isStepNotApplicable) {
                            statusColor = "#475569";
                            dotColor = "#94a3b8";
                            bgColor = "#f8fafc";
                            delayText = "—";
                          } else if (isCompleted) {
                            statusColor = "#166534";
                            dotColor = "#22c55e";
                            bgColor = "#f0fdf4";

                            const compareDate = stepData?.completedAt ? parseUtcDateTime(stepData.completedAt) : new Date();
                            if (!compareDate) {
                              delayText = "-";
                            } else {
                              const diffMs = compareDate.getTime() - planDate.getTime();
                              if (diffMs <= 0) {
                                delayText = "On Time";
                              } else {
                                isDelayed = true;
                                const diffHours = diffMs / (1000 * 60 * 60);
                                if (diffHours < 24) {
                                  delayText = `${Math.round(diffHours)} hrs delay`;
                                } else {
                                  delayText = `${Math.round(diffHours / 24)} days delay`;
                                }
                              }
                            }
                          } else if (isConfigured) {
                            if (stepData.status === 'Pending') {
                              statusColor = "#1e40af";
                              dotColor = "#3b82f6";
                              delayText = "-";
                            } else if (stepData.status === 'In Progress') {
                              statusColor = "#c2410c";
                              dotColor = "#f97316";
                              bgColor = "#fff7ed";

                              const diffMs = Date.now() - planDate.getTime();
                              if (diffMs <= 0) {
                                delayText = "On Time";
                              } else {
                                isDelayed = true;
                                const diffHours = diffMs / (1000 * 60 * 60);
                                if (diffHours < 24) {
                                  delayText = `${Math.round(diffHours)} hrs delay`;
                                } else {
                                  delayText = `${Math.round(diffHours / 24)} days delay`;
                                }
                              }
                            }
                          }

                          const isCreatorStepAgain = !step.doerEmployeeIds || step.doerEmployeeIds.length === 0;
                          let isDoer = step.doerEmployeeIds?.includes(myEmployeeId || "") || (isCreatorStepAgain && ((isCompleted || isStepNotApplicable)
                            ? (stepData?.completedBy || instance.creatorId)
                            : (instance.taskOwnerId || instance.creatorId)) === myEmployeeId);

                          let isBlocked = false;
                          const instSteps = instance.steps || [];
                          let stepExplicitDeps: string[] = [];
                          if (Array.isArray(step.dependsOnStepIds)) {
                            stepExplicitDeps = step.dependsOnStepIds.filter(Boolean);
                          } else if (typeof step.dependsOnStepIds === 'string') {
                            try {
                              stepExplicitDeps = JSON.parse(step.dependsOnStepIds).filter(Boolean);
                            } catch (e) {
                              stepExplicitDeps = [];
                            }
                          }

                          if (stepExplicitDeps.length > 0) {
                            isBlocked = stepExplicitDeps.some(depId => {
                              const depData = instSteps.find((s: any) => (s.fmsStepId && s.fmsStepId === depId) || s.id === depId);
                              return !depData || (depData.status !== 'Completed' && depData.status !== 'Skipped');
                            });
                          } else if (step.isSequential) {
                            const previousSteps = instSteps.filter((s: any) => s.sequenceOrder < step.sequenceOrder);
                            isBlocked = previousSteps.some((s: any) => s.status === 'Pending' || s.status === 'In Progress');
                          }

                          if (isBlocked) {
                            isDoer = false;
                          }

                          const canEdit = (isSystemAdmin || isDoer) && !isBlocked;

                          return (
                            <React.Fragment key={step.id}>
                              <td title={doerNames} style={{ ...cellStyle, background: bgColor, fontSize: "0.75rem", color: isStepNotApplicable ? "#94a3b8" : "#334155", width: "150px", minWidth: "150px", maxWidth: "150px", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {doerNames}
                              </td>
                              <td title={formattedPlanDate} style={{ ...cellStyle, background: bgColor, fontSize: "0.75rem", color: isStepNotApplicable ? "#94a3b8" : "#334155", width: "155px", minWidth: "155px", maxWidth: "155px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {formattedPlanDate}
                              </td>
                              <td title={formattedActualDate} style={{ ...cellStyle, background: bgColor, fontSize: "0.75rem", color: isStepNotApplicable ? "#64748b" : ((isCompleted && stepData?.completedAt) ? "#166534" : "#64748b"), width: "155px", minWidth: "155px", maxWidth: "155px", fontWeight: (isCompleted || isStepNotApplicable) ? 500 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {isStepNotApplicable ? (
                                  <span style={{
                                    color: "#475569",
                                    fontWeight: 600,
                                    fontSize: "0.7rem",
                                    background: "#e2e8f0",
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    display: "inline-block"
                                  }}>
                                    Not Applicable
                                  </span>
                                ) : (
                                  formattedActualDate
                                )}
                              </td>
                              <td title={delayText} style={{ ...cellStyle, background: bgColor, fontSize: "0.75rem", fontWeight: isDelayed ? 600 : 500, color: isStepNotApplicable ? "#94a3b8" : (isDelayed ? "#dc2626" : "#16a34a"), width: "100px", minWidth: "100px", maxWidth: "100px" }}>
                                {delayText}
                              </td>
                              <td style={{ ...cellStyle, background: bgColor, width: "135px", minWidth: "135px", maxWidth: "135px" }}>
                                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                  <div
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "6px",
                                      background: isStepNotApplicable
                                        ? '#f1f5f9'
                                        : isCompleted
                                          ? '#dcfce7'
                                          : statusText === 'In Progress'
                                            ? '#ffedd5'
                                            : statusText === 'Pending'
                                              ? '#dbeafe'
                                              : '#f1f5f9',
                                      padding: "3px 6px",
                                      borderRadius: "4px",
                                      width: "fit-content",
                                      border: canEdit ? "1px solid #cbd5e1" : "none",
                                      boxShadow: canEdit ? "0 1px 2px rgba(0,0,0,0.05)" : "none"
                                    }}
                                  >
                                    <span style={{ width: "5px", height: "5px", borderRadius: "50%", background: dotColor }}></span>
                                    {canEdit ? (
                                      <select
                                        value={isStepNotApplicable ? 'Skipped' : statusText}
                                        onChange={(e) => {
                                          if (stepData?.id) {
                                            handleCompleteTask(stepData.id, step.stepName, e.target.value);
                                          }
                                        }}
                                        style={{
                                          fontWeight: 600,
                                          fontSize: "0.7rem",
                                          color: statusColor,
                                          background: "transparent",
                                          border: "none",
                                          outline: "none",
                                          cursor: "pointer",
                                          padding: 0
                                        }}
                                      >
                                        <option value="Pending" disabled>Pending</option>
                                        <option value="In Progress">In Progress</option>
                                        <option value="Completed">Yes</option>
                                        <option value="Skipped">Not Applicable</option>
                                      </select>
                                    ) : (
                                      <span style={{ fontWeight: 600, fontSize: "0.7rem", color: statusColor, whiteSpace: "nowrap" }}>
                                        {isStepNotApplicable ? 'Not Applicable' : statusText}
                                      </span>
                                    )}
                                  </div>
                                  {isConfigured && stepData.completedByName && (
                                    <div style={{ fontSize: "0.65rem", color: "#64748b", paddingLeft: "4px", fontWeight: 500 }}>
                                      by {stepData.completedByName}
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td style={{ ...cellStyle, background: bgColor, width: "170px", minWidth: "170px", maxWidth: "170px" }}>
                                {(() => {
                                  const stepNotes = extractStepNotes(stepData);
                                  const latest = stepNotes.length > 0 ? stepNotes[stepNotes.length - 1] : null;
                                  const canAddNoteHere = Boolean(stepData?.id) && (isSystemAdmin || isDoer);
                                  if (latest) {
                                    return (
                                      <button
                                        type="button"
                                        title={latest.text}
                                        onClick={() => {
                                          if (!stepData?.id) return;
                                          setNewNoteText("");
                                          setNoteModal({
                                            instanceStepId: stepData.id,
                                            referenceTitle: instance.referenceTitle,
                                            stepName: step.stepName,
                                            notes: stepNotes,
                                            canAdd: canAddNoteHere,
                                          });
                                        }}
                                        style={{
                                          width: "100%",
                                          textAlign: "left",
                                          background: "#fef3c7",
                                          border: "1px solid #fcd34d",
                                          color: "#92400e",
                                          borderRadius: "6px",
                                          padding: "4px 7px",
                                          fontSize: "0.7rem",
                                          fontWeight: 600,
                                          cursor: "pointer",
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                          whiteSpace: "nowrap",
                                        }}
                                      >
                                        📝 {latest.text}
                                        {stepNotes.length > 1 ? ` (+${stepNotes.length - 1})` : ""}
                                      </button>
                                    );
                                  }
                                  if (canAddNoteHere) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNewNoteText("");
                                          setNoteModal({
                                            instanceStepId: stepData.id,
                                            referenceTitle: instance.referenceTitle,
                                            stepName: step.stepName,
                                            notes: [],
                                            canAdd: true,
                                          });
                                        }}
                                        style={{
                                          background: "transparent",
                                          border: "1px dashed #cbd5e1",
                                          color: "#64748b",
                                          borderRadius: "6px",
                                          padding: "3px 8px",
                                          fontSize: "0.68rem",
                                          cursor: "pointer",
                                        }}
                                      >
                                        + Add Note
                                      </button>
                                    );
                                  }
                                  return <span style={{ color: "#cbd5e1", fontSize: "0.75rem" }}>—</span>;
                                })()}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Step Notes Modal (Admin & Doer view/add delay reason notes) */}
      {noteModal && (
        <div
          onClick={() => setNoteModal(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.5)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              background: "#ffffff",
              borderRadius: 14,
              boxShadow: "0 20px 50px rgba(15, 23, 42, 0.25)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 20px",
                background: "#0f172a",
                color: "#ffffff",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 15 }}>📝 Note</div>
              <button
                type="button"
                onClick={() => {
                  setEditingNoteId(null);
                  setNoteModal(null);
                }}
                style={{
                  background: "rgba(255,255,255,0.12)",
                  color: "#ffffff",
                  border: "none",
                  borderRadius: 6,
                  padding: "4px 9px",
                  cursor: "pointer",
                  fontWeight: 700,
                }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: 20 }}>
              {noteModal.notes.length === 0 ? (
                <div
                  style={{
                    padding: "20px 14px",
                    textAlign: "center",
                    color: "#64748b",
                    background: "#f8fafc",
                    borderRadius: 10,
                    border: "1px dashed #cbd5e1",
                    fontSize: 13,
                    marginBottom: 16,
                  }}
                >
                  No notes added yet.
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    maxHeight: 260,
                    overflowY: "auto",
                    marginBottom: 16,
                  }}
                >
                  {noteModal.notes.map((n, idx) => {
                    const nId = n.id || `note-${idx}`;
                    const isEditingThis = editingNoteId === nId;
                    return (
                      <div
                        key={nId}
                        style={{
                          background: "#fffbeb",
                          border: "1px solid #fde68a",
                          borderRadius: 10,
                          padding: "10px 12px",
                        }}
                      >
                        {isEditingThis ? (
                          <div>
                            <textarea
                              rows={2}
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              style={{
                                width: "100%",
                                padding: "8px 10px",
                                borderRadius: 6,
                                border: "1px solid #f59e0b",
                                background: "#ffffff",
                                fontSize: 13,
                                outline: "none",
                                resize: "vertical",
                              }}
                            />
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, marginTop: 8 }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNoteId(null);
                                  setEditingNoteText("");
                                }}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  border: "1px solid #cbd5e1",
                                  background: "#ffffff",
                                  color: "#475569",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={updatingNote || !editingNoteText.trim()}
                                onClick={() => handleUpdateGridNote(nId)}
                                style={{
                                  padding: "4px 12px",
                                  borderRadius: 6,
                                  border: "none",
                                  background: editingNoteText.trim() ? "#d97706" : "#cbd5e1",
                                  color: "#ffffff",
                                  fontSize: 12,
                                  fontWeight: 700,
                                  cursor: editingNoteText.trim() ? "pointer" : "not-allowed",
                                }}
                              >
                                {updatingNote ? "Saving..." : "Save"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                              <div style={{ fontSize: 13.5, color: "#0f172a", whiteSpace: "pre-wrap", lineHeight: 1.5, flex: 1 }}>
                                {n.text}
                              </div>
                              {noteModal.canAdd && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingNoteId(nId);
                                    setEditingNoteText(n.text);
                                  }}
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #fcd34d",
                                    background: "#ffffff",
                                    color: "#92400e",
                                    fontSize: 11.5,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                    flexShrink: 0,
                                  }}
                                >
                                  ✏️ Edit
                                </button>
                              )}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#92400e", marginTop: 6, fontWeight: 600 }}>
                              — {n.authorName || "User"}
                              {n.createdAt ? ` • ${new Date(n.createdAt).toLocaleString()}` : ""}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {noteModal.canAdd && (
                <div>
                  <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                    Add Note
                  </label>
                  <textarea
                    rows={3}
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Write your note here..."
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      fontSize: 13,
                      outline: "none",
                      resize: "vertical",
                    }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingNoteId(null);
                        setNoteModal(null);
                      }}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        border: "1px solid #cbd5e1",
                        background: "#ffffff",
                        color: "#334155",
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      disabled={savingNote || !newNoteText.trim()}
                      onClick={handleSaveGridNote}
                      style={{
                        padding: "8px 16px",
                        borderRadius: 8,
                        border: "none",
                        background: newNoteText.trim() ? "#d97706" : "#cbd5e1",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: 13,
                        cursor: newNoteText.trim() ? "pointer" : "not-allowed",
                      }}
                    >
                      {savingNote ? "Saving..." : "💾 Save Note"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Freeze Panes Modal */}
      {showOwnerDialog && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <form role="dialog" aria-modal="true" aria-labelledby="fms-owner-title" onSubmit={assignOwner}
            style={{ background: "white", borderRadius: 12, padding: 24, width: "min(520px, 100%)", maxHeight: "90dvh", overflowY: "auto", color: "#0f172a" }}>
            <h2 id="fms-owner-title">Assign Task Owner — {selectedInstances.length} order(s)</h2>
            <p>Remaining merchant tasks will go to the new owner. Other users’ assigned steps, Created By and completed history stay unchanged.</p>
            <ul style={{ maxHeight: 150, overflowY: "auto", paddingLeft: 20 }}>
              {instances.filter(instance => selectedInstances.includes(instance.id)).map(instance => (
                <li key={instance.id}>{instance.referenceTitle}{(instance.formData?.aliasName || instance.formData?.alias_name) ? " / " + (instance.formData?.aliasName || instance.formData?.alias_name) : ""} — {instance.taskOwnerName || instance.creatorName || "Unassigned"}</li>
              ))}
            </ul>
            <label style={{ display: "block", marginTop: 12 }}>Search employee
              <input value={ownerSearch} onChange={event => { setOwnerSearch(event.target.value); setOwnerEmployeeId(""); }} placeholder="Name or employee code" disabled={savingOwner}
                style={{ display: "block", width: "100%", padding: 8, boxSizing: "border-box" }} />
            </label>
            <label htmlFor="fms-task-owner" style={{ display: "block", marginTop: 12 }}>New task owner</label>
            <select id="fms-task-owner" data-no-enhance="true" value={ownerEmployeeId}
              onChange={event => setOwnerEmployeeId(event.target.value)} required disabled={savingOwner}
              style={{ display: "block", width: "100%", padding: 8 }}>
              <option value="">Select an active linked merchant</option>
              {ownerCandidates.map(employee => <option key={employee.id} value={employee.id}>{employee.fullName} ({employee.employeeCode})</option>)}
            </select>
            {ownerError && <p role="alert" style={{ color: "#b91c1c" }}>{ownerError}</p>}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 20 }}>
              <button type="button" onClick={() => setShowOwnerDialog(false)} disabled={savingOwner}>Cancel</button>
              <button type="submit" disabled={savingOwner || !ownerEmployeeId}>{savingOwner ? "Assigning..." : "Assign Task Owner"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const metaTopHeaderStyle: React.CSSProperties = {
  padding: "8px 12px",
  textAlign: "left",
  color: "#94a3b8",
  fontSize: "0.65rem",
  fontWeight: 700,
  letterSpacing: "0.06em",
  background: "#f1f5f9",
  borderBottom: "1px solid #e2e8f0",
  borderRight: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
  height: "38px",
  boxSizing: "border-box",
};

const stepGroupHeaderStyle: React.CSSProperties = {
  padding: "8px 14px",
  textAlign: "center",
  background: "#f8fafc",
  borderBottom: "1px solid #cbd5e1",
  borderRight: "1px solid #cbd5e1",
  whiteSpace: "nowrap",
  height: "38px",
  boxSizing: "border-box",
};

const headerStyle: React.CSSProperties = {
  padding: "9px 12px",
  textAlign: "left",
  color: "#334155",
  fontSize: "0.75rem",
  fontWeight: 600,
  background: "#f8fafc",
  borderBottom: "2px solid #cbd5e1",
  borderRight: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
  height: "38px",
  boxSizing: "border-box",
};

const subHeaderStyle: React.CSSProperties = {
  padding: "9px 10px",
  textAlign: "left",
  color: "#475569",
  fontSize: "0.72rem",
  fontWeight: 600,
  background: "#f8fafc",
  borderBottom: "2px solid #cbd5e1",
  borderRight: "1px solid #e2e8f0",
  whiteSpace: "nowrap",
  height: "38px",
  boxSizing: "border-box",
};

const cellStyle: React.CSSProperties = {
  padding: "10px 12px",
  borderBottom: "1px solid #f1f5f9",
  borderRight: "1px solid #f1f5f9",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  boxSizing: "border-box",
};
