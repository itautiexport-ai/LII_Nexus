import { randomUUID } from "crypto";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { CreateEvaluationDto } from "../dto/evaluation.dto";

import { EvaluationDispatchService } from "./EvaluationDispatchService";

import { evaluationEmployeeScope } from "./EvaluationEmployeeScope";

export class PerformanceEvaluationService {
  async listEmployees(actorUserId: string) {
    return (await evaluationEmployeeScope.list(actorUserId)).map(e => ({
      id: e.id, userId: e.user_id, fullName: e.full_name, employeeCode: e.employee_code,
      departmentId: e.department_id, departmentName: e.department_name, designationTitle: e.designation_title
    }));
  }
  async createHodEvaluation(input: CreateEvaluationDto, actorUserId: string) {
    await evaluationEmployeeScope.assertCanEvaluate(actorUserId, input.employeeId);
    const id = randomUUID();
    await pool.query(
      `INSERT INTO hod_evaluations
       (id, employee_id, evaluation_period, score, comments, quality_of_work, technical_competence, leadership, team_behaviour, initiative, cost_saving)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.employeeId, input.evaluationPeriod, input.score, input.comments, input.qualityOfWork, input.technicalCompetence, input.leadership, input.teamBehaviour, input.initiative, input.costSaving]
    );
    return { id, ...input };
  }

  async getHodEvaluations(actorUserId: string) {
    const ids = (await evaluationEmployeeScope.list(actorUserId)).map(e => e.id);
    if (!ids.length) return [];
    const [rows] = await pool.query(
      `SELECT h.*, COALESCE(u.full_name, e.full_name) as employee_name, e.employee_code, d.name as department_name, g.title as designation_title
       FROM hod_evaluations h
       LEFT JOIN employees e ON h.employee_id = e.id
       LEFT JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
       LEFT JOIN departments d ON e.department_id = d.id
       LEFT JOIN designations g ON e.designation_id = g.id
       WHERE h.employee_id IN (?)
       ORDER BY h.created_at DESC`, [ids]
    );
    return rows;
  }

  async createHrEvaluation(input: CreateEvaluationDto) {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO hr_evaluations
       (id, employee_id, evaluation_period, score, comments, attendance_punctuality, discipline, behaviour_attitude, communication, responsibility_accountability, work_ethics, team_contribution, attendance_percentage)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, input.employeeId, input.evaluationPeriod, input.score, input.comments, input.attendancePunctuality, input.discipline, input.behaviourAttitude, input.communication, input.responsibilityAccountability, input.workEthics, input.teamContribution, input.attendancePercentage]
    );
    return { id, ...input };
  }

  async getHrEvaluations() {
    const [rows] = await pool.query(
      `SELECT h.*, COALESCE(u.full_name, e.full_name) as employee_name
       FROM hr_evaluations h
       JOIN employees e ON h.employee_id = e.id
       LEFT JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
       ORDER BY h.created_at DESC`
    );
    return rows;
  }

  async getEvaluationList(actorUserId: string) {
    const { officeEmService } = await import("../../../reports/application/services/OfficeEmService");

    const employees = await evaluationEmployeeScope.list(actorUserId);

    // 4. Build evaluation status & live ERM score for each employee
    const result: any[] = [];
    for (const emp of employees) {
      const [hodEvals] = await pool.query<any[]>(
        `SELECT id, evaluation_period, score, comments, created_at
         FROM hod_evaluations
         WHERE employee_id = ?
         ORDER BY created_at DESC LIMIT 1`,
        [emp.id]
      );

      const [hrEvals] = await pool.query<any[]>(
        `SELECT id, evaluation_period, score, comments, created_at
         FROM hr_evaluations
         WHERE employee_id = ?
         ORDER BY created_at DESC LIMIT 1`,
        [emp.id]
      );

      let ermScore = 0;
      let ermGapScore = 0;
      try {
        const report = await officeEmService.generateGapScoreReport(emp.user_id || emp.id, "monthly");
        ermGapScore = report.finalGapScore !== null ? Number(report.finalGapScore.toFixed(2)) : 0;
        ermScore = report.finalGapScore !== null ? Number(Math.max(0, 100 + report.finalGapScore).toFixed(2)) : 0;
      } catch {
        ermScore = 0;
        ermGapScore = 0;
      }

      const hodEval = hodEvals[0] || null;
      const hrEval = hrEvals[0] || null;

      result.push({
        employeeId: emp.id,
        employeeCode: emp.employee_code,
        fullName: emp.full_name,
        departmentName: emp.department_name || "N/A",
        designationTitle: emp.designation_title || "N/A",
        hodId: emp.manager_id || null,
        hodName: emp.hod_name || "N/A",
        hodEvaluation: hodEval ? {
          id: hodEval.id,
          score: Number(hodEval.score),
          period: hodEval.evaluation_period,
          comments: hodEval.comments,
          createdAt: hodEval.created_at,
        } : null,
        hrEvaluation: hrEval ? {
          id: hrEval.id,
          score: Number(hrEval.score),
          period: hrEval.evaluation_period,
          comments: hrEval.comments,
          createdAt: hrEval.created_at,
        } : null,
        ermScore,
        ermGapScore,
        isPendingHod: !hodEval,
        isPendingHr: !hrEval,
      });
    }

    result.sort((a, b) => b.ermScore - a.ermScore);
    result.forEach((item, index) => {
      item.rank = index + 1;
    });

    return result;
  }

  async dispatchEvaluation(employeeId: string) {
    return EvaluationDispatchService.dispatchEvaluationForNewEmployee(employeeId);
  }
}

export const performanceEvaluationService = new PerformanceEvaluationService();
