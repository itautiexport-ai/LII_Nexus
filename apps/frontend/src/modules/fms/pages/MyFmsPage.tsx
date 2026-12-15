import React, { useEffect, useState, useCallback, useRef } from "react";
import { fmsApi } from "../api/fmsApi";
import { formatIndianDate, formatIndianDateTime, formatIndianShortTime } from "../../../shared/utils/dateUtils";
import { getAssetUrl } from "../../../shared/utils/urlHelper";
import "./MyFmsPage.css";

export function MyFmsPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"under_process" | "pending" | "completed" | "all">("under_process");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProcess, setSelectedProcess] = useState("all");
  const [processNames, setProcessNames] = useState<string[]>([]);

  // Server-side Pagination & Summary Stats
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({
    actionNeeded: 0,
    pending: 0,
    completed: 0,
    total: 0,
  });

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

  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  const [viewMode, setViewMode] = useState<"card" | "table">(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "card" : "table"
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fetchTasks = useCallback(
    async (
      targetTab = activeTab,
      targetPage = page,
      targetPageSize = pageSize,
      targetSearch = searchTerm,
      targetProcess = selectedProcess
    ) => {
      try {
        setLoading(true);
        const result = await fmsApi.getMyTasks({
          status: targetTab,
          page: targetPage,
          pageSize: targetPageSize,
          search: targetSearch || undefined,
          process: targetProcess !== "all" ? targetProcess : undefined,
        });

        setTasks(result.items);
        setTotalItems(result.totalItems);
        setPage(result.page);
        setPageSize(result.pageSize);
        setTotalPages(result.totalPages);
        setCounts(result.counts);
        if (result.processNames && result.processNames.length > 0) {
          setProcessNames(result.processNames);
        }
      } catch (err) {
        console.error("Failed to load FMS tasks:", err);
      } finally {
        setLoading(false);
      }
    },
    [activeTab, page, pageSize, searchTerm, selectedProcess]
  );

  useEffect(() => {
    fetchTasks(activeTab, page, pageSize, searchTerm, selectedProcess);
  }, [activeTab, page, pageSize, selectedProcess]);

  // Debounced search
  const searchTimeoutRef = useRef<any>(null);
  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      setPage(1);
      fetchTasks(activeTab, 1, pageSize, value, selectedProcess);
    }, 300);
  };

  const handleTabChange = (newTab: "under_process" | "pending" | "completed" | "all") => {
    setActiveTab(newTab);
    setPage(1);
  };

  const handleProcessChange = (newProcess: string) => {
    setSelectedProcess(newProcess);
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    const validPage = Math.max(1, Math.min(newPage, totalPages));
    setPage(validPage);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    setPage(1);
  };

  const handleExecuteClick = (task: any) => {
    setSelectedTask(task);
    const existingOrderType = task.formData?.orderType || task.inputData?.orderType || "";
    setInputData({ status: "Completed", orderType: existingOrderType });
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
      fetchTasks(activeTab, page, pageSize, searchTerm, selectedProcess);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.message || "Failed to execute task step.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusPill = (status: string) => {
    switch (status) {
      case "In Progress":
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
        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
            <button
              onClick={() => setViewMode("card")}
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                fontWeight: viewMode === "card" ? 600 : 500,
                background: viewMode === "card" ? "#ffffff" : "transparent",
                color: viewMode === "card" ? "#0f172a" : "#64748b",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                boxShadow: viewMode === "card" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              📱 Cards
            </button>
            <button
              onClick={() => setViewMode("table")}
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                fontWeight: viewMode === "table" ? 600 : 500,
                background: viewMode === "table" ? "#ffffff" : "transparent",
                color: viewMode === "table" ? "#0f172a" : "#64748b",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                boxShadow: viewMode === "table" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              📊 Table
            </button>
          </div>

          <button
            className="my-fms-btn-secondary"
            onClick={() => fetchTasks(activeTab, page, pageSize, searchTerm, selectedProcess)}
          >
            🔄 Refresh
          </button>
        </div>
      </div>

      {/* Quick Summary Cards */}
      <div className="my-fms-stats-grid">
        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #f59e0b" }}>
          <div>
            <div className="my-fms-stat-title">Action Needed</div>
            <div className="my-fms-stat-value" style={{ color: "#d97706" }}>{counts.actionNeeded}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#fef3c7", color: "#d97706" }}>⚡</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #3b82f6" }}>
          <div>
            <div className="my-fms-stat-title">Pending / Waiting</div>
            <div className="my-fms-stat-value" style={{ color: "#2563eb" }}>{counts.pending}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#e0f2fe", color: "#2563eb" }}>⏳</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #10b981" }}>
          <div>
            <div className="my-fms-stat-title">Completed</div>
            <div className="my-fms-stat-value" style={{ color: "#059669" }}>{counts.completed}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#dcfce7", color: "#059669" }}>✅</div>
        </div>

        <div className="my-fms-stat-card" style={{ borderLeft: "4px solid #6366f1" }}>
          <div>
            <div className="my-fms-stat-title">Total Filtered</div>
            <div className="my-fms-stat-value" style={{ color: "#4f46e5" }}>{totalItems}</div>
          </div>
          <div className="my-fms-stat-icon" style={{ background: "#e0e7ff", color: "#4f46e5" }}>📊</div>
        </div>
      </div>

      {/* Control Bar: Tabs, Search, Process Filter */}
      <div className="my-fms-controls">
        <div className="my-fms-tabs">
          <button
            className={`my-fms-tab-btn ${activeTab === "under_process" ? "active" : ""}`}
            onClick={() => handleTabChange("under_process")}
          >
            ⚡ Action Needed
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "pending" ? "active" : ""}`}
            onClick={() => handleTabChange("pending")}
          >
            ⏳ Upcoming
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "completed" ? "active" : ""}`}
            onClick={() => handleTabChange("completed")}
          >
            ✅ Completed
          </button>
          <button
            className={`my-fms-tab-btn ${activeTab === "all" ? "active" : ""}`}
            onClick={() => handleTabChange("all")}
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
            onChange={(e) => handleSearchChange(e.target.value)}
          />

          {processNames.length > 0 && (
            <select
              className="my-fms-select"
              value={selectedProcess}
              onChange={(e) => handleProcessChange(e.target.value)}
            >
              <option value="all">All FMS Processes ({processNames.length})</option>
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
        ) : tasks.length === 0 ? (
          <div style={{ padding: "48px 20px", textAlign: "center" }}>
            <div style={{ fontSize: "40px", marginBottom: "12px" }}>📋</div>
            <h3 style={{ margin: "0 0 6px 0", color: "#1e293b" }}>No tasks found</h3>
            <p style={{ color: "#64748b", margin: 0, fontSize: "14px" }}>
              {activeTab === "under_process"
                ? "You have no active FMS tasks requiring immediate action right now."
                : "No tasks match your selected filter criteria."}
            </p>
          </div>
        ) : isMobile && viewMode === "card" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "12px" }}>
            {tasks.map((t) => (
              <div
                key={t.instanceStepId}
                style={{
                  background: "#ffffff",
                  border: t.status === "In Progress" ? "1px solid #f59e0b" : "1px solid #cbd5e1",
                  borderRadius: "10px",
                  padding: "16px",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: "15px", fontWeight: "700", color: "#0f172a", lineHeight: "1.3" }}>
                      {t.managerName}
                    </h4>
                    {(t.formData?.aliasName || t.formData?.alias_name) && (
                      <div style={{ fontSize: "12px", color: "#64748b", marginTop: "2px" }}>Alias: {t.formData.aliasName || t.formData.alias_name}</div>
                    )}
                  </div>
                  <div>{renderStatusPill(t.status)}</div>
                </div>

                <div style={{ background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>Reference / Order</div>
                  <div style={{ fontSize: "14px", fontWeight: 700, color: "#2563eb", marginTop: "2px" }}>{t.referenceTitle}</div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "12px", color: "#64748b" }}>
                  <div>
                    <span style={{ color: "#94a3b8" }}>Current Step: </span>
                    <strong style={{ color: "#334155", display: "block" }}>{t.stepName}</strong>
                    {t.sequenceOrder !== undefined && (
                      <span style={{ fontSize: "11px", color: "#94a3b8" }}>Step #{t.sequenceOrder + 1}</span>
                    )}
                  </div>
                  <div>
                    <span style={{ color: "#94a3b8" }}>Timeline / Due: </span>
                    <strong style={{ color: "#334155", display: "block" }}>{t.timelineHours} {t.timelineUnit}</strong>
                  </div>
                  <div style={{ gridColumn: "span 2" }}>
                    <span style={{ color: "#94a3b8" }}>Assigned At: </span>
                    <strong style={{ color: "#334155" }}>
                      {formatIndianDate(t.assignedAt)} {formatIndianShortTime(t.assignedAt)}
                    </strong>
                  </div>
                </div>

                <div style={{ marginTop: "4px" }}>
                  {t.status === "In Progress" ? (
                    <button
                      className="my-fms-btn-action"
                      style={{ width: "100%", justifyContent: "center", padding: "10px", fontSize: "14px" }}
                      onClick={() => handleExecuteClick(t)}
                    >
                      ⚡ Execute Step
                    </button>
                  ) : (
                    <button
                      className="my-fms-btn-secondary"
                      style={{ width: "100%", justifyContent: "center", padding: "8px", fontSize: "13px" }}
                      onClick={() => handleExecuteClick(t)}
                    >
                      👁️ View Details
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table className="my-fms-table" data-no-enhance="true" style={{ minWidth: "850px" }}>
              <thead>
                <tr>
                  <th data-no-filter="true">Process / FMS Name</th>
                  <th data-no-filter="true">Reference / Order Title</th>
                  <th data-no-filter="true">Step Name</th>
                  <th data-no-filter="true">Timeline / Due</th>
                  <th data-no-filter="true">Assigned Date</th>
                  <th data-no-filter="true">Status</th>
                  <th data-no-filter="true">Notes</th>
                  <th data-no-filter="true" style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.instanceStepId}>
                    <td>
                      <div style={{ fontWeight: 700, color: "#0f172a" }}>{t.managerName}</div>
                      {(t.formData?.aliasName || t.formData?.alias_name) && (
                        <div style={{ fontSize: "12px", color: "#64748b" }}>Alias: {t.formData.aliasName || t.formData.alias_name}</div>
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
                        {formatIndianDate(t.assignedAt)}
                      </div>
                      <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                        {formatIndianShortTime(t.assignedAt)}
                      </div>
                    </td>
                    <td>{renderStatusPill(t.status)}</td>
                    <td style={{ maxWidth: 220 }}>
                      <button type="button" className="my-fms-btn-secondary" onClick={() => handleExecuteClick(t)}
                        title={getStepNotes(t).map(note => note.text).join('\n')}>
                        {getStepNotes(t).length ? `📝 Notes (${getStepNotes(t).length})` : '+ Add Note'}
                      </button>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {t.status === "In Progress" ? (
                        <button
                          className="my-fms-btn-action"
                          onClick={() => handleExecuteClick(t)}
                        >
                          ⚡ Execute Step
                        </button>
                      ) : (
                        <button
                          className="my-fms-btn-secondary"
                          onClick={() => handleExecuteClick(t)}
                        >
                          👁️ View Details
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination Controls */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, padding: "12px 16px", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 12, flexWrap: "wrap", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: "#64748b", fontSize: 13 }}>
          <span>
            Showing {totalItems > 0 ? (page - 1) * pageSize + 1 : 0} to {Math.min(page * pageSize, totalItems)} of {totalItems} tasks
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>Per page:</span>
            <select
              value={pageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 13, background: "#fff", color: "#334155" }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            onClick={() => handlePageChange(1)}
            disabled={page <= 1}
            style={{
              padding: "6px 12px",
              border: "1px solid #cbd5e1",
              borderRadius: 6,
              background: page <= 1 ? "#f1f5f9" : "#fff",
              color: page <= 1 ? "#94a3b8" : "#1e293b",
              cursor: page <= 1 ? "not-allowed" : "pointer",
              fontSize: 13,
              fontWeight: 500
            }}
          >
            « First
          </button>
          <button
            onClick={() => handlePageChange(page - 1)}
            disabled={page <= 1}
            style={{
              padding: "6px 12px",
              border: "1px solid #cbd5e1",
              borderRadius: 6,
              background: page <= 1 ? "#f1f5f9" : "#fff",
              color: page <= 1 ? "#94a3b8" : "#1e293b",
              cursor: page <= 1 ? "not-allowed" : "pointer",
              fontSize: 13,
              fontWeight: 500
            }}
          >
            ‹ Prev
          </button>
          <span style={{ fontSize: 13, color: "#334155", padding: "0 8px" }}>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            onClick={() => handlePageChange(page + 1)}
            disabled={page >= totalPages}
            style={{
              padding: "6px 12px",
              border: "1px solid #cbd5e1",
              borderRadius: 6,
              background: page >= totalPages ? "#f1f5f9" : "#fff",
              color: page >= totalPages ? "#94a3b8" : "#1e293b",
              cursor: page >= totalPages ? "not-allowed" : "pointer",
              fontSize: 13,
              fontWeight: 500
            }}
          >
            Next ›
          </button>
          <button
            onClick={() => handlePageChange(totalPages)}
            disabled={page >= totalPages}
            style={{
              padding: "6px 12px",
              border: "1px solid #cbd5e1",
              borderRadius: 6,
              background: page >= totalPages ? "#f1f5f9" : "#fff",
              color: page >= totalPages ? "#94a3b8" : "#1e293b",
              cursor: page >= totalPages ? "not-allowed" : "pointer",
              fontSize: 13,
              fontWeight: 500
            }}
          >
            Last »
          </button>
        </div>
      </div>

      {/* Task Action Modal */}
      {isModalOpen && selectedTask && (
        <div className="my-fms-modal-overlay">
          <div className="my-fms-modal">
            <div className="my-fms-modal-header">
              <h3 className="my-fms-modal-title">
                {selectedTask.status === "In Progress" ? "Execute Task Step" : "Task Step Details"}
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
                  {selectedTask.formData && typeof selectedTask.formData === "object" &&
                    Object.entries(selectedTask.formData)
                      .filter(([k, v]) => k !== "orderType" && k !== "erpOrderNumber" && v !== "" && v !== null && v !== undefined)
                      .map(([k, v]: [string, any]) => {
                        const label = k
                          .replace(/([A-Z])/g, " $1")
                          .replace(/_/g, " ")
                          .replace(/\b\w/g, (c) => c.toUpperCase())
                          .trim();
                        if (typeof v === "object" && v.fileUrl) {
                          return (
                            <div key={k} className="my-fms-detail-item">
                              <span className="my-fms-detail-label">{label}</span>
                              <a
                                href={getAssetUrl(v.fileUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: "13px", color: "#2563eb", fontWeight: 600 }}
                              >
                                📎 {v.fileName || "View Attachment"}
                              </a>
                            </div>
                          );
                        }
                        if (typeof v === "object") return null;
                        return (
                          <div key={k} className="my-fms-detail-item">
                            <span className="my-fms-detail-label">{label}</span>
                            <span className="my-fms-detail-val">{typeof v === "boolean" ? (v ? "Yes" : "No") : String(v)}</span>
                          </div>
                        );
                      })}
                  <div className="my-fms-detail-item" style={{ gridColumn: "span 2" }}>
                    <span className="my-fms-detail-label">Current Step</span>
                    <span className="my-fms-detail-val" style={{ color: "#2563eb" }}>
                      {selectedTask.stepName}
                    </span>
                  </div>
                </div>

                {/* Form fields if actionable */}
                {selectedTask.status === "In Progress" ? (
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

                  </>
                ) : (
                  <div>
                    {selectedTask.completedAt && (
                      <div className="my-fms-form-group">
                        <label className="my-fms-label">Completion Date</label>
                        <div style={{ fontSize: "14px", color: "#334155" }}>
                          {formatIndianDateTime(selectedTask.completedAt)}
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
                {selectedTask.status === "In Progress" && (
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
