import React, { useEffect, useState, useMemo } from "react";
import { fmsApi } from "../api/fmsApi";
import "./MyFmsPage.css";

export function MyFmsPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"under_process" | "pending" | "completed" | "all">("under_process");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProcess, setSelectedProcess] = useState("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [inputData, setInputData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [standaloneNote, setStandaloneNote] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [updatingNote, setUpdatingNote] = useState(false);

  const getStepNotes = (task: any): Array<{ id?: string; text: string; authorName?: string; createdAt?: string }> => {
    const notes = Array.isArray(task?.inputData?.notes) ? task.inputData.notes : [];
    if (notes.length > 0) return notes;
    if (task?.inputData?.comments && String(task.inputData.comments).trim()) {
      return [{ id: "legacy-comment", text: String(task.inputData.comments).trim(), authorName: task.completedByName || "User", createdAt: task.completedAt }];
    }
    return [];
  };

  const fetchTasks = async (status: string) => {
    try {
      setLoading(true);
      const data = await fmsApi.getMyTasks(status);
      setTasks(data || []);
    } catch (err) {
      console.error("Failed to load FMS tasks:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks(activeTab);
  }, [activeTab]);

  // Extract list of process names for filter dropdown
  const processNames = useMemo(() => {
    const names = new Set<string>();
    tasks.forEach(t => {
      if (t.managerName) names.add(t.managerName);
    });
    return Array.from(names);
  }, [tasks]);

  // Filter tasks locally by search & process selection
  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      const matchesSearch = 
        (t.referenceTitle && t.referenceTitle.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (t.stepName && t.stepName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (t.managerName && t.managerName.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const matchesProcess = selectedProcess === "all" || t.managerName === selectedProcess;

      return matchesSearch && matchesProcess;
    });
  }, [tasks, searchTerm, selectedProcess]);

  // Compute summary stats
  const stats = useMemo(() => {
    let actionNeeded = 0;
    let pending = 0;
    let completed = 0;

    tasks.forEach(t => {
      if (t.status === "Under Process") actionNeeded++;
      else if (t.status === "Pending") pending++;
      else if (t.status === "Completed") completed++;
    });

    return { actionNeeded, pending, completed, total: tasks.length };
  }, [tasks]);

  const handleExecuteClick = (task: any) => {
    setSelectedTask(task);
    const existingOrderType = task.formData?.orderType || task.inputData?.orderType || "";
    setInputData({ status: "Completed", orderType: existingOrderType, comments: "" });
    setStandaloneNote("");
    setIsModalOpen(true);
  };

  const handleSaveNoteOnly = async () => {
    if (!selectedTask || !standaloneNote.trim()) return;
    try {
      setSavingNote(true);
      const res = await fmsApi.addStepNote(selectedTask.instanceStepId, standaloneNote.trim());
      setStandaloneNote("");
      // Update selectedTask live so user sees their saved note immediately
      setSelectedTask((prev: any) => (prev ? { ...prev, inputData: res.inputData } : prev));
      fetchTasks(activeTab);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleUpdateNote = async (noteId: string) => {
    if (!selectedTask || !editingNoteText.trim()) return;
    try {
      setUpdatingNote(true);
      const res = await fmsApi.updateStepNote(selectedTask.instanceStepId, noteId, editingNoteText.trim());
      setEditingNoteId(null);
      setEditingNoteText("");
      setSelectedTask((prev: any) => (prev ? { ...prev, inputData: res.inputData } : prev));
      fetchTasks(activeTab);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to update note.");
    } finally {
      setUpdatingNote(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;

    try {
      setSubmitting(true);
      await fmsApi.completeTask(selectedTask.instanceStepId, inputData);
      setIsModalOpen(false);
      setSelectedTask(null);
      fetchTasks(activeTab);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to execute task step.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusPill = (status: string) => {
    switch (status) {
      case "Under Process":
        return <span className="status-pill under-process">⚡ Action Needed</span>;
      case "Pending":
        return <span className="status-pill pending">⏳ Pending</span>;
      case "Completed":
        return <span className="status-pill completed">✅ Completed</span>;
      case "Skipped":
        return <span className="status-pill skipped">⏭️ Not Applicable</span>;
      default:
        return <span className="status-pill">{status}</span>;
    }
  };

  return (
    <div className="my-fms-container">
      {/* Header */}
      <div className="my-fms-header">
        <div>
          <h1 className="my-fms-title">
            <span>My FMS Tasks</span>
            <span className="my-fms-badge-tag">Sub Module</span>
          </h1>
          <p className="my-fms-subtitle">
            View, track, and execute all FMS workflow tasks assigned to you across processes.
          </p>
        </div>
        <button 
          className="my-fms-btn-secondary"
          onClick={() => fetchTasks(activeTab)}
        >
          🔄 Refresh List
        </button>
      </div>

      {/* Quick Summary Cards */}
      <div className="my-fms-stats-grid">
        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #f59e0b" }}>
          <div>
            <div className="my-fms-stat-title">Action Needed</div>
            <div className="my-fms-stat-value" style={{ color: "#d97706" }}>{stats.actionNeeded}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#fef3c7", color: "#d97706" }}>⚡</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #3b82f6" }}>
          <div>
            <div className="my-fms-stat-title">Pending / Waiting</div>
            <div className="my-fms-stat-value" style={{ color: "#2563eb" }}>{stats.pending}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#e0f2fe", color: "#2563eb" }}>⏳</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #10b981" }}>
          <div>
            <div className="my-fms-stat-title">Completed</div>
            <div className="my-fms-stat-value" style={{ color: "#059669" }}>{stats.completed}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#dcfce7", color: "#059669" }}>✅</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #6366f1" }}>
          <div>
            <div className="my-fms-stat-title">Total Filtered</div>
            <div className="my-fms-stat-value" style={{ color: "#4f46e5" }}>{filteredTasks.length}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#e0e7ff", color: "#4f46e5" }}>📊</div>
        </div>
      </div>

      {/* Control Bar: Tabs, Search, Process Filter */}
      <div className="my-fms-controls">
        <div className="my-fms-tabs">
          <button
            className={`my-fms-tab-btn ${activeTab === "under_process" ? "active" : ""}`}
            onClick={() => setActiveTab("under_process")}
          >
            ⚡ Action Needed
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "pending" ? "active" : ""}`}
            onClick={() => setActiveTab("pending")}
          >
            ⏳ Upcoming
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "completed" ? "active" : ""}`}
            onClick={() => setActiveTab("completed")}
          >
            ✅ Completed
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "all" ? "active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            📁 All Tasks
          </button>
        </div>

        <div className="my-fms-search-box">
          <input
            type="text"
            className="my-fms-input"
            placeholder="Search by reference title, step name, process..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          {processNames.length > 0 && (
            <select
              className="my-fms-select"
              value={selectedProcess}
              onChange={(e) => setSelectedProcess(e.target.value)}
            >
              <option value="all">All FMS Processes</option>
              {processNames.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content Table */}
      <div className="my-fms-table-container">
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Loading your FMS tasks...
          </div>
        ) : filteredTasks.length === 0 ? (
          <div style={{ padding: "48px 20px", textAlign: "center" }}>
            <div style={{ fontSize: "40px", marginBottom: "12px" }}>📋</div>
            <h3 style={{ margin: "0 0 6px 0", color: "#1e293b" }}>No tasks found</h3>
            <p style={{ color: "#64748b", margin: 0, fontSize: "14px" }}>
              {activeTab === "under_process" 
                ? "You have no active FMS tasks requiring immediate action right now." 
                : "No tasks match your selected filter criteria."}
            </p>
          </div>
        ) : (
          <table className="my-fms-table">
            <thead>
              <tr>
                <th>Process / FMS Name</th>
                <th>Reference / Order Title</th>
                <th>Step Name</th>
                <th>Timeline / Due</th>
                <th>Assigned Date</th>
                <th>Status</th>
                <th>Note</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map((t) => {
                const stepNotes = getStepNotes(t);
                const latestNote = stepNotes.length > 0 ? stepNotes[stepNotes.length - 1] : null;
                return (
                <tr key={t.instanceStepId}>
                  <td>
                    <div style={{ fontWeight: 700, color: "#0f172a" }}>{t.managerName}</div>
                    {t.formData?.aliasName && (
                      <div style={{ fontSize: "12px", color: "#64748b" }}>Alias: {t.formData.aliasName}</div>
                    )}
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: "#2563eb", background: "#eff6ff", padding: "4px 8px", borderRadius: "6px" }}>
                      {t.referenceTitle}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{t.stepName}</div>
                    {t.sequenceOrder !== undefined && (
                      <div style={{ fontSize: "11px", color: "#94a3b8" }}>Step #{t.sequenceOrder + 1}</div>
                    )}
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, color: "#475569" }}>
                      {t.timelineHours} {t.timelineUnit}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontSize: "13px", color: "#64748b" }}>
                      {new Date(t.assignedAt).toLocaleDateString()}
                    </div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                      {new Date(t.assignedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </td>
                  <td>{renderStatusPill(t.status)}</td>
                  <td style={{ maxWidth: 220 }}>
                    {latestNote ? (
                      <div
                        onClick={() => handleExecuteClick(t)}
                        title={latestNote.text}
                        style={{
                          cursor: "pointer",
                          background: "#fef3c7",
                          border: "1px solid #fcd34d",
                          color: "#92400e",
                          padding: "4px 8px",
                          borderRadius: 6,
                          fontSize: 12,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        📝 {latestNote.text}
                        {stepNotes.length > 1 ? ` (+${stepNotes.length - 1})` : ""}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleExecuteClick(t)}
                        style={{
                          background: "transparent",
                          border: "1px dashed #cbd5e1",
                          color: "#64748b",
                          padding: "3px 8px",
                          borderRadius: 6,
                          fontSize: 11.5,
                          cursor: "pointer",
                        }}
                      >
                        + Add Note
                      </button>
                    )}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {t.status === "Under Process" ? (
                      <button
                        className="my-fms-btn-action"
                        onClick={() => handleExecuteClick(t)}
                      >
                        ⚡ Execute / Note
                      </button>
                    ) : (
                      <button
                        className="my-fms-btn-secondary"
                        onClick={() => handleExecuteClick(t)}
                      >
                        👁️ View / Note
                      </button>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Task Action Modal */}
      {isModalOpen && selectedTask && (
        <div className="my-fms-modal-overlay">
          <div className="my-fms-modal">
            <div className="my-fms-modal-header">
              <h3 className="my-fms-modal-title">
                {selectedTask.status === "Under Process" ? "Execute Task Step" : "Task Step Details"}
              </h3>
              <button 
                className="my-fms-modal-close" 
                onClick={() => setIsModalOpen(false)}
              >
                ✖
              </button>
            </div>

            <form onSubmit={handleFormSubmit}>
              <div className="my-fms-modal-body">
                {/* Details Summary */}
                <div className="my-fms-detail-box">
                  <div className="my-fms-detail-item">
                    <span className="my-fms-detail-label">FMS Process</span>
                    <span className="my-fms-detail-val">{selectedTask.managerName}</span>
                  </div>
                  <div className="my-fms-detail-item">
                    <span className="my-fms-detail-label">Reference Title / Order</span>
                    <span className="my-fms-detail-val">{selectedTask.referenceTitle}</span>
                  </div>
                  {selectedTask.formData?.orderType && (
                    <div className="my-fms-detail-item">
                      <span className="my-fms-detail-label">Order Type</span>
                      <span className="my-fms-detail-val" style={{ color: "#059669", fontWeight: 600 }}>
                        {selectedTask.formData.orderType}
                      </span>
                    </div>
                  )}
                  <div className="my-fms-detail-item" style={{ gridColumn: "span 2" }}>
                    <span className="my-fms-detail-label">Current Step</span>
                    <span className="my-fms-detail-val" style={{ color: "#2563eb" }}>
                      {selectedTask.stepName}
                    </span>
                  </div>
                </div>

                {/* Form fields if actionable */}
                {selectedTask.status === "Under Process" ? (
                  <>
                    <div className="my-fms-form-group">
                      <label className="my-fms-label">Was this step completed or is it Not Applicable? *</label>
                      <select 
                        required 
                        className="my-fms-select"
                        style={{ width: "100%" }}
                        value={inputData.status || ""}
                        onChange={(e) => setInputData({ ...inputData, status: e.target.value })}
                      >
                        <option value="" disabled>Select option</option>
                        <option value="Completed">Yes</option>
                        <option value="Skipped">Not Applicable</option>
                      </select>
                    </div>

                    {(inputData.status === "Completed" || inputData.status === "Yes") && 
                     !selectedTask.formData?.orderType && 
                     (selectedTask.stepName?.toLowerCase().includes("identify") || 
                      selectedTask.stepName?.toLowerCase().includes("repeat order") || 
                      selectedTask.stepName?.toLowerCase().includes("order type")) && (
                      <div className="my-fms-form-group" style={{ marginTop: "16px" }}>
                        <label className="my-fms-label">Specify Order Type *</label>
                        <select
                          required
                          className="my-fms-select"
                          style={{ width: "100%" }}
                          value={inputData.orderType || ""}
                          onChange={(e) => setInputData({ ...inputData, orderType: e.target.value })}
                        >
                          <option value="" disabled>-- Select Order Type --</option>
                          <option value="New Order">New Order</option>
                          <option value="Repeat Order">Repeat Order</option>
                        </select>
                      </div>
                    )}

                    <div className="my-fms-form-group" style={{ marginTop: "16px" }}>
                      <label className="my-fms-label">Execution Remarks / Comments</label>
                      <textarea 
                        className="my-fms-input"
                        rows={3}
                        placeholder="Enter step completion notes or updates..."
                        value={inputData.comments || ""}
                        onChange={(e) => setInputData({ ...inputData, comments: e.target.value })}
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    {selectedTask.completedAt && (
                      <div className="my-fms-form-group">
                        <label className="my-fms-label">Completion Date</label>
                        <div style={{ fontSize: "14px", color: "#334155" }}>
                          {new Date(selectedTask.completedAt).toLocaleString()}
                        </div>
                      </div>
                    )}
                    {selectedTask.completedByName && (
                      <div className="my-fms-form-group">
                        <label className="my-fms-label">Completed By</label>
                        <div style={{ fontSize: "14px", color: "#334155" }}>
                          {selectedTask.completedByName}
                        </div>
                      </div>
                    )}
                    {selectedTask.inputData && Object.keys(selectedTask.inputData).length > 0 && (
                      <div className="my-fms-form-group">
                        <label className="my-fms-label">Submitted Form Data</label>
                        <pre style={{ background: "#f1f5f9", padding: "12px", borderRadius: "8px", fontSize: "12px", overflowX: "auto" }}>
                          {JSON.stringify(selectedTask.inputData, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
                {/* Step Notes / Delay Reasons (visible to Admin in FMS Grid View) */}
                <div
                  style={{
                    marginTop: "16px",
                    padding: "14px",
                    borderRadius: "10px",
                    background: "#fffbeb",
                    border: "1px solid #fde68a",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: "13px", color: "#92400e", marginBottom: "8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span>📝 Note</span>
                    <span style={{ fontSize: "11px", fontWeight: 600, color: "#b45309" }}>
                      {getStepNotes(selectedTask).length} note(s)
                    </span>
                  </div>

                  {getStepNotes(selectedTask).length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "10px", maxHeight: "150px", overflowY: "auto" }}>
                      {getStepNotes(selectedTask).map((n, idx) => {
                        const nId = n.id || `note-${idx}`;
                        const isEditingThis = editingNoteId === nId;
                        return (
                          <div
                            key={nId}
                            style={{
                              background: "#ffffff",
                              border: "1px solid #fef3c7",
                              borderRadius: "8px",
                              padding: "8px 10px",
                              fontSize: "12.5px",
                              color: "#1e293b",
                            }}
                          >
                            {isEditingThis ? (
                              <div>
                                <textarea
                                  className="my-fms-input"
                                  rows={2}
                                  style={{ width: "100%", fontSize: "12.5px", background: "#ffffff" }}
                                  value={editingNoteText}
                                  onChange={(e) => setEditingNoteText(e.target.value)}
                                />
                                <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", marginTop: "6px" }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(null);
                                      setEditingNoteText("");
                                    }}
                                    style={{ padding: "4px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", color: "#475569", fontSize: "11.5px", fontWeight: 600, cursor: "pointer" }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={updatingNote || !editingNoteText.trim()}
                                    onClick={() => handleUpdateNote(nId)}
                                    style={{ padding: "4px 10px", borderRadius: "6px", border: "none", background: editingNoteText.trim() ? "#d97706" : "#cbd5e1", color: "#ffffff", fontSize: "11.5px", fontWeight: 700, cursor: editingNoteText.trim() ? "pointer" : "not-allowed" }}
                                  >
                                    {updatingNote ? "Saving..." : "Save"}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                                  <div style={{ whiteSpace: "pre-wrap", flex: 1 }}>{n.text}</div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(nId);
                                      setEditingNoteText(n.text);
                                    }}
                                    style={{ padding: "2px 7px", borderRadius: "6px", border: "1px solid #fcd34d", background: "#fffbeb", color: "#92400e", fontSize: "11px", fontWeight: 600, cursor: "pointer", flexShrink: 0 }}
                                  >
                                    ✏️ Edit
                                  </button>
                                </div>
                                <div style={{ fontSize: "11px", color: "#64748b", marginTop: "4px" }}>
                                  {n.authorName || "User"}
                                  {n.createdAt ? ` • ${new Date(n.createdAt).toLocaleString()}` : ""}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "8px", alignItems: "flex-start" }}>
                    <textarea
                      className="my-fms-input"
                      rows={2}
                      style={{ flex: 1, background: "#ffffff", fontSize: "12.5px" }}
                      placeholder="Write your note here..."
                      value={standaloneNote}
                      onChange={(e) => setStandaloneNote(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={handleSaveNoteOnly}
                      disabled={savingNote || !standaloneNote.trim()}
                      style={{
                        padding: "8px 14px",
                        borderRadius: "8px",
                        border: "none",
                        background: standaloneNote.trim() ? "#d97706" : "#cbd5e1",
                        color: "#ffffff",
                        fontWeight: 700,
                        fontSize: "12.5px",
                        cursor: standaloneNote.trim() ? "pointer" : "not-allowed",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {savingNote ? "Saving..." : "💾 Save Note"}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ padding: "16px 24px", background: "#f8fafc", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button 
                  type="button" 
                  className="my-fms-btn-secondary"
                  onClick={() => setIsModalOpen(false)}
                >
                  Close
                </button>
                {selectedTask.status === "Under Process" && (
                  <button 
                    type="submit" 
                    className="my-fms-btn-action"
                    disabled={submitting}
                  >
                    {submitting ? "Submitting..." : "Submit & Complete Step"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default MyFmsPage;
