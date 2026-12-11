import { creatorTaskOwner } from "../../../fms/application/services/FmsTaskOwnerService";
import { officeEmDueDate, officeEmDeadline, officeEmOnTime } from "./OfficeEmTimeliness";
import { buildFmsDeadlines } from "./OfficeEmFmsDeadlines";
import { pool } from "../../../../infrastructure/database/mysql/connection";

import { buildChecklistOccurrences, istDay, officeEmPeriod, utcDate } from "./OfficeEmChecklistTasks";

export interface OfficeEmTaskDetail {
  id: string;
  name: string;
  priority: string;
  baseStatus: string;
  dueDate: string;
  completedAt: string | null;
  isNotApplicable?: boolean;
  isOnTime?: boolean;
}

export interface OfficeEmModuleScore {
  isActive: boolean;
  totalDuePoints: number;
  completedPoints: number;
  onTimePoints: number;
  completionPercent: number;
  onTimePercent: number;
  completionGap: number;
  timelinessGap: number;
  gapScore: number;
  standardWeight: number;
  normalizedWeight: number;
  tasks: OfficeEmTaskDetail[];
}

export interface OfficeEmReport {
  employeeId: string;
  employeeName: string;
  periodType: string;
  periodStart: string;
  periodEnd: string;
  isEvaluationPending: boolean;
  pendingMessage: string;
  hodScore: number | null;
  hrScore: number | null;
  hodWeight: number;
  hrWeight: number;
  modules: {
    fms: OfficeEmModuleScore;
    checklist: OfficeEmModuleScore;
    delegation: OfficeEmModuleScore;
  };
  averageTaskGapScore?: number | null;
  finalGapScore: number | null;
  adjustedGapScore6040?: number | null;
  taskGapScore6040?: number | null;
}

function getPriorityPoints(priority: string | null): number {
  if (!priority) return 2;
  const p = priority.toLowerCase();
  if (p === "low") return 1;
  if (p === "medium") return 2;
  if (p === "high") return 3;
  if (p === "extremely high" || p === "urgent" || p === "critical") return 4;
  return 2;
}

// Helpers for preceding weeks calculation
function getPrecedingWeeks(weekString: string, count: number): string[] {
  const parts = weekString.split("-W");
  const year = parseInt(parts[0], 10);
  const week = parseInt(parts[1], 10);

  const result: string[] = [];
  let currentYear = year;
  let currentWeek = week;

  for (let i = 0; i < count; i++) {
    result.push(`${currentYear}-W${currentWeek.toString().padStart(2, "0")}`);
    currentWeek--;
    if (currentWeek <= 0) {
      currentYear--;
      currentWeek = getWeeksInYear(currentYear);
    }
  }
  return result;
}

function getWeeksInYear(year: number): number {
  const d = new Date(year, 11, 28);
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() - dayNum + 4);
  const yearStart = new Date(d.getFullYear(), 0, 1);
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return weekNo;
}

async function ensureDeletedPeriodsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS deleted_office_em_periods (
      id VARCHAR(36) PRIMARY KEY,
      employee_id VARCHAR(36) NOT NULL,
      period VARCHAR(50) NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_emp_period (employee_id, period)
    )
  `);
}

export class OfficeEmService {
  async generateGapScoreReport(userId: string, period: string = "monthly"): Promise<OfficeEmReport> {

    const [[user]] = await pool.query<any[]>("SELECT * FROM users WHERE id = ?", [userId]);
    if (!user) throw new Error("User not found");

    const [[emp]] = await pool.query<any[]>("SELECT id, user_id FROM employees WHERE (user_id = ? OR id = ?)", [userId, userId]);
    const empId = emp ? emp.id : userId;
    const linkedUserId = emp ? emp.user_id : userId;
    const myIds = Array.from(new Set([userId, empId, linkedUserId].filter(Boolean)));
    const employeeName = user.full_name;

    const { startDate, endDate, startLabel, endLabel } = officeEmPeriod(period);
    const startStr = startDate.toISOString().slice(0, 19).replace('T', ' ');
    const endStr = endDate.toISOString().slice(0, 19).replace('T', ' ');

    const evaluateModule = (tasks: any[], standardWeight: number): OfficeEmModuleScore => {
      let totalDuePoints = 0;
      let completedPoints = 0;
      let onTimePoints = 0;

      const deduplicatedTasks = new Map<string, any>();
      tasks.forEach(t => {
        if (!t || !t.id) return;
        if (!deduplicatedTasks.has(t.id)) {
          deduplicatedTasks.set(t.id, t);
        }
      });
      const uniqueTasks = Array.from(deduplicatedTasks.values());

      uniqueTasks.forEach(t => {
        const points = getPriorityPoints(t.priority);
        const isCompleted = Boolean(
          t.base_status === "completed" ||
          t.base_status === "verified" ||
          t.base_status === "Skipped" ||
          t.completed_at != null
        );

        if (isCompleted) {
          t.base_status = "completed";
          completedPoints += points;
          totalDuePoints += points;

          if (officeEmOnTime(t)) onTimePoints += points;
        } else {
          t.base_status = (t.base_status === "running" || (t.base_status === "Under Process" || t.base_status === "In Progress")) ? "running" : "pending";
          const dueTime = officeEmDeadline(t.due_date).getTime();
          if (dueTime <= endDate.getTime()) {
            totalDuePoints += points;
          }
        }
      });

      // A module is active ONLY if it has tasks allotted (due points > 0)
      const isActive = totalDuePoints > 0;

      // When no tasks are allotted:
      // The module is N/A - not poor performance! Gaps are 0, gapScore is 0.
      let completionPercent = 0;
      let onTimePercent = 0;
      let completionGap = 0;
      let timelinessGap = 0;
      let gapScore = 0;

      if (isActive) {
        completionPercent = (completedPoints / totalDuePoints) * 100;
        onTimePercent = completedPoints > 0 ? (onTimePoints / completedPoints) * 100 : 0;
        completionGap = 100 - completionPercent;
        timelinessGap = 100 - onTimePercent;
        gapScore = -1 * ((completionGap * 0.6) + (timelinessGap * 0.4));
      }

      const mappedTasks: OfficeEmTaskDetail[] = uniqueTasks.map(t => ({
        id: t.id,
        name: t.name || t.title || "Unnamed Task",
        priority: t.priority,
        baseStatus: t.base_status,
        dueDate: officeEmDueDate(t.due_date).toISOString(),
        completedAt: t.completed_at ? utcDate(t.completed_at).toISOString() : null,
        isNotApplicable: !!t.isNotApplicable,
        isOnTime: t.base_status === "completed" ? officeEmOnTime(t) : false
      }));

      return {
        isActive,
        totalDuePoints,
        completedPoints,
        onTimePoints,
        completionPercent,
        onTimePercent,
        completionGap,
        timelinessGap,
        gapScore,
        standardWeight,
        normalizedWeight: 0, // Will be set later
        tasks: mappedTasks
      };
    };

    // Fetch configurable weights
    const [weightRows] = await pool.query<any[]>("SELECT * FROM module_weights LIMIT 1");
    const weights = weightRows[0] || {
      fms_weight: 50,
      checklist_weight: 20,
      delegation_weight: 10,
      hod_weight: 10,
      hr_weight: 10
    };
    const fmsWeightVal = parseFloat(weights.fms_weight ?? 50);
    const checklistWeightVal = parseFloat(weights.checklist_weight ?? 20);
    const delegationWeightVal = parseFloat(weights.delegation_weight ?? 10);
    const hodWeightVal = parseFloat(weights.hod_weight ?? 10);
    const hrWeightVal = parseFloat(weights.hr_weight ?? 10);

    // 1. Delegation
    const [delTasks] = await pool.query<any[]>(
      `SELECT id, title as name, priority, due_date, base_status, completed_at
       FROM delegated_tasks
       WHERE assigned_to IN (?) AND deleted_at IS NULL
         AND (
           (due_date >= ? AND due_date <= ?)
           OR (completed_at >= ? AND completed_at <= ?)
           OR (base_status IN ('pending', 'running') AND due_date <= ?)
         )`,
      [myIds, startStr, endStr, startStr, endStr, endStr]
    );
    const delegationScore = evaluateModule(delTasks, delegationWeightVal);

    // 2. Checklist: one task per assigned checklist + IST scheduled day.
    const [templates] = await pool.query<any[]>(
      `SELECT id, task_name, priority, frequency, planned_date, skip_on_holidays
       FROM standalone_checklists WHERE assign_to IN (?) AND deleted_at IS NULL`, [myIds]
    );
    const [completions] = await pool.query<any[]>(
      `SELECT c.checklist_id, c.occurrence_date, c.completed_at
       FROM standalone_checklist_completions c
       JOIN standalone_checklists sc ON sc.id = c.checklist_id
       WHERE sc.assign_to IN (?) AND sc.deleted_at IS NULL AND c.completed_by IN (?)`,
      [myIds, myIds]
    );
    const [legacy] = await pool.query<any[]>(
      `SELECT sc.id AS checklist_id, ci.period_end AS due_date,
              IF(cii.is_checked=1, cii.checked_at, NULL) AS completed_at
       FROM checklist_instances ci
       JOIN standalone_checklists sc ON ci.template_id = sc.id
       JOIN checklist_instance_items cii ON ci.id = cii.instance_id
       WHERE ci.employee_id IN (?) AND sc.assign_to IN (?) AND sc.deleted_at IS NULL
         AND ci.period_end >= ? AND ci.period_end <= ?`,
      [myIds, myIds, startStr, endStr]
    );
    const [holidayRows] = await pool.query<any[]>(
      `SELECT DISTINCT record_date FROM attendance_entries
       WHERE (employee_id IN (?) OR employee_id IS NULL) AND status = 'Holiday'`, [myIds]
    );
    const holidays = new Set<string>(holidayRows.filter(h => h.record_date).map(h => istDay(h.record_date)));
    const checklistScore = evaluateModule(
      buildChecklistOccurrences(templates, completions, legacy, holidays, startDate, endDate),
      checklistWeightVal
    );

    // 3. FMS (Combine Flowchart Tasks and FMS Instance Steps)
    const [fmsTasks] = await pool.query<any[]>(
      `SELECT ft.id, ws.name, 'medium' as priority, ft.due_date, ft.base_status, ft.completed_at
       FROM flowchart_tasks ft
       JOIN workflow_stages ws ON ft.stage_id = ws.id
       WHERE ft.assigned_to IN (?)
         AND (
           (ft.due_date >= ? AND ft.due_date <= ?)
           OR ft.base_status IN ('pending', 'running')
           OR (ft.completed_at >= ? AND ft.completed_at <= ?)
         )`,
      [myIds, startStr, endStr, startStr, endStr]
    );

    const [fmsInstanceSteps] = await pool.query<any[]>(
      `SELECT fis.id, fs.step_name as name, fis.status as base_status,
              fis.completed_at, fis.created_at, fis.instance_id, fs.doer_employee_ids, fi.creator_id, fi.task_owner_id, fis.completed_by,
              fs.timeline_hours, fs.timeline_unit
       FROM fms_instance_steps fis
       JOIN fms_instances fi ON fis.instance_id = fi.id
       JOIN fms_steps fs ON fis.fms_step_id = fs.id
       WHERE (
         ((fis.completed_by IN (?) OR fis.status IN ('Completed', 'Skipped')) AND fis.completed_at >= ? AND fis.completed_at <= ?)
         OR (fi.status = 'In Progress' AND fis.status IN ('Under Process', 'In Progress'))
       )`,
      [myIds, startStr, endStr]
    );

    // Use the same dependency-based deadline shown in the FMS grid. A successor's
    // allotted time begins at its predecessor's actual completion, not creation.
    const instanceIds = [...new Set(fmsInstanceSteps.map(row => row.instance_id))];
    const [scheduleRows] = instanceIds.length ? await pool.query<any[]>(
      `SELECT fi.id AS instance_id, fi.created_at AS instance_created_at,
              fs.id AS step_id, fs.sequence_order, fs.is_sequential,
              fs.depends_on_step_ids, fs.timeline_hours, fs.timeline_unit,
              fis.status, fis.completed_at, fis.id AS instance_step_id
       FROM fms_instances fi
       JOIN fms_steps fs ON fs.fms_id = fi.fms_manager_id
       LEFT JOIN fms_instance_steps fis ON fis.instance_id = fi.id AND fis.fms_step_id = fs.id
       WHERE fi.id IN (?) ORDER BY fi.id, fs.sequence_order`, [instanceIds]
    ) : [[]];
    const fmsDeadlines = buildFmsDeadlines(scheduleRows);

    const mappedFmsInstanceSteps = fmsInstanceSteps.filter(fis => {
      let doers: any[] = [];
      try {
        doers = typeof fis.doer_employee_ids === 'string' ? JSON.parse(fis.doer_employee_ids) : fis.doer_employee_ids;
      } catch (_e) {
        /* ignore JSON parse error */
      }
      if (!Array.isArray(doers)) doers = [];

      const isDoer = myIds.some(id => doers.includes(id));
      const isCreator = myIds.includes(creatorTaskOwner(fis.creator_id, fis.task_owner_id, fis.base_status, fis.completed_by) || "");
      const isCompletedBy = myIds.includes(fis.completed_by);

      if (isCompletedBy) return true;
      if (doers.length === 0 && isCreator) return true;
      return isDoer;
    }).map(fis => {
      let base_status = "pending";
      if (fis.base_status === "Completed" || fis.base_status === "Skipped" || fis.completed_at !== null) {
        base_status = "completed";
      } else if ((fis.base_status === "Under Process" || fis.base_status === "In Progress")) {
        base_status = "running";
      }

      const due = fmsDeadlines.get(fis.id);
      if (!due) throw new Error("Office EM: missing FMS deadline for " + fis.id);

      return {
        id: fis.id,
        name: fis.name || "FMS Step",
        priority: "medium",
        due_date: due,
        base_status,
        completed_at: fis.completed_at,
        isNotApplicable: fis.base_status === "Skipped"
      };
    });

    const combinedFmsTasks = [
      ...fmsTasks,
      ...mappedFmsInstanceSteps
    ];
    const fmsScore = evaluateModule(combinedFmsTasks, fmsWeightVal);

    // 4. Fetch HOD and HR Evaluations
    const d = new Date(endLabel + "T00:00:00Z");
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    const weekString = `${d.getUTCFullYear()}-W${weekNo.toString().padStart(2, '0')}`;

    let hodRows: any[] = [];
    let hrRows: any[] = [];

    if (/^\d{4}-W\d{2}$/.test(period) || period === 'weekly') {
      const targetWeek = /^\d{4}-W\d{2}$/.test(period) ? period : weekString;
      [hodRows] = await pool.query<any[]>(
        `SELECT score FROM hod_evaluations WHERE employee_id = ? AND evaluation_period = ?`,
        [empId, targetWeek]
      );
      [hrRows] = await pool.query<any[]>(
        `SELECT score, attendance_percentage FROM hr_evaluations WHERE employee_id = ? AND evaluation_period = ?`,
        [empId, targetWeek]
      );
    } else {
      [hodRows] = await pool.query<any[]>(
        `SELECT score FROM hod_evaluations WHERE employee_id = ? AND created_at >= ? AND created_at <= ?`,
        [empId, startStr, endStr]
      );
      [hrRows] = await pool.query<any[]>(
        `SELECT score, attendance_percentage FROM hr_evaluations WHERE employee_id = ? AND created_at >= ? AND created_at <= ?`,
        [empId, startStr, endStr]
      );
    }

    let hodScore: number | null = null;
    let hrScore: number | null = null;

    if (hodRows.length > 0) {
      const sum = hodRows.reduce((acc, r) => acc + parseFloat(r.score), 0);
      hodScore = parseFloat((sum / hodRows.length).toFixed(2));
    }
    if (hrRows.length > 0) {
      const sumScore = hrRows.reduce((acc, r) => acc + parseFloat(r.score), 0);
      hrScore = parseFloat((sumScore / hrRows.length).toFixed(2));
    }

    // Check HOD/HR pending evaluations
    let isEvaluationPending = false;
    let pendingMessage = "";

    if (hodScore === null && hrScore === null) {
      isEvaluationPending = true;
      pendingMessage = "Both HOD and HR evaluations are pending. First get HOD and HR evaluations done to get the score.";
    } else if (hodScore === null) {
      isEvaluationPending = true;
      pendingMessage = "HOD evaluation is pending. First get HOD evaluation done to get the score.";
    } else if (hrScore === null) {
      isEvaluationPending = true;
      pendingMessage = "HR evaluation is pending. First get HR evaluation done to get the score.";
    }

    // -------------------------------------------------------------
    // Weight Redistribution & Gap Scoring
    // Rule:
    // - Total task pool weight = fmsWeight + checklistWeight + delegationWeight (e.g. 80%).
    // - If any task module (FMS, Checklist, Delegation) has no tasks allotted,
    //   the total task pool weight (e.g. 80%) is proportionally redistributed
    //   ONLY among the remaining active task modules based on their base weights.
    // - HOD and HR evaluations NEVER absorb task weights; they strictly retain
    //   their configured weights (e.g. 10% and 10%).
    // -------------------------------------------------------------
    const hasCompletedEvaluations = !isEvaluationPending && hodScore !== null && hrScore !== null;
    const hodGapScore = hodScore !== null ? -100 * (1 - hodScore / 5) : 0;
    const hrGapScore = hrScore !== null ? -100 * (1 - hrScore / 5) : 0;

    // 1. Average Task Gap Score (across active task modules only)
    const activeTaskModules = [fmsScore, checklistScore, delegationScore].filter(m => m.isActive);
    let averageTaskGapScore: number = 0.0;
    if (activeTaskModules.length > 0) {
      const sumGaps = activeTaskModules.reduce((acc, m) => acc + m.gapScore, 0);
      averageTaskGapScore = parseFloat((sumGaps / activeTaskModules.length).toFixed(1));
    }

    // 2. Proportionally redistribute total task pool weight ONLY among active task modules (FMS, Checklist, Delegation)
    const totalTaskPoolWeight = fmsWeightVal + checklistWeightVal + delegationWeightVal;
    const activeTaskBaseWeightSum =
      (fmsScore.isActive ? fmsWeightVal : 0) +
      (checklistScore.isActive ? checklistWeightVal : 0) +
      (delegationScore.isActive ? delegationWeightVal : 0);

    let fmsEffectiveWeight = 0;
    let checklistEffectiveWeight = 0;
    let delegationEffectiveWeight = 0;

    if (activeTaskBaseWeightSum > 0) {
      fmsEffectiveWeight = fmsScore.isActive
        ? (fmsWeightVal / activeTaskBaseWeightSum) * totalTaskPoolWeight
        : 0;
      checklistEffectiveWeight = checklistScore.isActive
        ? (checklistWeightVal / activeTaskBaseWeightSum) * totalTaskPoolWeight
        : 0;
      delegationEffectiveWeight = delegationScore.isActive
        ? (delegationWeightVal / activeTaskBaseWeightSum) * totalTaskPoolWeight
        : 0;
    }

    // HOD and HR weights remain strictly their configured weights (never receive task weights)
    const hodEffectiveWeight = hodWeightVal;
    const hrEffectiveWeight = hrWeightVal;

    const fmsNormalizedWeight = parseFloat(fmsEffectiveWeight.toFixed(2));
    const checklistNormalizedWeight = parseFloat(checklistEffectiveWeight.toFixed(2));
    const delegationNormalizedWeight = parseFloat(delegationEffectiveWeight.toFixed(2));
    const hodNormalizedWeight = parseFloat(hodEffectiveWeight.toFixed(2));
    const hrNormalizedWeight = parseFloat(hrEffectiveWeight.toFixed(2));

    fmsScore.normalizedWeight = fmsNormalizedWeight;
    checklistScore.normalizedWeight = checklistNormalizedWeight;
    delegationScore.normalizedWeight = delegationNormalizedWeight;

    const totalConfiguredWeight =
      (fmsWeightVal + checklistWeightVal + delegationWeightVal + hodWeightVal + hrWeightVal) || 100;

    // 3. Final Gap Score calculation
    let finalGapScore: number | null = null;

    if (hasCompletedEvaluations) {
      let weightedGapSum =
        (fmsScore.isActive ? fmsScore.gapScore * (fmsEffectiveWeight / totalConfiguredWeight) : 0) +
        (checklistScore.isActive ? checklistScore.gapScore * (checklistEffectiveWeight / totalConfiguredWeight) : 0) +
        (delegationScore.isActive ? delegationScore.gapScore * (delegationEffectiveWeight / totalConfiguredWeight) : 0) +
        hodGapScore * (hodEffectiveWeight / totalConfiguredWeight) +
        hrGapScore * (hrEffectiveWeight / totalConfiguredWeight);

      weightedGapSum = Math.max(-100, Math.min(0, weightedGapSum));
      finalGapScore = parseFloat(weightedGapSum.toFixed(1));
    }

    // ==========================================
    // 60:40 Additional Calculation (Same-Week Completion Rule)
    // If all tasks are completed in the same week, the completion penalty is 0,
    // and penalty is strictly capped to the timeliness portion (max 40% of module weight).
    // ==========================================
    const calcModule6040 = (mod: OfficeEmModuleScore): number => {
      if (!mod.isActive || mod.totalDuePoints === 0) return 0;
      if (mod.completionPercent >= 100) {
        return -1 * (mod.timelinessGap * 0.4);
      }
      return mod.gapScore;
    };

    // Task gap score 60:40 across active task modules (using redistributed task weights)
    let taskGapScore6040: number | null = null;
    const totalActiveTaskWeight = fmsEffectiveWeight + checklistEffectiveWeight + delegationEffectiveWeight;

    if (totalActiveTaskWeight > 0) {
      let taskSum6040 = 0;
      if (fmsScore.isActive) {
        taskSum6040 += calcModule6040(fmsScore) * (fmsEffectiveWeight / totalActiveTaskWeight);
      }
      if (checklistScore.isActive) {
        taskSum6040 += calcModule6040(checklistScore) * (checklistEffectiveWeight / totalActiveTaskWeight);
      }
      if (delegationScore.isActive) {
        taskSum6040 += calcModule6040(delegationScore) * (delegationEffectiveWeight / totalActiveTaskWeight);
      }
      taskGapScore6040 = parseFloat(taskSum6040.toFixed(1));
    }

    // Overall adjusted gap score 60:40 across all active components (including HOD & HR)
    let adjustedGapScore6040: number | null = null;
    if (hasCompletedEvaluations) {
      let adjustedSum =
        (fmsScore.isActive ? calcModule6040(fmsScore) * (fmsEffectiveWeight / totalConfiguredWeight) : 0) +
        (checklistScore.isActive ? calcModule6040(checklistScore) * (checklistEffectiveWeight / totalConfiguredWeight) : 0) +
        (delegationScore.isActive ? calcModule6040(delegationScore) * (delegationEffectiveWeight / totalConfiguredWeight) : 0) +
        hodGapScore * (hodEffectiveWeight / totalConfiguredWeight) +
        hrGapScore * (hrEffectiveWeight / totalConfiguredWeight);

      adjustedSum = Math.max(-100, Math.min(0, adjustedSum));
      adjustedGapScore6040 = parseFloat(adjustedSum.toFixed(1));
    }

    return {
      employeeId: userId,
      employeeName,
      periodType: period,
      periodStart: startLabel,
      periodEnd: endLabel,
      isEvaluationPending,
      pendingMessage,
      hodScore,
      hrScore,
      hodWeight: hodNormalizedWeight,
      hrWeight: hrNormalizedWeight,
      modules: {
        fms: fmsScore,
        checklist: checklistScore,
        delegation: delegationScore
      },
      averageTaskGapScore,
      finalGapScore,
      adjustedGapScore6040,
      taskGapScore6040
    };
  }

  async generateGapScoreHistory(userId: string, targetPeriod: string): Promise<any[]> {
    await ensureDeletedPeriodsTable();
    const [[emp]] = await pool.query<any[]>("SELECT id, user_id FROM employees WHERE (user_id = ? OR id = ?)", [userId, userId]);
    const empId = emp ? emp.id : userId;
    const linkedUserId = emp ? emp.user_id : userId;
    const targetIds = Array.from(new Set([userId, empId, linkedUserId].filter(Boolean)));

    const [deletedRows] = await pool.query<any[]>(
      "SELECT period FROM deleted_office_em_periods WHERE employee_id IN (?)",
      [targetIds]
    );
    const deletedPeriods = new Set(deletedRows.map(r => r.period));

    let weekString = targetPeriod;
    if (!/^\d{4}-W\d{2}$/.test(weekString)) {
      // Calculate the ISO week from the Indian calendar, not the host timezone.
      const d = new Date(istDay(new Date()) + "T00:00:00Z");
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
      weekString = `${d.getUTCFullYear()}-W${weekNo.toString().padStart(2, "0")}`;
    }

    const weeks = getPrecedingWeeks(weekString, 6);
    const historyList: any[] = [];

    for (const w of weeks) {
      if (deletedPeriods.has(w)) {
        continue; // Exclude deleted period completely from history list
      }
      try {
        const report = await this.generateGapScoreReport(userId, w);
        historyList.push(report);
      } catch (err) {
        console.error(`Error generating history for week ${w}:`, err);
      }
    }

    return historyList;
  }

  async generateGapScoreList(period: string = "monthly"): Promise<OfficeEmReport[]> {
    const [users] = await pool.query<any[]>("SELECT id FROM users WHERE status = 'active' OR status = 'Active'");
    const reports: OfficeEmReport[] = [];

    for (const u of users) {
      try {
        const report = await this.generateGapScoreReport(u.id, period);
        if (report.modules.fms.isActive || report.modules.checklist.isActive || report.modules.delegation.isActive) {
          reports.push(report);
        }
      } catch (err) {
        console.error(`Error generating report for user ${u.id}:`, err);
      }
    }

    reports.sort((a, b) => (b.finalGapScore ?? -100) - (a.finalGapScore ?? -100));
    return reports;
  }

  async deleteGapScoreEvaluation(employeeId: string, period: string): Promise<void> {
    await ensureDeletedPeriodsTable();
    const [[emp]] = await pool.query<any[]>("SELECT id, user_id FROM employees WHERE (user_id = ? OR id = ?)", [employeeId, employeeId]);
    const empId = emp ? emp.id : employeeId;
    const linkedUserId = emp ? emp.user_id : employeeId;
    const targetIds = Array.from(new Set([employeeId, empId, linkedUserId].filter(Boolean)));

    // Delete HOD and HR evaluations for this employee and period
    await pool.query("DELETE FROM hod_evaluations WHERE employee_id IN (?) AND (evaluation_period = ? OR evaluation_period LIKE ?)", [targetIds, period, `%${period}%`]);
    await pool.query("DELETE FROM hr_evaluations WHERE employee_id IN (?) AND (evaluation_period = ? OR evaluation_period LIKE ?)", [targetIds, period, `%${period}%`]);

    // Record period as deleted for all targetIds so it is completely removed from the history list
    for (const tId of targetIds) {
      await pool.query(
        "INSERT INTO deleted_office_em_periods (id, employee_id, period) VALUES (UUID(), ?, ?) ON DUPLICATE KEY UPDATE created_at = NOW()",
        [tId, period]
      );
    }
  }
}

export const officeEmService = new OfficeEmService();
