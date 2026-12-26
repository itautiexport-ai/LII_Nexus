import { parseUtcDateTime } from "../../../shared/utils/dateUtils";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { standaloneChecklistApi } from "../../checklist/api/checklistApi";
import {
  delegationApi,
  DelegatedTaskRecord,
  DelegationDisplayStatus,
} from "../../officeperf/delegation/api/delegationApi";
import { useIsAdminOrManagement } from "../../auth/hooks/usePermissions";

interface MyChecklistItem {
  id: string;
  taskName: string;
  occurrenceDate?: string;
  plannedDate?: string;
  priority?: string;
  isOverdue?: boolean;
  frequency?: string;
  assigner_name?: string;
}

type MyDelegationItem = DelegatedTaskRecord & { displayStatus: DelegationDisplayStatus; completedAt?: string | null };

interface UserPendingTaskDetail {
  id: string;
  title: string;
  kind: "Checklist" | "Delegation";
  dueDate: string;
  priority: string;
  isOverdue: boolean;
  meta?: string;
}

interface TeamUserSummary {
  key: string;
  fullName: string;
  email?: string | null;
  pendingCount: number;
  overdueCount: number;
  completedCount: number;
  pendingChecklists: number;
  pendingDelegations: number;
  tasks: UserPendingTaskDetail[];
}

function istDay(raw: string | Date): string {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const date = parseUtcDateTime(raw);
  if (!date) return "";
  return new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"}).format(date);
}
function getTodayStr(): string { return istDay(new Date()); }
function formatShortDate(raw?: string): string {
  const date = parseUtcDateTime(raw);
  return date ? date.toLocaleDateString("en-IN", {timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric"}) : "—";
}
function isDateOverdue(raw?: string): boolean {
  const day = raw ? istDay(raw) : "";
  return Boolean(day && day < getTodayStr());
}
function isDueTodayOrEarlier(raw?: string): boolean {
  const day = raw ? istDay(raw) : "";
  return !day || day <= getTodayStr();
}
async function listAllDelegations(scope: "assigned_to_me" | "all") {
  const items = new Map<string, MyDelegationItem>();
  for (let page = 1; ; page++) {
    const result = await delegationApi.list({scope, page, pageSize: 500});
    const before = items.size;
    result.items.forEach(item => items.set(item.id, item));
    if (items.size >= result.totalItems || !result.items.length) return {items: [...items.values()]};
    if (before === items.size) throw new Error("Unable to load remaining task pages.");
  }
}

function priorityStyle(priority?: string): { bg: string; color: string } {
  const p = String(priority || "Medium").toLowerCase();
  if (p === "high" || p === "urgent") return { bg: "#FEF2F2", color: "#DC2626" };
  if (p === "low") return { bg: "#F1F5F9", color: "#475569" };
  return { bg: "#FFFBEB", color: "#B45309" };
}

export default function HomeTasksOverview() {
  const navigate = useNavigate();
  const isAdmin = useIsAdminOrManagement();

  const [loadingMine, setLoadingMine] = useState(true);
  const [myChecklists, setMyChecklists] = useState<MyChecklistItem[]>([]);
  const [myCompletedChecklistsToday, setMyCompletedChecklistsToday] = useState(0);
  const [myDelegations, setMyDelegations] = useState<MyDelegationItem[]>([]);

  // Admin Team Overview state
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamUsers, setTeamUsers] = useState<TeamUserSummary[]>([]);
  const [teamFilter, setTeamFilter] = useState<"pending" | "all" | "completed">("pending");
  const [teamSearch, setTeamSearch] = useState("");
  const [selectedTeamUser, setSelectedTeamUser] = useState<TeamUserSummary | null>(null);

  const loadMyData = async () => {
    setLoadingMine(true);
    try {
      const [clRes, delRes] = await Promise.all([
        standaloneChecklistApi.getMyDashboard().catch(() => null),
        listAllDelegations("assigned_to_me").catch(() => ({ items: [] })),
      ]);

      const activeCl: MyChecklistItem[] = Array.isArray(clRes?.active) ? clRes.active : [];
      setMyChecklists(activeCl);
      setMyCompletedChecklistsToday(Number(clRes?.metrics?.completedToday || 0));

      const allDel: MyDelegationItem[] = Array.isArray(delRes?.items) ? delRes.items : [];
      setMyDelegations(allDel);
    } finally {
      setLoadingMine(false);
    }
  };

  const loadAdminTeamData = async () => {
    if (!isAdmin) return;
    setLoadingTeam(true);
    try {
      const [clSummary, allDelRes] = await Promise.all([
        standaloneChecklistApi.getTeamSummary().catch(() => []),
        listAllDelegations("all").catch(() => ({ items: [] })),
      ]);

      const byUser = new Map<string, TeamUserSummary>();
      const employeeToUser = new Map<string, string>();

      const getOrCreate = (key: string, fullName: string, email?: string | null): TeamUserSummary => {
        const existing = byUser.get(key);
        if (existing) return existing;
        const created: TeamUserSummary = {
          key,
          fullName: fullName || "Unknown User",
          email: email || null,
          pendingCount: 0,
          overdueCount: 0,
          completedCount: 0,
          pendingChecklists: 0,
          pendingDelegations: 0,
          tasks: [],
        };
        byUser.set(key, created);

        return created;
      };

      // 1. Merge Checklist team summary
      for (const row of Array.isArray(clSummary) ? clSummary : []) {
        const key = String(row.userId || row.employeeId || "");
        if (!key) continue;
        if (row.employeeId) employeeToUser.set(String(row.employeeId), key);
        const entry = getOrCreate(key, String(row.fullName || "Unknown User"), row.email);
        const items: any[] = Array.isArray(row.pendingItems) ? row.pendingItems : [];
        entry.pendingChecklists += items.length;
        entry.pendingCount += items.length;
        entry.overdueCount += items.filter((it) => Boolean(it.isOverdue)).length;
        entry.completedCount += Number(row.completedToday || 0);
        items.forEach((it) => {
          entry.tasks.push({
            id: `cl-${it.id}-${it.occurrenceDate}`,
            title: String(it.taskName || "Checklist Task"),
            kind: "Checklist",
            dueDate: String(it.occurrenceDate || it.plannedDate || ""),
            priority: String(it.priority || "Medium"),
            isOverdue: Boolean(it.isOverdue),
            meta: it.frequency ? String(it.frequency) : undefined,
          });
        });
      }

      // 2. Merge Delegation tasks (all users)
      const allDel: MyDelegationItem[] = Array.isArray(allDelRes?.items) ? allDelRes.items : [];
      for (const task of allDel) {
        const assigneeName = String(task.assignedToName || "").trim() || "Unassigned";
        const assigneeId = task.assignedTo ? String(task.assignedTo) : "";
        const matchedKey =
          (assigneeId && byUser.has(assigneeId) ? assigneeId : null) ||
          employeeToUser.get(assigneeId) ||
          assigneeId ||
          `unassigned:${task.id}`;

        const entry = getOrCreate(matchedKey, assigneeName);
        if (task.displayStatus === "completed" || task.baseStatus === "completed") {
          entry.completedCount += 1;
        } else {
          const overdue = task.displayStatus === "delayed" || isDateOverdue(task.dueDate);
          entry.pendingDelegations += 1;
          entry.pendingCount += 1;
          if (overdue) entry.overdueCount += 1;
          entry.tasks.push({
            id: `del-${task.id}`,
            title: String(task.title || "Delegated Task"),
            kind: "Delegation",
            dueDate: String(task.dueDate || ""),
            priority: String(task.priority || "medium"),
            isOverdue: overdue,
            meta: task.assignedByName ? `By ${task.assignedByName}` : undefined,
          });
        }
      }

      // Sort tasks inside each user (Overdue first, then earliest due date)
      const list = Array.from(byUser.values()).map((u) => ({
        ...u,
        tasks: [...u.tasks].sort((a, b) => {
          if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
          return new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime();
        }),
      }));

      // Sort users: highest overdue first, then highest pending, then name
      list.sort((a, b) => {
        if (b.overdueCount !== a.overdueCount) return b.overdueCount - a.overdueCount;
        if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
        return a.fullName.localeCompare(b.fullName);
      });

      setTeamUsers(list);
    } finally {
      setLoadingTeam(false);
    }
  };

  useEffect(() => {
    loadMyData();
    if (isAdmin) {
      loadAdminTeamData();
    }
  }, [isAdmin]);

  // Compute logged-in user's Today + Overdue tasks
  const todayStr = getTodayStr();
  const myPendingDelegations = useMemo(
    () =>
      myDelegations
        .filter((t) => t.displayStatus !== "completed" && t.baseStatus !== "completed")
        .filter((t) => isDueTodayOrEarlier(t.dueDate))
        .sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime()),
    [myDelegations]
  );

  const myCompletedDelegationsToday = useMemo(
    () =>
      myDelegations.filter((t) => {
        if (t.displayStatus !== "completed" && t.baseStatus !== "completed") return false;
        const d = t.completedAt ? istDay(t.completedAt) : "";
        return d === todayStr;
      }).length,
    [myDelegations, todayStr]
  );

  const myOverdueCount = useMemo(() => {
    const clOver = myChecklists.filter((c) => Boolean(c.isOverdue)).length;
    const delOver = myPendingDelegations.filter(
      (t) => t.displayStatus === "delayed" || isDateOverdue(t.dueDate)
    ).length;
    return clOver + delOver;
  }, [myChecklists, myPendingDelegations]);

  // Admin Team aggregates
  const adminStats = useMemo(() => {
    const usersWithPending = teamUsers.filter((u) => u.pendingCount > 0).length;
    const usersCompleted = teamUsers.filter((u) => u.pendingCount === 0).length;
    const totalPending = teamUsers.reduce((acc, u) => acc + u.pendingCount, 0);
    const totalOverdue = teamUsers.reduce((acc, u) => acc + u.overdueCount, 0);
    return { usersWithPending, usersCompleted, totalPending, totalOverdue };
  }, [teamUsers]);

  const filteredTeamUsers = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teamUsers.filter((u) => {
      if (teamFilter === "pending" && u.pendingCount === 0) return false;
      if (teamFilter === "completed" && u.pendingCount > 0) return false;
      if (q && !u.fullName.toLowerCase().includes(q) && !(u.email || "").toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [teamUsers, teamFilter, teamSearch]);

  return (
    <div data-no-enhance="true" style={{ marginBottom: 32 }}>
      {/* =================================================================
          SECTION 1: MY TODAY'S TASKS & CHECKLISTS (ALL USERS + ADMIN)
         ================================================================= */}
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: 16,
          padding: "20px 22px",
          boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
          marginBottom: isAdmin ? 24 : 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
              Today&apos;s Tasks &amp; Checklists
            </h2>
            <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "#64748B" }}>
              Your pending checklists and delegated tasks due today &amp; overdue
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={pillStyle("#EFF6FF", "#1D4ED8")}>
              Checklists: {myChecklists.length}
            </span>
            <span style={pillStyle("#F5F3FF", "#6D28D9")}>
              Tasks: {myPendingDelegations.length}
            </span>
            <span style={pillStyle("#FEF2F2", "#DC2626")}>
              Overdue: {myOverdueCount}
            </span>
            <span style={pillStyle("#ECFDF5", "#047857")}>
              Done Today: {myCompletedChecklistsToday + myCompletedDelegationsToday}
            </span>
          </div>
        </div>

        {loadingMine ? (
          <div style={{ padding: "24px 0", textAlign: "center", color: "#64748B", fontSize: 13.5 }}>
            Loading today&apos;s tasks and checklists...
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
              gap: 16,
            }}
          >
            {/* Card A: My Today's Checklists */}
            <div style={subPanelStyle}>
              <div style={subPanelHeaderStyle}>
                <span style={{ fontWeight: 700, fontSize: 14, color: "#0F172A" }}>
                  My Checklists ({myChecklists.length})
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/admin/my-checklists")}
                  style={linkBtnStyle}
                >
                  Open All →
                </button>
              </div>
              {myChecklists.length === 0 ? (
                <div style={emptyBoxStyle}>All caught up! No pending checklists for today.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto" }}>
                  {myChecklists.slice(0, 8).map((c) => {
                    const pSt = priorityStyle(c.priority);
                    return (
                      <div
                        key={`${c.id}-${c.occurrenceDate}`}
                        onClick={() => navigate("/admin/my-checklists")}
                        style={taskRowStyle}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {c.taskName}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                            Due: {formatShortDate(c.occurrenceDate || c.plannedDate)}
                            {c.frequency ? ` • ${c.frequency}` : ""}
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...tinyTagStyle, background: pSt.bg, color: pSt.color }}>
                            {c.priority || "Medium"}
                          </span>
                          <span
                            style={{
                              ...tinyTagStyle,
                              background: c.isOverdue ? "#FEE2E2" : "#E0F2FE",
                              color: c.isOverdue ? "#B91C1C" : "#0369A1",
                            }}
                          >
                            {c.isOverdue ? "Overdue" : "Today"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Card B: My Today's Delegated Tasks */}
            <div style={subPanelStyle}>
              <div style={subPanelHeaderStyle}>
                <span style={{ fontWeight: 700, fontSize: 14, color: "#0F172A" }}>
                  My Delegated Tasks ({myPendingDelegations.length})
                </span>
                <button
                  type="button"
                  onClick={() => navigate("/admin/delegation/user")}
                  style={linkBtnStyle}
                >
                  Open All →
                </button>
              </div>
              {myPendingDelegations.length === 0 ? (
                <div style={emptyBoxStyle}>No pending delegated tasks due today.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 260, overflowY: "auto" }}>
                  {myPendingDelegations.slice(0, 8).map((t) => {
                    const overdue = t.displayStatus === "delayed" || isDateOverdue(t.dueDate);
                    const pSt = priorityStyle(t.priority);
                    return (
                      <div
                        key={t.id}
                        onClick={() => navigate("/admin/delegation/user")}
                        style={taskRowStyle}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0F172A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {t.title}
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748B", marginTop: 2 }}>
                            Due: {formatShortDate(t.dueDate)}
                            {t.assignedByName ? ` • By ${t.assignedByName}` : ""}
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...tinyTagStyle, background: pSt.bg, color: pSt.color, textTransform: "capitalize" }}>
                            {t.priority || "medium"}
                          </span>
                          <span
                            style={{
                              ...tinyTagStyle,
                              background: overdue ? "#FEE2E2" : "#FEF3C7",
                              color: overdue ? "#B91C1C" : "#92400E",
                            }}
                          >
                            {overdue ? "Overdue" : "Pending"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* =================================================================
          SECTION 2: ADMIN TEAM TASK & CHECKLIST MONITOR
         ================================================================= */}
      {isAdmin && (
        <div
          style={{
            background: "#FFFFFF",
            border: "1px solid #E2E8F0",
            borderRadius: 16,
            padding: "20px 22px",
            boxShadow: "0 2px 10px rgba(15, 23, 42, 0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 12,
              marginBottom: 16,
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                Team Task &amp; Checklist Status (Admin Overview)
              </h2>
              <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "#64748B" }}>
                Click on any user to view their remaining pending &amp; overdue tasks and checklists
              </p>
            </div>
            <button
              type="button"
              onClick={loadAdminTeamData}
              disabled={loadingTeam}
              style={{
                padding: "7px 14px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                background: "#F8FAFC",
                color: "#334155",
                fontSize: 12.5,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {loadingTeam ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>

          {/* 4 KPI Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div style={kpiCardStyle("#FFFBEB", "#FDE68A", "#B45309")}>
              <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>Users with Pending Tasks</div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{adminStats.usersWithPending}</div>
            </div>
            <div style={kpiCardStyle("#ECFDF5", "#A7F3D0", "#047857")}>
              <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>Users All Completed</div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{adminStats.usersCompleted}</div>
            </div>
            <div style={kpiCardStyle("#EFF6FF", "#BFDBFE", "#1D4ED8")}>
              <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>Total Pending Tasks</div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{adminStats.totalPending}</div>
            </div>
            <div style={kpiCardStyle("#FEF2F2", "#FECACA", "#DC2626")}>
              <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.9 }}>Total Overdue Tasks</div>
              <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{adminStats.totalOverdue}</div>
            </div>
          </div>

          {/* Filter Tabs + Search */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { key: "pending" as const, label: `Pending Users (${adminStats.usersWithPending})` },
                { key: "completed" as const, label: `Completed Users (${adminStats.usersCompleted})` },
                { key: "all" as const, label: `All Users (${teamUsers.length})` },
              ].map((tab) => {
                const active = teamFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTeamFilter(tab.key)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 999,
                      border: `1px solid ${active ? "#0F766E" : "#CBD5E1"}`,
                      background: active ? "#0F766E" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#334155",
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={teamSearch}
              onChange={(e) => setTeamSearch(e.target.value)}
              placeholder="Search user name..."
              style={{
                height: 34,
                width: 220,
                padding: "0 12px",
                borderRadius: 8,
                border: "1px solid #CBD5E1",
                fontSize: 13,
                outline: "none",
              }}
            />
          </div>

          {/* Users Table */}
          {loadingTeam ? (
            <div style={{ padding: "24px 0", textAlign: "center", color: "#64748B", fontSize: 13.5 }}>
              Loading team task summary...
            </div>
          ) : filteredTeamUsers.length === 0 ? (
            <div style={emptyBoxStyle}>No users match this filter.</div>
          ) : (
            <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                <thead>
                  <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                    <th style={thStyle}>User Name</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Pending Tasks</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Overdue</th>
                    <th style={{ ...thStyle, textAlign: "center" }}>Completed</th>
                    <th style={{ ...thStyle, textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTeamUsers.map((u) => (
                    <tr
                      key={u.key}
                      onClick={() => setSelectedTeamUser(u)}
                      style={{
                        borderBottom: "1px solid #F1F5F9",
                        cursor: "pointer",
                        transition: "background 0.12s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "#F8FAFC";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "#FFFFFF";
                      }}
                    >
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 700, color: "#0F172A" }}>{u.fullName}</div>
                        <div style={{ fontSize: 11.5, color: "#64748B" }}>
                          {u.pendingChecklists} Checklists • {u.pendingDelegations} Delegations
                        </div>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <span
                          style={pillStyle(
                            u.pendingCount > 0 ? "#FEF3C7" : "#ECFDF5",
                            u.pendingCount > 0 ? "#92400E" : "#047857"
                          )}
                        >
                          {u.pendingCount}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>
                        <span
                          style={pillStyle(
                            u.overdueCount > 0 ? "#FEE2E2" : "#F1F5F9",
                            u.overdueCount > 0 ? "#B91C1C" : "#64748B"
                          )}
                        >
                          {u.overdueCount}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600, color: "#047857" }}>
                        {u.completedCount}
                      </td>
                      <td style={{ ...tdStyle, textAlign: "right" }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTeamUser(u);
                          }}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            background: "#FFFFFF",
                            color: "#0F766E",
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          View Tasks →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* =================================================================
          USER PENDING TASKS DETAIL MODAL (WHEN ADMIN CLICKS A USER)
         ================================================================= */}
      {selectedTeamUser && (
        <div
          onClick={() => setSelectedTeamUser(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.5)",
            zIndex: 1200,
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
              borderRadius: 16,
              width: "100%",
              maxWidth: 700,
              maxHeight: "82vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.28)",
            }}
          >
            <div
              style={{
                padding: "18px 22px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0F172A" }}>
                  {selectedTeamUser.fullName} — Pending Tasks &amp; Checklists
                </h3>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <span style={pillStyle("#FEF3C7", "#92400E")}>
                    Pending: {selectedTeamUser.pendingCount}
                  </span>
                  <span style={pillStyle("#FEE2E2", "#B91C1C")}>
                    Overdue: {selectedTeamUser.overdueCount}
                  </span>
                  <span style={pillStyle("#ECFDF5", "#047857")}>
                    Completed: {selectedTeamUser.completedCount}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTeamUser(null)}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  border: "1px solid #E2E8F0",
                  background: "#F8FAFC",
                  fontSize: 18,
                  cursor: "pointer",
                  color: "#475569",
                }}
              >
                ×
              </button>
            </div>

            <div style={{ padding: "16px 22px", overflowY: "auto", flex: 1 }}>
              {selectedTeamUser.tasks.length === 0 ? (
                <div style={emptyBoxStyle}>
                  🎉 All tasks and checklists for {selectedTeamUser.fullName} are completed!
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {selectedTeamUser.tasks.map((task) => {
                    const pSt = priorityStyle(task.priority);
                    return (
                      <div
                        key={task.id}
                        style={{
                          padding: "12px 14px",
                          borderRadius: 10,
                          border: `1px solid ${task.isOverdue ? "#FECACA" : "#E2E8F0"}`,
                          background: task.isOverdue ? "#FFFBFB" : "#FFFFFF",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 12,
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span
                              style={{
                                ...tinyTagStyle,
                                background: task.kind === "Checklist" ? "#E0F2FE" : "#EDE9FE",
                                color: task.kind === "Checklist" ? "#0369A1" : "#6D28D9",
                              }}
                            >
                              {task.kind}
                            </span>
                            <span style={{ fontSize: 14, fontWeight: 700, color: "#0F172A" }}>
                              {task.title}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "#64748B", marginTop: 4 }}>
                            Due: <strong>{formatShortDate(task.dueDate)}</strong>
                            {task.meta ? ` • ${task.meta}` : ""}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                          <span style={{ ...tinyTagStyle, background: pSt.bg, color: pSt.color, textTransform: "capitalize" }}>
                            {task.priority}
                          </span>
                          <span
                            style={{
                              ...tinyTagStyle,
                              background: task.isOverdue ? "#FEE2E2" : "#FEF3C7",
                              color: task.isOverdue ? "#B91C1C" : "#92400E",
                            }}
                          >
                            {task.isOverdue ? "Overdue" : "Pending"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const pillStyle = (bg: string, color: string): React.CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  padding: "4px 10px",
  borderRadius: 999,
  background: bg,
  color,
  fontSize: 12,
  fontWeight: 700,
});

const subPanelStyle: React.CSSProperties = {
  background: "#F8FAFC",
  border: "1px solid #E2E8F0",
  borderRadius: 12,
  padding: 14,
};

const subPanelHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: 10,
};

const linkBtnStyle: React.CSSProperties = {
  border: "none",
  background: "none",
  color: "#0F766E",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
  padding: 0,
};

const taskRowStyle: React.CSSProperties = {
  background: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 8,
  padding: "10px 12px",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  cursor: "pointer",
};

const emptyBoxStyle: React.CSSProperties = {
  padding: "20px 12px",
  textAlign: "center",
  color: "#64748B",
  fontSize: 13,
  background: "#FFFFFF",
  borderRadius: 8,
  border: "1px dashed #CBD5E1",
};

const tinyTagStyle: React.CSSProperties = {
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 700,
  whiteSpace: "nowrap",
};

const kpiCardStyle = (bg: string, border: string, color: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  borderRadius: 12,
  padding: "14px 16px",
  color,
});

const thStyle: React.CSSProperties = {
  padding: "11px 14px",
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
