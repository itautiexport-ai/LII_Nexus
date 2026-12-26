import { getChecklistHolidays, isChecklistNonWorkingDay } from "../../../../shared/services/ChecklistCalendar";
import { v4 as uuidv4 } from "uuid";
import { StandaloneChecklist } from "../../domain/entities/StandaloneChecklist";
import { CreateStandaloneChecklistDto } from "../dto/checklist.dto";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { NotificationService } from "../../../notifications/application/services/NotificationService";
import { MySqlNotificationRepository } from "../../../notifications/infrastructure/repositories/MySqlNotificationRepository";

const notificationService = new NotificationService(new MySqlNotificationRepository());

export class StandaloneChecklistService {
  async createChecklist(
    dto: CreateStandaloneChecklistDto,
    assignedBy: string
  ): Promise<StandaloneChecklist> {
    const id = uuidv4();
    const now = new Date();

    const plannedDateObj = parseUtcDateTime(dto.plannedDate);
    if (!plannedDateObj) {
      throw new Error("Invalid planned date");
    }
    const plannedDateDb = toMySqlUtcDateTime(plannedDateObj);

    const checklist: StandaloneChecklist = {
      id,
      assignedBy,
      taskName: dto.taskName,
      assignTo: dto.assignTo,
      plannedDate: plannedDateObj,
      priority: dto.priority,
      makeAttachmentMandatory: dto.makeAttachmentMandatory,
      makeNoteMandatory: dto.makeNoteMandatory,
      mode: dto.mode,
      frequency: dto.frequency,
      remindBeforeDays: dto.remindBeforeDays,
      skipOnHolidays: true,
      createdAt: now,
      updatedAt: now,
    };

    await pool.query(
      `INSERT INTO standalone_checklists (
        id, assigned_by, task_name, assign_to, planned_date, priority,
        make_attachment_mandatory, make_note_mandatory, mode, frequency,
        remind_before_days, skip_on_holidays, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        checklist.id,
        checklist.assignedBy,
        checklist.taskName,
        checklist.assignTo,
        plannedDateDb,
        checklist.priority,
        checklist.makeAttachmentMandatory,
        checklist.makeNoteMandatory,
        checklist.mode,
        checklist.frequency,
        checklist.remindBeforeDays,
        checklist.skipOnHolidays,
        checklist.createdAt,
        checklist.updatedAt,
      ]
    );

    // Send pipeline notification to assigned user
    try {
      const [empRows] = await pool.query<any[]>("SELECT user_id FROM employees WHERE id = ?", [dto.assignTo]);
      const targetUserId = empRows[0]?.user_id || dto.assignTo;
      const holidays = await getChecklistHolidays([dto.assignTo, targetUserId]);
      // Do not announce a task for a date that is skipped by the calendar.
      if (isChecklistNonWorkingDay(plannedDateObj, holidays)) return checklist;
      const effectivePlannedDate = new Date(plannedDateObj);

      const formattedDate = effectivePlannedDate.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });

      await notificationService.notify({
        type: "checklist.pipeline" as any,
        module: "office_performance" as any,
        assignedUserId: targetUserId,
        createdBy: assignedBy,
        title: `Checklist Pipeline: ${dto.taskName}`,
        description: `Apka task pipeline me hai jo ${formattedDate} ko aane wala hai`,
        dueDate: effectivePlannedDate.toISOString(),
        priority: (dto.priority.toLowerCase() === "high" ? "high" : dto.priority.toLowerCase() === "medium" ? "medium" : "low") as any,
      });
    } catch (e) {
      console.error("Failed to trigger checklist pipeline notification:", e);
    }

    return checklist;
  }

  async getAllChecklists(userId?: string, isAdmin?: boolean): Promise<any[]> {
    let whereClause = "WHERE c.deleted_at IS NULL";
    const queryParams: any[] = [];

    if (!isAdmin && userId) {
      const [empRows] = await pool.query<any[]>(
        "SELECT id FROM employees WHERE user_id = ? AND deleted_at IS NULL",
        [userId]
      );
      const employeeId = empRows[0]?.id;
      whereClause += " AND (c.assign_to = ? OR c.assigned_by = ? OR c.assign_to = ? OR c.assigned_by = ?)";
      queryParams.push(employeeId || userId, employeeId || userId, userId, userId);
    }

    const [rows] = await pool.query<any[]>(
      `SELECT c.*,
        COALESCE(u1.full_name, e1.full_name) as assigner_name,
        COALESCE(u2.full_name, e2.full_name) as assignee_name
       FROM standalone_checklists c
       LEFT JOIN employees e1 ON e1.id = c.assigned_by OR (e1.user_id = c.assigned_by AND e1.deleted_at IS NULL)
       LEFT JOIN users u1 ON u1.id = COALESCE(e1.user_id, c.assigned_by)
       LEFT JOIN employees e2 ON e2.id = c.assign_to OR (e2.user_id = c.assign_to AND e2.deleted_at IS NULL)
       LEFT JOIN users u2 ON u2.id = COALESCE(e2.user_id, c.assign_to)
       ${whereClause}
       ORDER BY c.created_at DESC`,
      queryParams
    );
    return rows.map((row: any) => ({
      id: row.id,
      assignedBy: row.assigned_by,
      assignBy: row.assigned_by,
      assignTo: row.assign_to,
      taskName: row.task_name,
      plannedDate: row.planned_date,
      priority: row.priority,
      makeAttachmentMandatory: !!row.make_attachment_mandatory,
      makeNoteMandatory: !!row.make_note_mandatory,
      mode: row.mode,
      frequency: row.frequency,
      remindBeforeDays: row.remind_before_days,
      skipOnHolidays: true,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      assigner_name: row.assigner_name,
      assignee_name: row.assignee_name,
    }));
  }

  async updateChecklist(id: string, dto: Partial<CreateStandaloneChecklistDto>): Promise<void> {
    const fields: string[] = [];
    const values: any[] = [];

    if (dto.taskName !== undefined) { fields.push("task_name = ?"); values.push(dto.taskName); }
    if (dto.assignTo !== undefined) { fields.push("assign_to = ?"); values.push(dto.assignTo); }
    if (dto.plannedDate !== undefined) {
      const plannedDate = parseUtcDateTime(dto.plannedDate);
      if (!plannedDate) throw new Error("Invalid planned date");
      fields.push("planned_date = ?");
      values.push(toMySqlUtcDateTime(plannedDate));
    }
    if (dto.priority !== undefined) { fields.push("priority = ?"); values.push(dto.priority); }
    if (dto.mode !== undefined) { fields.push("mode = ?"); values.push(dto.mode); }
    if (dto.frequency !== undefined) { fields.push("frequency = ?"); values.push(dto.frequency); }
    if (dto.makeAttachmentMandatory !== undefined) { fields.push("make_attachment_mandatory = ?"); values.push(dto.makeAttachmentMandatory); }
    if (dto.makeNoteMandatory !== undefined) { fields.push("make_note_mandatory = ?"); values.push(dto.makeNoteMandatory); }
    if (dto.remindBeforeDays !== undefined) { fields.push("remind_before_days = ?"); values.push(dto.remindBeforeDays); }
    fields.push("skip_on_holidays = ?"); values.push(true);

    if (fields.length === 0) return;

    fields.push("updated_at = UTC_TIMESTAMP()");
    values.push(id);

    await pool.query(
      `UPDATE standalone_checklists SET ${fields.join(", ")} WHERE id = ? AND deleted_at IS NULL`,
      values
    );
  }

  async deleteChecklist(id: string): Promise<void> {
    await pool.query(
      "UPDATE standalone_checklists SET deleted_at = UTC_TIMESTAMP() WHERE id = ?",
      [id]
    );

    // Dismiss any notifications associated with this checklist
    try {
      await pool.query(
        `UPDATE notifications SET status = 'dismissed' WHERE reference_id = ? OR (module = 'office' AND description LIKE ?)`,
        [id, `%${id}%`]
      );
    } catch (e) {
      console.error("Failed to dismiss notifications for deleted checklist:", e);
    }
  }

  async completeChecklist(
    id: string,
    userId: string,
    notes?: string,
    attachmentUrl?: string,
    occurrenceDate?: string
  ): Promise<void> {
    // 1. Fetch employee ID from user ID (handling both employee UUID and user UUID)
    const [empRows] = await pool.query<any[]>(
      "SELECT id, user_id FROM employees WHERE (user_id = ? OR id = ?) AND deleted_at IS NULL",
      [userId, userId]
    );
    const employeeId = empRows[0]?.id || userId;

    // 2. Verify checklist exists
    const [chkRows] = await pool.query<any[]>(
      "SELECT * FROM standalone_checklists WHERE id = ? AND deleted_at IS NULL",
      [id]
    );
    const checklist = chkRows[0];
    if (!checklist) {
      throw new Error("Checklist not found.");
    }

    const freq = (checklist.frequency || "one-time").toLowerCase().trim();
    const isRecurring = freq !== "one-time" && freq !== "once" && freq !== "single";
    const targetOccDate = occurrenceDate || (isRecurring ? getIstDateStr(new Date()) : getIstDateStr(checklist.planned_date));

    // 3. Log the completion with occurrence_date
    const completionId = uuidv4();
    await pool.query(
      `INSERT INTO standalone_checklist_completions (
        id, checklist_id, occurrence_date, completed_at, completed_by, notes, attachment_url
      ) VALUES (?, ?, ?, UTC_TIMESTAMP(), ?, ?, ?)`,
      [completionId, id, targetOccDate, employeeId, notes || null, attachmentUrl || null]
    );
  }

  async getDashboardData(userId: string): Promise<any> {
    // Fetch employee (cross-referencing user UUID and employee UUID, matching TaskCenterService)
    const [empRows] = await pool.query<any[]>(
      "SELECT id, user_id FROM employees WHERE (user_id = ? OR id = ?) AND deleted_at IS NULL",
      [userId, userId]
    );
    const employeeId = empRows[0]?.id || userId;
    const linkedUserId = empRows[0]?.user_id || userId;
    const myIds = Array.from(new Set([userId, employeeId, linkedUserId].filter(Boolean)));

    if (!empRows.length && !userId) {
      return {
        metrics: { pendingCount: 0, completedToday: 0, totalCompleted: 0 },
        active: [],
        pipeline: [],
        history: [],
      };
    }

    // Fetch all active checklists assigned to this employee / user
    const [rows] = await pool.query<any[]>(
      `SELECT c.*,
        e1.full_name as assigner_name
       FROM standalone_checklists c
       LEFT JOIN employees e1 ON e1.id = c.assigned_by
       WHERE c.assign_to IN (?) AND c.deleted_at IS NULL
       ORDER BY c.created_at DESC`,
      [myIds]
    );

    // Fetch completions to map completed occurrences
    const [compRows] = await pool.query<any[]>(
      `SELECT c.checklist_id, c.occurrence_date, c.completed_at
       FROM standalone_checklist_completions c
       JOIN standalone_checklists sc ON sc.id = c.checklist_id
       WHERE c.completed_by IN (?) AND sc.deleted_at IS NULL`,
      [myIds]
    );

    const completionsSet = new Set<string>();
    const completedChecklistIds = new Set<string>();
    for (const comp of compRows) {
      completedChecklistIds.add(comp.checklist_id);
      const occStr = comp.occurrence_date
        ? (typeof comp.occurrence_date === "string"
            ? comp.occurrence_date.slice(0, 10)
            : getIstDateStr(comp.occurrence_date))
        : getIstDateStr(comp.completed_at);
      completionsSet.add(`${comp.checklist_id}_${occStr}`);
    }

    const holidayDatesSet = await getChecklistHolidays(myIds);
    const isHolidayOrSunday = (date: Date) => isChecklistNonWorkingDay(date, holidayDatesSet);

    const now = new Date();
    const todayDateStr = getIstDateStr(now);
    const startOfTodayIst = getStartOfTodayIst(now);

    const activeList: any[] = [];
    const pipelineList: any[] = [];

    for (const row of rows) {
      const freq = (row.frequency || "one-time").toLowerCase().trim();
      const isOneTime = freq === "one-time" || freq === "once" || freq === "single";
      const skipHolidays = true;

      const firstPlannedDate = parseUtcDateTime(row.planned_date);
      if (!firstPlannedDate) continue;
      let curr = firstPlannedDate;

      const occurrences: Date[] = [];

      if (isOneTime) {
        if (!skipHolidays || !isHolidayOrSunday(curr)) {
          occurrences.push(new Date(curr));
        }
      } else {
        let count = 0;
        while (count < 365) {
          count++;
          if (!skipHolidays || !isHolidayOrSunday(curr)) {
            occurrences.push(new Date(curr));
          }

          if (curr > now) {
            const diffTime = curr.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            // Collect pipeline occurrences up to 7 days in advance
            if (diffDays >= 7) {
              break;
            }
          }

          curr = getNextOccurrenceDate(curr, freq);
        }
      }

      for (const occDate of occurrences) {
        // Enforce holiday/Sunday skipping
        if (skipHolidays && isHolidayOrSunday(occDate)) {
          continue;
        }

        const dateStr = getIstDateStr(occDate);

        const compKey = `${row.id}_${dateStr}`;
        const isCompleted = isOneTime
          ? completedChecklistIds.has(row.id)
          : completionsSet.has(compKey);

        if (!isCompleted) {
          const item = {
            id: row.id,
            occurrenceDate: dateStr,
            assignedBy: row.assigned_by,
            assignBy: row.assigned_by,
            assignTo: row.assign_to,
            taskName: row.task_name,
            plannedDate: occDate.toISOString(),
            priority: row.priority,
            makeAttachmentMandatory: !!row.make_attachment_mandatory,
            makeNoteMandatory: !!row.make_note_mandatory,
            mode: row.mode,
            frequency: row.frequency,
            remindBeforeDays: row.remind_before_days,
            skipOnHolidays: true,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            assigner_name: row.assigner_name,
            isOverdue: occDate < startOfTodayIst,
          };

          if (now >= occDate) {
            if (!isHolidayOrSunday(now)) activeList.push(item);
          } else {
            const diffTime = occDate.getTime() - now.getTime();
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (diffDays <= 7) {
              pipelineList.push(item);
            }
          }
        }
      }
    }

    // Counts
    const [todayRows] = await pool.query<any[]>(
      `SELECT COUNT(*) as count
       FROM standalone_checklist_completions c
       JOIN standalone_checklists sc ON sc.id = c.checklist_id
       WHERE c.completed_by IN (?)
         AND sc.deleted_at IS NULL
         AND (c.occurrence_date = ? OR (c.occurrence_date IS NULL AND c.completed_at >= ?))`,
      [myIds, todayDateStr, `${todayDateStr} 00:00:00`]
    );
    const completedToday = todayRows[0]?.count || 0;

    const [totalRows] = await pool.query<any[]>(
      `SELECT COUNT(*) as count
       FROM standalone_checklist_completions c
       JOIN standalone_checklists sc ON sc.id = c.checklist_id
       WHERE c.completed_by IN (?)
         AND sc.deleted_at IS NULL`,
      [myIds]
    );
    const totalCompleted = totalRows[0]?.count || 0;

    // History
    const [historyRows] = await pool.query<any[]>(
      `SELECT comp.*, chk.task_name, chk.priority, chk.frequency
       FROM standalone_checklist_completions comp
       JOIN standalone_checklists chk ON chk.id = comp.checklist_id
       WHERE comp.completed_by IN (?)
         AND chk.deleted_at IS NULL
       ORDER BY comp.completed_at DESC
       LIMIT 10`,
      [myIds]
    );

    const history = historyRows.map((row: any) => ({
      id: row.id,
      checklistId: row.checklist_id,
      occurrenceDate: row.occurrence_date ? getIstDateStr(row.occurrence_date) : null,
      completedAt: row.completed_at,
      notes: row.notes,
      attachmentUrl: row.attachment_url,
      taskName: row.task_name,
      priority: row.priority,
      frequency: row.frequency,
    }));

    return {
      metrics: {
        pendingCount: activeList.length,
        completedToday,
        totalCompleted,
      },
      active: activeList,
      pipeline: pipelineList,
      history,
    };
  }

  async getTeamSummary(): Promise<
    Array<{
      userId: string;
      employeeId: string;
      fullName: string;
      email: string | null;
      pendingCount: number;
      overdueCount: number;
      completedToday: number;
      pendingItems: Array<{
        id: string;
        taskName: string;
        occurrenceDate: string;
        plannedDate: string;
        priority: string;
        isOverdue: boolean;
        frequency: string;
        assignerName?: string;
      }>;
    }>
  > {
    const [empRows] = await pool.query<any[]>(
      `SELECT DISTINCT e.id AS employeeId, e.user_id AS userId, e.full_name AS fullName, u.email AS email
       FROM employees e
       INNER JOIN standalone_checklists sc ON sc.assign_to IN (e.id, e.user_id) AND sc.deleted_at IS NULL
       LEFT JOIN users u ON u.id = e.user_id
       WHERE e.deleted_at IS NULL AND e.user_id IS NOT NULL
       ORDER BY e.full_name ASC`
    );

    const results = await Promise.all(
      (empRows || []).map(async (emp) => {
        const dash = await this.getDashboardData(String(emp.userId));
        const active: any[] = Array.isArray(dash?.active) ? dash.active : [];
        const overdueCount = active.filter((it) => Boolean(it?.isOverdue)).length;
        return {
          userId: String(emp.userId),
          employeeId: String(emp.employeeId),
          fullName: String(emp.fullName || emp.email || "Unknown User"),
          email: emp.email ? String(emp.email) : null,
          pendingCount: active.length,
          overdueCount,
          completedToday: Number(dash?.metrics?.completedToday || 0),
          pendingItems: active.map((it) => ({
            id: String(it.id),
            taskName: String(it.taskName || "Checklist Task"),
            occurrenceDate: String(it.occurrenceDate || ""),
            plannedDate: String(it.plannedDate || ""),
            priority: String(it.priority || "Medium"),
            isOverdue: Boolean(it.isOverdue),
            frequency: String(it.frequency || "One-time"),
            assignerName: it.assigner_name ? String(it.assigner_name) : undefined,
          })),
        };
      })
    );

    return results;
  }
}

function getIstDateStr(d: Date | string): string {
  if (!d) return "";
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())) return d.trim();
  const parsed = typeof d === "string" ? parseUtcDateTime(d) : d;
  if (!parsed) return typeof d === "string" ? d.slice(0, 10) : "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
}

function parseUtcDateTime(value: Date | string): Date | null {
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const raw = value.trim();
  if (!raw) return null;
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
    ? raw
    : `${raw.includes("T") ? raw : raw.replace(" ", "T")}Z`;
  const parsed = new Date(normalized);
  return isNaN(parsed.getTime()) ? null : parsed;
}

function toMySqlUtcDateTime(value: Date): string {
  return value.toISOString().slice(0, 19).replace("T", " ");
}

function getIstDateTimeParts(value: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function getStartOfTodayIst(now: Date): Date {
  const todayStr = getIstDateStr(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  // 00:00:00 Asia/Kolkata is 18:30:00 UTC of previous day
  return new Date(Date.UTC(y, m - 1, d - 1, 18, 30, 0, 0));
}

function getNextOccurrenceDate(current: Date, frequency: string): Date {
  const parts = getIstDateTimeParts(current);
  const freq = (frequency || "").toLowerCase().trim();

  // Perform calendar recurrence in IST, preserving the originally selected
  // Indian time of day, then convert that wall-clock value back to UTC.
  const nextIstCalendar = new Date(Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  ));

  if (freq === "daily") {
    nextIstCalendar.setUTCDate(nextIstCalendar.getUTCDate() + 1);
  } else if (freq === "alternate") {
    nextIstCalendar.setUTCDate(nextIstCalendar.getUTCDate() + 2);
  } else if (freq === "weekly") {
    nextIstCalendar.setUTCDate(nextIstCalendar.getUTCDate() + 7);
  } else if (freq === "fortnightly" || freq === "biweekly" || freq === "bi-weekly") {
    nextIstCalendar.setUTCDate(nextIstCalendar.getUTCDate() + 14);
  } else if (freq === "monthly") {
    nextIstCalendar.setUTCMonth(nextIstCalendar.getUTCMonth() + 1);
  } else if (freq === "quarterly") {
    nextIstCalendar.setUTCMonth(nextIstCalendar.getUTCMonth() + 3);
  } else if (freq === "half-yearly" || freq === "half_yearly" || freq === "half yearly" || freq === "bi-annually") {
    nextIstCalendar.setUTCMonth(nextIstCalendar.getUTCMonth() + 6);
  } else if (freq === "yearly" || freq === "annually") {
    nextIstCalendar.setUTCFullYear(nextIstCalendar.getUTCFullYear() + 1);
  } else {
    nextIstCalendar.setUTCDate(nextIstCalendar.getUTCDate() + 1);
  }

  return new Date(nextIstCalendar.getTime() - 330 * 60 * 1000);
}
