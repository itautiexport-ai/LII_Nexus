import { pool } from "../../../../infrastructure/database/mysql/connection";
import { DelegationService } from "../../../officeperf/application/services/DelegationService";
import { MySqlDelegationRepository } from "../../../officeperf/infrastructure/repositories/MySqlDelegationRepository";
import { EmployeeScopeService } from "../../../performance/application/services/EmployeeScopeService";
import { StandaloneChecklistService } from "../../../checklist/application/services/StandaloneChecklistService";

import { isAdminUser } from "../../../../shared/middlewares/rbac.middleware";
import { MySqlRoleRepository } from "../../../rbac/infrastructure/repositories/MySqlRoleRepository";
import { createDelegatedTaskSchema } from "../../../officeperf/application/dto/delegation.dto";
import { CreateStandaloneChecklistSchema } from "../../../checklist/application/dto/checklist.dto";

// Voice input supplies a calendar day. Preserve the app's 09:00 IST default.
function plannedIstDate(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T09:00:00+05:30`);
  if (!Number.isFinite(date.getTime())) return null;
  const roundtrip = new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  return roundtrip === day && day >= today ? date.toISOString() : null;
}

export interface JarvisMessageInput {
  role: "user" | "assistant";
  content: string;
}

export interface JarvisActionResult {
  tool: string;
  title: string;
  details: string;
  success: boolean;
}

export interface JarvisChatResponse {
  reply: string;
  spokenText: string;
  actionsExecuted: JarvisActionResult[];
  navigateTo?: { path: string; label: string } | null;
  requiresApiKey?: boolean;
}

interface ActorContext {
  userId: string;
  fullName?: string;
  roles?: string[];
}

const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "search_employees",
        description:
          "Search active employees/users in LII Performance Nexus by name or list all active employees. Always call this first when the user mentions a person's name to resolve their exact employeeId.",
        parameters: {
          type: "OBJECT",
          properties: {
            query: {
              type: "STRING",
              description: "Partial or full name of the employee to search, or empty string to list all active employees.",
            },
          },
        },
      },
      {
        name: "create_delegation",
        description:
          "Create and assign a new delegated task to an employee in LII Nexus. ONLY call this once you have: assigneeEmployeeId, title, dueDate (YYYY-MM-DD, today or future), and priority (low, medium, high, urgent). If the user has not provided dueDate or priority yet, ask them first!",
        parameters: {
          type: "OBJECT",
          properties: {
            assigneeEmployeeId: {
              type: "STRING",
              description: "The employeeId of the assignee returned by search_employees.",
            },
            assigneeName: {
              type: "STRING",
              description: "Full name of the assignee for confirmation.",
            },
            title: {
              type: "STRING",
              description: "Clear, concise title of the delegated task.",
            },
            description: {
              type: "STRING",
              description: "Optional detailed instructions for the task.",
            },
            dueDate: {
              type: "STRING",
              description: "Due date in YYYY-MM-DD format (must be today or a future date).",
            },
            priority: {
              type: "STRING",
              description: "Task priority: 'low', 'medium', 'high', or 'urgent'.",
            },
          },
          required: ["assigneeEmployeeId", "title", "dueDate", "priority"],
        },
      },
      {
        name: "assign_checklist",
        description:
          "Assign a new recurring or one-time checklist task to an employee. ONLY call this once you have: assigneeEmployeeId, taskName, plannedDate (YYYY-MM-DD), priority (Low, Medium, High), and frequency (Daily, Weekly, Monthly, One-Time). Ask the user for any missing field first.",
        parameters: {
          type: "OBJECT",
          properties: {
            assigneeEmployeeId: {
              type: "STRING",
              description: "The employeeId of the assignee returned by search_employees.",
            },
            assigneeName: {
              type: "STRING",
              description: "Full name of the assignee.",
            },
            taskName: {
              type: "STRING",
              description: "Name of the checklist task.",
            },
            plannedDate: {
              type: "STRING",
              description: "Start / planned date in YYYY-MM-DD format.",
            },
            priority: {
              type: "STRING",
              description: "Priority: 'Low', 'Medium', or 'High'.",
            },
            frequency: {
              type: "STRING",
              description: "Frequency: 'Daily', 'Weekly', 'Monthly', or 'One-Time'.",
            },
          },
          required: ["assigneeEmployeeId", "taskName", "plannedDate", "priority", "frequency"],
        },
      },
      {
        name: "get_task_completion_analytics",
        description:
          "Gather live task & delegation completion analytics from the database: how many users completed their tasks on time, on-time completion percentage, overdue tasks, and per-employee breakdown.",
        parameters: {
          type: "OBJECT",
          properties: {
            employeeName: {
              type: "STRING",
              description: "Optional employee name filter to check a specific person's on-time completion stats.",
            },
          },
        },
      },
      {
        name: "get_costing_summary",
        description:
          "Get live Costing & Estimation pipeline summary (total requests, not started, in progress, pending approval, approved) and recent costing items.",
        parameters: {
          type: "OBJECT",
          properties: {},
        },
      },
      {
        name: "navigate_to_module",
        description:
          "Navigate the user's browser to a specific module/page inside LII Performance Nexus.",
        parameters: {
          type: "OBJECT",
          properties: {
            moduleKey: {
              type: "STRING",
              description:
                "One of: 'dashboard', 'delegation_list', 'delegation_add', 'checklist_list', 'my_checklists', 'task_center', 'fms', 'qms', 'qms_iqc', 'costing_dashboard', 'costing_sku_wise', 'costing_merchant_folders', 'costing_tracker', 'buyer_quote_history', 'costing_request_center', 'new_costing_sheet', 'directors_dashboard', 'gm_dashboard', 'hods_dashboard', 'merchants_dashboard', 'managers_dashboard', 'employees', 'users', 'permissions', 'master_data', 'orders_in_hand', 'production_progress', 'dpr', 'machine_shop', 'finishing', 'sales_crm', 'material_inward', 'executive_meetings', 'hr', 'maintenance', 'performance_evaluation', 'reports', 'product_catalogue', 'resource_center'.",
            },
          },
          required: ["moduleKey"],
        },
      },
    ],
  },
];

const MODULE_ROUTES: Record<string, { path: string; label: string }> = {
  dashboard: { path: "/admin", label: "Dashboard" },
  delegation_list: { path: "/admin/delegation/list", label: "List Delegation" },
  delegation_add: { path: "/admin/delegation/new", label: "Add Delegation" },
  checklist_list: { path: "/admin/standalone-checklist/list", label: "List Checklist" },
  my_checklists: { path: "/admin/my-checklists", label: "My Checklists" },
  task_center: { path: "/admin/task-center", label: "Task Center" },
  fms: { path: "/admin/fms", label: "FMS" },
  qms: { path: "/admin/modules/qms", label: "QMS Module" },
  qms_iqc: { path: "/admin/qms/iqc", label: "QMS IQC" },
  costing_dashboard: { path: "/admin/costing/dashboard", label: "Costing Dashboard" },
  costing_sku_wise: { path: "/admin/costing/sku-wise", label: "SKU Wise Costing" },
  costing_merchant_folders: { path: "/admin/costing/merchant-wise", label: "Merchant Wise Details" },
  costing_tracker: { path: "/admin/costing/tracker", label: "Costing Tracker" },
  buyer_quote_history: { path: "/admin/costing/buyer-quotes-history", label: "Buyer's Quote History" },
  costing_request_center: { path: "/admin/costing/request-center", label: "Costing Request Center" },
  new_costing_sheet: { path: "/admin/costing/new", label: "New Costing Sheet" },
  directors_dashboard: { path: "/admin", label: "Directors Dashboard" },
  gm_dashboard: { path: "/admin", label: "GM Dashboard" },
  hods_dashboard: { path: "/admin", label: "HOD's Dashboard" },
  merchants_dashboard: { path: "/admin", label: "Merchants Dashboard" },
  managers_dashboard: { path: "/admin", label: "Manager's Dashboard" },
  employees: { path: "/admin/employees", label: "Employees" },
  users: { path: "/admin/users", label: "Users" },
  permissions: { path: "/admin/permissions", label: "Permissions" },
  master_data: { path: "/admin/master-data", label: "Master Data" },
  orders_in_hand: { path: "/admin/orders-in-hand", label: "Orders In Hand" },
  production_progress: { path: "/admin/manufacturing/production-progress", label: "Production Progress" },
  dpr: { path: "/admin/dpr-entry", label: "DPR Management" },
  machine_shop: { path: "/admin/machine-efficiency/hub", label: "Machine Shop" },
  finishing: { path: "/admin/finishing-library", label: "Finishing" },
  sales_crm: { path: "/admin/modules/crm", label: "Sales & CRM" },
  material_inward: { path: "/admin/material-inward/list", label: "Material Inward" },
  executive_meetings: { path: "/admin/modules/executive-meetings", label: "Executive Meetings" },
  hr: { path: "/admin/modules/hr", label: "HR" },
  maintenance: { path: "/admin/modules/maintenance", label: "Maintenance" },
  performance_evaluation: { path: "/admin/performance-evaluation/list", label: "Performance Evaluation" },
  reports: { path: "/admin/reports", label: "Reports" },
  product_catalogue: { path: "/admin/sourcewiz/products", label: "Product Catalogue 2.0" },
  resource_center: { path: "/admin/modules/resource-center", label: "Resource Center" },
};

export class JarvisService {
  private schemaReady = false;
  private activeModel = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  private supportsZeroThinking = true;
  private cachedEmployees: { at: number; list: { employeeId: string; fullName: string; department: string }[] } | null = null;
  private delegationService: DelegationService;
  private checklistService: StandaloneChecklistService;

  constructor() {
    const delegationRepo = new MySqlDelegationRepository();
    const scopeService = new EmployeeScopeService();
    this.delegationService = new DelegationService(delegationRepo, scopeService);
    this.checklistService = new StandaloneChecklistService();
  }

  private async ensureSchema() {
    if (this.schemaReady) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS jarvis_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value TEXT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    this.schemaReady = true;
  }

  async getApiKey(): Promise<string> {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      return process.env.GEMINI_API_KEY.trim();
    }
    await this.ensureSchema();
    const [rows] = await pool.query<any[]>(
      `SELECT setting_value FROM jarvis_settings WHERE setting_key = 'gemini_api_key' LIMIT 1`
    );
    return (rows?.[0]?.setting_value || "").trim();
  }

  async saveApiKey(apiKey: string): Promise<void> {
    await this.ensureSchema();
    const trimmed = apiKey.trim();
    await pool.query(
      `INSERT INTO jarvis_settings (setting_key, setting_value) VALUES ('gemini_api_key', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [trimmed]
    );
  }

  async getConfigStatus(): Promise<{ configured: boolean; model: string; source: "env" | "db" | "none" }> {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
      return { configured: true, model: this.activeModel, source: "env" };
    }
    const dbKey = await this.getApiKey();
    if (dbKey) {
      return { configured: true, model: this.activeModel, source: "db" };
    }
    return { configured: false, model: this.activeModel, source: "none" };
  }

  private async getCachedEmployees(): Promise<{ employeeId: string; fullName: string; department: string }[]> {
    const now = Date.now();
    if (this.cachedEmployees && now - this.cachedEmployees.at < 60_000) {
      return this.cachedEmployees.list;
    }
    const [rows] = await pool.query<any[]>(`
      SELECT
        e.id AS employeeId,
        COALESCE(e.full_name, u.full_name) AS fullName,
        COALESCE(d.name, '') AS department
      FROM employees e
      LEFT JOIN users u ON u.id = e.user_id
      LEFT JOIN departments d ON d.id = e.department_id
      WHERE e.deleted_at IS NULL
      ORDER BY fullName ASC
      LIMIT 150
    `);
    const list = (rows || [])
      .filter((r: any) => r.employeeId && r.fullName)
      .map((r: any) => ({
        employeeId: String(r.employeeId),
        fullName: String(r.fullName).trim(),
        department: String(r.department || "").trim(),
      }));
    this.cachedEmployees = { at: now, list };
    return list;
  }

  private stripForSpeech(text: string): string {
    return text
      .replace(/\|.*\|/g, " ")
      .replace(/[#*_`>~]/g, "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 360);
  }

  private async executeTool(
    name: string,
    args: any,
    actor: ActorContext,
    actionsExecuted: JarvisActionResult[],
    navRef: { target: { path: string; label: string } | null }
  ): Promise<any> {
    if (name === "search_employees") {
      const q = String(args?.query || "").trim().toLowerCase();
      const [rows] = await pool.query<any[]>(`
        SELECT
          e.id AS employeeId,
          e.user_id AS userId,
          COALESCE(e.full_name, u.full_name) AS fullName,
          e.employee_code AS employeeCode,
          d.name AS department,
          des.title AS designation
        FROM employees e
        LEFT JOIN users u ON u.id = e.user_id
        LEFT JOIN departments d ON d.id = e.department_id
        LEFT JOIN designations des ON des.id = e.designation_id
        WHERE e.deleted_at IS NULL
        ORDER BY fullName ASC
      `);

      const list = (rows || []).filter((r: any) => {
        if (!q) return true;
        return (
          (r.fullName || "").toLowerCase().includes(q) ||
          (r.employeeCode || "").toLowerCase().includes(q) ||
          (r.department || "").toLowerCase().includes(q)
        );
      });

      return {
        totalMatches: list.length,
        employees: list.slice(0, 20),
      };
    }

    if (name === "create_delegation") {
      if (!await isAdminUser(actor.userId)) {
        return { success: false, error: "Only users allowed to add delegations can create them through Kiki." };
      }
      const assigneeEmployeeId = String(args?.assigneeEmployeeId || "").trim();
      const title = String(args?.title || "").trim();
      const dueDate = String(args?.dueDate || "").trim();
      const rawPriority = String(args?.priority || "medium").trim().toLowerCase();
      const priority = (["low", "medium", "high", "urgent"].includes(rawPriority) ? rawPriority : "medium") as
        | "low"
        | "medium"
        | "high"
        | "urgent";
      const description = args?.description ? String(args.description).trim() : null;
      if (!plannedIstDate(dueDate) || !args?.priority || !["low", "medium", "high", "urgent"].includes(String(args.priority).toLowerCase())) {
        return { success: false, error: "A valid current/future due date and priority are required." };
      }
      const validated = createDelegatedTaskSchema.safeParse({ title, description, assignedTo: assigneeEmployeeId, dueDate, priority });
      if (!validated.success) return { success: false, error: validated.error.issues[0].message };

      // Resolve actor employee id if exists, else pass actorUserId as fallback so System Admin can delegate cleanly
      const [actorEmpRows] = await pool.query<any[]>(
        `SELECT id FROM employees WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
        [actor.userId]
      );
      const actorEmpId = actorEmpRows?.[0]?.id || actor.userId;

      try {
        const task = await this.delegationService.create(
          {
            title,
            description,
            assignedBy: actorEmpId,
            assignedTo: assigneeEmployeeId,
            dueDate,
            priority,
            sendAppNotification: true,
            sendWhatsappNotification: true,
          },
          actor.userId,
          (await new MySqlRoleRepository().getPermissionKeysForUser(actor.userId)).includes("delegation.task.create")
        );

        const assigneeLabel = args?.assigneeName || assigneeEmployeeId;
        navRef.target = MODULE_ROUTES.delegation_list;
        actionsExecuted.push({
          tool: "create_delegation",
          title: `Delegation Assigned to ${assigneeLabel}`,
          details: `"${title}" • Due: ${dueDate} • Priority: ${priority.toUpperCase()}`,
          success: true,
        });

        return {
          success: true,
          taskId: task.id,
          title: task.title,
          assignedTo: assigneeLabel,
          dueDate: task.dueDate,
          priority: task.priority,
        };
      } catch (err: any) {
        actionsExecuted.push({
          tool: "create_delegation",
          title: "Delegation Failed",
          details: err?.message || "Could not create delegation",
          success: false,
        });
        return { success: false, error: err?.message || "Failed to create delegation" };
      }
    }

    if (name === "assign_checklist") {
      if (!await isAdminUser(actor.userId)) {
        return { success: false, error: "Only users allowed to create checklists can assign them through Kiki." };
      }
      const assigneeEmployeeId = String(args?.assigneeEmployeeId || "").trim();
      const taskName = String(args?.taskName || "").trim();
      const plannedDate = String(args?.plannedDate || "").trim();
      const rawPriority = String(args?.priority || "Medium").trim();
      const priority = rawPriority.charAt(0).toUpperCase() + rawPriority.slice(1).toLowerCase();
      const frequency = String(args?.frequency || "Daily").trim();

      const [actorEmpRows] = await pool.query<any[]>(
        `SELECT id FROM employees WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
        [actor.userId]
      );
      const assignedById = actorEmpRows?.[0]?.id || actor.userId;

      const plannedIso = plannedIstDate(plannedDate);
      const validFrequencies = ['daily', 'alternate', 'weekly', 'fortnightly', 'biweekly', 'bi-weekly', 'monthly', 'quarterly', 'half-yearly', 'half_yearly', 'half yearly', 'bi-annually', 'yearly', 'annually', 'one-time', 'once', 'single'];
      if (!plannedIso || !args?.priority || !args?.frequency || !validFrequencies.includes(frequency.toLowerCase())) {
        return { success: false, error: "A valid current/future planned date, priority and frequency are required." };
      }
      const validated = CreateStandaloneChecklistSchema.safeParse({
        taskName, assignBy: assignedById, assignTo: assigneeEmployeeId,
        plannedDate: plannedIso, priority, makeAttachmentMandatory: false,
        makeNoteMandatory: false, mode: "Manual", frequency,
        remindBeforeDays: 0, skipOnHolidays: true,
      });
      if (!validated.success) return { success: false, error: validated.error.issues[0].message };
      if (taskName.length > 255) return { success: false, error: "Checklist task name must be 255 characters or fewer." };
      try {
        const created = await this.checklistService.createChecklist(validated.data, assignedById);

        const assigneeLabel = args?.assigneeName || assigneeEmployeeId;
        navRef.target = MODULE_ROUTES.checklist_list;
        actionsExecuted.push({
          tool: "assign_checklist",
          title: `Checklist Assigned to ${assigneeLabel}`,
          details: `"${taskName}" • ${frequency} • Starts: ${plannedDate} • Priority: ${priority}`,
          success: true,
        });

        return {
          success: true,
          checklistId: created.id,
          taskName,
          assignedTo: assigneeLabel,
          plannedDate,
          frequency,
          priority,
        };
      } catch (err: any) {
        actionsExecuted.push({
          tool: "assign_checklist",
          title: "Checklist Assignment Failed",
          details: err?.message || "Could not assign checklist",
          success: false,
        });
        return { success: false, error: err?.message || "Failed to assign checklist" };
      }
    }

    if (name === "get_task_completion_analytics") {
      const empFilter = String(args?.employeeName || "").trim().toLowerCase();

      const [rows] = await pool.query<any[]>(`
        SELECT
          COALESCE(e.full_name, u.full_name, 'Unassigned') AS employeeName,
          COUNT(*) AS totalTasks,
          SUM(CASE WHEN dt.base_status = 'completed' THEN 1 ELSE 0 END) AS completedTasks,
          SUM(
            CASE
              WHEN dt.base_status = 'completed'
               AND (dt.due_date IS NULL OR DATE(COALESCE(dt.completed_at, dt.updated_at)) <= DATE(dt.due_date))
              THEN 1 ELSE 0
            END
          ) AS completedOnTime,
          SUM(
            CASE
              WHEN dt.base_status = 'completed'
               AND dt.due_date IS NOT NULL
               AND DATE(COALESCE(dt.completed_at, dt.updated_at)) > DATE(dt.due_date)
              THEN 1 ELSE 0
            END
          ) AS completedLate,
          SUM(
            CASE
              WHEN dt.base_status != 'completed'
               AND dt.due_date IS NOT NULL
               AND DATE(dt.due_date) < CURDATE()
              THEN 1 ELSE 0
            END
          ) AS overduePending,
          SUM(CASE WHEN dt.base_status != 'completed' THEN 1 ELSE 0 END) AS pendingTasks
        FROM delegated_tasks dt
        LEFT JOIN employees e ON e.id = dt.assigned_to
        LEFT JOIN users u ON u.id = dt.assigned_to
        WHERE dt.deleted_at IS NULL
        GROUP BY employeeName
        ORDER BY completedOnTime DESC, totalTasks DESC
      `);

      const filtered = (rows || []).filter((r: any) =>
        empFilter ? (r.employeeName || "").toLowerCase().includes(empFilter) : true
      );

      let totalTasks = 0;
      let totalCompleted = 0;
      let totalOnTime = 0;
      let totalLate = 0;
      let totalOverdue = 0;

      const byEmployee = filtered.map((r: any) => {
        const tot = Number(r.totalTasks || 0);
        const comp = Number(r.completedTasks || 0);
        const onTime = Number(r.completedOnTime || 0);
        const late = Number(r.completedLate || 0);
        const overdue = Number(r.overduePending || 0);
        totalTasks += tot;
        totalCompleted += comp;
        totalOnTime += onTime;
        totalLate += late;
        totalOverdue += overdue;
        const onTimePct = comp > 0 ? Number(((onTime / comp) * 100).toFixed(1)) : 0;
        return {
          employeeName: r.employeeName,
          totalTasks: tot,
          completedTasks: comp,
          completedOnTime: onTime,
          completedLate: late,
          overduePending: overdue,
          pendingTasks: Number(r.pendingTasks || 0),
          onTimeRatePct: onTimePct,
        };
      });

      return {
        overall: {
          totalUsersWithTasks: byEmployee.length,
          totalTasks,
          totalCompleted,
          completedOnTime: totalOnTime,
          completedLate: totalLate,
          overduePending: totalOverdue,
          overallOnTimeRatePct: totalCompleted > 0 ? Number(((totalOnTime / totalCompleted) * 100).toFixed(1)) : 0,
        },
        byEmployee: byEmployee.slice(0, 15),
      };
    }

    if (name === "get_costing_summary") {
      const [counts] = await pool.query<any[]>(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN stage = 'Pending' THEN 1 ELSE 0 END) AS not_started,
          SUM(CASE WHEN stage = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
          SUM(CASE WHEN stage = 'In Review' THEN 1 ELSE 0 END) AS pending_approval,
          SUM(CASE WHEN stage = 'Approved' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN stage = 'Rejected' THEN 1 ELSE 0 END) AS rejected
        FROM costing_request_items
      `);
      const [recent] = await pool.query<any[]>(`
        SELECT COALESCE(costing_code, product_code) AS costingCode, buyer_code AS buyerCode,
               product_name AS productName, merchant_name AS merchantName, stage, target_price AS targetPrice, target_currency AS targetCurrency
        FROM costing_request_items
        ORDER BY created_at DESC
        LIMIT 8
      `);
      return {
        summary: counts?.[0] || {},
        recentItems: recent || [],
      };
    }

    if (name === "navigate_to_module") {
      const key = String(args?.moduleKey || "").trim();
      const target = MODULE_ROUTES[key];
      if (target) {
        navRef.target = target;
        actionsExecuted.push({
          tool: "navigate_to_module",
          title: `Opened ${target.label}`,
          details: target.path,
          success: true,
        });
        return { success: true, navigatedTo: target.label, path: target.path };
      }
      return { success: false, error: `Unknown module key: ${key}` };
    }

    return { error: `Unknown tool: ${name}` };
  }

  async chat(messages: JarvisMessageInput[], actor: ActorContext): Promise<JarvisChatResponse> {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      return {
        reply:
          "🔑 **Gemini API Key Required**\n\nTo activate **Kiki AI** with full natural conversation and live LII Nexus actions (delegations, checklists, task analytics), please add your **Google Gemini API Key** using the **⚙️ Configure API Key** button above.",
        spokenText:
          "Please configure your Google Gemini API key to activate Kiki.",
        actionsExecuted: [],
        requiresApiKey: true,
      };
    }

    const today = new Date();
    const todayIso = new Date(today.getTime() + 330 * 60000).toISOString().slice(0, 10);
    const todayReadable = today.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });

    // Preload compact employee directory (cached 60s) so Kiki resolves names in 1 roundtrip instead of 2-3!
    const empDirectory = await this.getCachedEmployees().catch(() => []);
    const empRosterText =
      empDirectory.length > 0
        ? `\nACTIVE EMPLOYEES (use exact employeeId directly without calling search_employees unless unsure):\n` +
          empDirectory
            .map((e) => `- ${e.fullName}${e.department ? ` (${e.department})` : ""}: ${e.employeeId}`)
            .join("\n")
        : "";

    const systemInstruction = `You are Kiki, a fast, voice-first executive AI assistant built inside LII Performance Nexus.
Current user: ${actor.fullName || "User"} (Roles: ${(actor.roles || []).join(", ") || "Staff"}).
Today's date: ${todayIso} (${todayReadable}).${empRosterText}

Your capabilities (via tools):
1. Search active employees (search_employees — only needed if someone isn't in the list above)
2. Create & assign delegated tasks (create_delegation)
3. Assign checklists (assign_checklist)
4. Gather live task completion analytics — e.g. who completed tasks on time, on-time %, overdue tasks (get_task_completion_analytics)
5. Get live Costing & Estimation pipeline summary (get_costing_summary)
6. Navigate directly to any module in LII Nexus (navigate_to_module)

CRITICAL RULES:
- Be FAST, warm, and natural like a real human assistant (1–2 short sentences for voice replies).
- AUTOMATIC BILINGUAL LANGUAGE MATCHING: Understand natural English, Hindi (Devanagari), and Hinglish (e.g. "Lokesh ko kal ke liye high priority task assign kar do") effortlessly. Reply in the same natural language/style the user spoke in (warm conversational Hindi/Hinglish if they spoke Hindi/Hinglish, crisp natural English if they spoke English).
- ALWAYS OPEN THE RELEVANT MODULE automatically using navigate_to_module when the user asks to work on a module (delegation, checklist, costing, dashboard, task center, employees, etc.)!
- When the user wants to ADD / ASSIGN A DELEGATION (note: voice recognition may transcribe "delegate" as "dedicate" — treat "dedicate a task" as "delegate a task"):
  1. Match the person directly from ACTIVE EMPLOYEES above AND call navigate_to_module("delegation_add") in the SAME turn if missing fields. If multiple employees match a first name, ask which one.
  2. NEVER guess dueDate or priority! If missing **task title**, **due date**, or **priority** (low, medium, high, urgent), ask for all missing items in ONE brief question.
  3. Convert relative dates ("tomorrow", "next Monday") to YYYY-MM-DD using today (${todayIso}).
  4. Once you have assigneeEmployeeId, title, dueDate, and priority, immediately call create_delegation (this saves the task AND automatically opens List Delegation) and confirm briefly without asking extra follow-up questions!
- Same rule for ASSIGNING A CHECKLIST: open "checklist_list", ask for missing fields (assignee, taskName, plannedDate, frequency, priority) in ONE short question, then call assign_checklist.`;

    // Instant 0ms fast-path for simple "open <module>" navigation commands
    const latestUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content?.trim() || "";
    const lowerLatest = latestUserMsg.toLowerCase();
    if (/^(?:please\s+)?(?:open|go\s+to|show|navigate\s+to)\s+(.+)$/i.test(lowerLatest) && !/\b(assign|delegate|dedicate|add\s+task|create|to\s+[a-z]+)\b/i.test(lowerLatest)) {
      const quickNavMap: [RegExp, string][] = [
        [/iqc/i, "qms_iqc"],
        [/\bqms\b|quality/i, "qms"],
        [/delegation\s*list|list\s*delegation/i, "delegation_list"],
        [/add\s*delegation|new\s*delegation/i, "delegation_add"],
        [/delegation/i, "delegation_list"],
        [/my\s*checklist/i, "my_checklists"],
        [/checklist/i, "checklist_list"],
        [/task\s*center/i, "task_center"],
        [/\bfms\b/i, "fms"],
        [/sku\s*wise/i, "costing_sku_wise"],
        [/merchant\s*wise/i, "costing_merchant_folders"],
        [/costing\s*tracker/i, "costing_tracker"],
        [/quote\s*history/i, "buyer_quote_history"],
        [/costing\s*request/i, "costing_request_center"],
        [/new\s*costing/i, "new_costing_sheet"],
        [/costing/i, "costing_dashboard"],
        [/director/i, "directors_dashboard"],
        [/\bgm\b/i, "gm_dashboard"],
        [/hod/i, "hods_dashboard"],
        [/merchant.*dashboard/i, "merchants_dashboard"],
        [/manager.*dashboard/i, "managers_dashboard"],
        [/\bdpr\b/i, "dpr"],
        [/machine\s*shop|machine\s*efficiency/i, "machine_shop"],
        [/finishing/i, "finishing"],
        [/sales|\bcrm\b/i, "sales_crm"],
        [/material\s*inward/i, "material_inward"],
        [/meeting/i, "executive_meetings"],
        [/\bhr\b|human\s*resource/i, "hr"],
        [/maintenance/i, "maintenance"],
        [/performance\s*eval/i, "performance_evaluation"],
        [/report/i, "reports"],
        [/catalogue|catalog|sourcewiz/i, "product_catalogue"],
        [/resource\s*center/i, "resource_center"],
        [/employee/i, "employees"],
        [/user/i, "users"],
        [/permission/i, "permissions"],
        [/master\s*data/i, "master_data"],
        [/order/i, "orders_in_hand"],
        [/production/i, "production_progress"],
        [/dashboard|home/i, "dashboard"],
      ];
      for (const [rx, modKey] of quickNavMap) {
        if (rx.test(lowerLatest) && MODULE_ROUTES[modKey]) {
          const target = MODULE_ROUTES[modKey];
          return {
            reply: `Opening **${target.label}** now.`,
            spokenText: `Opening ${target.label}.`,
            actionsExecuted: [
              { tool: "navigate_to_module", title: `Opened ${target.label}`, details: target.path, success: true },
            ],
            navigateTo: target,
          };
        }
      }
    }

    // Build strictly alternating user/model contents starting with a user turn (Gemini requires this!)
    const rawTurns = messages.slice(-8).filter((m) => (m.content || "").trim().length > 0 && !m.content.startsWith("⚠️"));
    const contents: any[] = [];
    for (const m of rawTurns) {
      const role = m.role === "assistant" ? "model" : "user";
      if (contents.length === 0 && role !== "user") continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts[0].text += "\n" + m.content;
      } else {
        contents.push({ role, parts: [{ text: m.content }] });
      }
    }
    if (contents.length === 0 && latestUserMsg) {
      contents.push({ role: "user", parts: [{ text: latestUserMsg }] });
    }

    const actionsExecuted: JarvisActionResult[] = [];
    const navRef: { target: { path: string; label: string } | null } = { target: null };
    const candidateModels = Array.from(
      new Set([this.activeModel, "gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"])
    );

    const callGemini = async () => {
      let lastErr = "Gemini API request failed.";
      for (const model of candidateModels) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            tools: GEMINI_TOOLS,
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 256,
            },
          }),
        });

        if (response.ok) {
          this.activeModel = model;
          return await response.json();
        }

        const errBody = await response.text();
        let friendlyErr = `Gemini API error (${response.status})`;
        try {
          const parsed = JSON.parse(errBody);
          friendlyErr = parsed?.error?.message || friendlyErr;
        } catch {}
        lastErr = friendlyErr;

        // Retry next fallback model only if this model is unavailable / deprecated / not found
        const isModelUnavailable =
          response.status === 404 ||
          /no longer available|not found|is not supported/i.test(friendlyErr);
        if (!isModelUnavailable) {
          throw new Error(friendlyErr);
        }
      }
      throw new Error(lastErr);
    };

    for (let round = 0; round < 5; round++) {
      const data: any = await callGemini();
      const candidate = data?.candidates?.[0];
      const parts: any[] = candidate?.content?.parts || [];

      const functionCalls = parts.filter((p) => p.functionCall);

      if (functionCalls.length > 0) {
        // Append model's functionCall turn
        contents.push({ role: "model", parts });

        // Execute all tool calls in parallel for minimum latency
        const responseParts = await Promise.all(
          functionCalls.map(async (fcPart) => {
            const { name, args } = fcPart.functionCall;
            const toolResult = await this.executeTool(name, args || {}, actor, actionsExecuted, navRef);
            return {
              functionResponse: {
                name,
                response: { result: toolResult },
              },
            };
          })
        );
        contents.push({ role: "user", parts: responseParts });
        continue;
      }

      const replyText =
        parts
          .map((p) => p.text || "")
          .join("\n")
          .trim() || "Done! How else can I assist you?";

      return {
        reply: replyText,
        spokenText: this.stripForSpeech(replyText),
        actionsExecuted,
        navigateTo: navRef.target,
      };
    }

    return {
      reply: "I completed the requested steps. Let me know what you'd like to do next!",
      spokenText: "I completed the requested steps. Let me know what you would like to do next.",
      actionsExecuted,
      navigateTo: navRef.target,
    };
  }
}
