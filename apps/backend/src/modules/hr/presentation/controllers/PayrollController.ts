import { Response } from "express";
import { v4 as uuid } from "uuid";
import { AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";
import { ok } from "../../../../shared/utils/apiResponse";
import { PayrollService } from "../../application/services/PayrollService";
import { pool } from "../../../../infrastructure/database/mysql/connection";

const service = new PayrollService();
let weeklySalariesTableEnsured = false;

async function ensureWeeklySalariesTable() {
  if (weeklySalariesTableEnsured) return;
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS hr_weekly_department_salaries (
      id VARCHAR(64) PRIMARY KEY,
      week_start_date VARCHAR(20) NOT NULL,
      week_end_date VARCHAR(20) NOT NULL,
      department_id VARCHAR(100) DEFAULT NULL,
      department_name VARCHAR(255) NOT NULL,
      salary_amount DECIMAL(14,2) DEFAULT 0,
      ot_hours DECIMAL(10,2) DEFAULT 0,
      ot_amount DECIMAL(14,2) DEFAULT 0,
      created_by VARCHAR(100) DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_hr_ws_week (week_start_date)
    )
  `);
  weeklySalariesTableEnsured = true;
}

export const PayrollController = {
  async getWeeklyPayroll(req: AuthenticatedRequest, res: Response) {
    const startDate = (req.query.startDate as string) || "";
    const endDate = (req.query.endDate as string) || "";
    const data = await service.getWeeklyPayroll(startDate, endDate);
    return ok(res, data);
  },
  async getMonthlySalarySheet(req: AuthenticatedRequest, res: Response) {
    const startDate = (req.query.startDate as string) || "";
    const endDate = (req.query.endDate as string) || "";
    const data = await service.getMonthlySalarySheet(startDate, endDate);
    return ok(res, data);
  },
  async listWeeklyDepartmentSalaries(req: AuthenticatedRequest, res: Response) {
    await ensureWeeklySalariesTable();
    const weekStartDate = String(req.query.weekStartDate || "").trim();
    const page = Math.max(1,parseInt(String(req.query.page || 1),10) || 1);
    const pageSize = Math.min(500,Math.max(1,parseInt(String(req.query.pageSize || 500),10) || 500));
    const where = weekStartDate ? " WHERE week_start_date = ?" : "";
    const values = weekStartDate ? [weekStartDate] : [];
    const [counts] = await pool.query<any[]>("SELECT COUNT(*) AS total FROM hr_weekly_department_salaries"+where,values);
    const [rows] = await pool.query<any[]>(
      `SELECT id, week_start_date AS weekStartDate, week_end_date AS weekEndDate,
        department_id AS departmentId, department_name AS departmentName,
        salary_amount AS salaryAmount, ot_hours AS otHours, ot_amount AS otAmount,
        created_at AS createdAt, updated_at AS updatedAt
       FROM hr_weekly_department_salaries${where}
       ORDER BY week_start_date DESC, department_name ASC, id ASC LIMIT ? OFFSET ?`,
      [...values,pageSize,(page-1)*pageSize]
    );
    return ok(res,rows || [],{page,pageSize,totalItems:Number(counts[0]?.total || 0)});
  },
  async saveWeeklyDepartmentSalary(req: AuthenticatedRequest, res: Response) {
    await ensureWeeklySalariesTable();
    const body = req.body || {};
    const id = String(body.id || "").trim() || uuid();
    const weekStartDate = String(body.weekStartDate || "").trim();
    const weekEndDate = String(body.weekEndDate || "").trim();
    const departmentId = body.departmentId ? String(body.departmentId).trim() : null;
    const departmentName = String(body.departmentName || "").trim();
    const salaryAmount = Number(body.salaryAmount || 0) || 0;
    const otHours = Number(body.otHours || 0) || 0;
    const otAmount = Number(body.otAmount || 0) || 0;
    const userId = req.user?.sub || null;

    if (!weekStartDate || !weekEndDate || !departmentName) {
      return res.status(400).json({
        success: false,
        error: { message: "Week and Department are required." },
      });
    }

    await pool.execute(
      `INSERT INTO hr_weekly_department_salaries
        (id, week_start_date, week_end_date, department_id, department_name, salary_amount, ot_hours, ot_amount, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         week_start_date = VALUES(week_start_date),
         week_end_date = VALUES(week_end_date),
         department_id = VALUES(department_id),
         department_name = VALUES(department_name),
         salary_amount = VALUES(salary_amount),
         ot_hours = VALUES(ot_hours),
         ot_amount = VALUES(ot_amount),
         updated_at = CURRENT_TIMESTAMP`,
      [id, weekStartDate, weekEndDate, departmentId, departmentName, salaryAmount, otHours, otAmount, userId]
    );

    return ok(res, {
      id,
      weekStartDate,
      weekEndDate,
      departmentId,
      departmentName,
      salaryAmount,
      otHours,
      otAmount,
    });
  },
  async saveWeeklyDepartmentSalariesBulk(req: AuthenticatedRequest, res: Response) {
    await ensureWeeklySalariesTable();
    const body = req.body || {};
    const weekStartDate = String(body.weekStartDate || "").trim();
    const weekEndDate = String(body.weekEndDate || "").trim();
    const rows: any[] = Array.isArray(body.rows) ? body.rows : [];
    const userId = req.user?.sub || null;

    if (!weekStartDate || !weekEndDate || rows.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Week dates and at least one salary row are required." },
      });
    }

    if (rows.length > 1000 || rows.some(r => !String(r?.departmentName || "").trim() || [r?.salaryAmount,r?.otHours,r?.otAmount].some(value => !Number.isFinite(Number(value || 0))))) {
      return res.status(400).json({success:false,error:{message:"Enter a department and finite salary/OT values for every row (maximum 1000 rows)."}});
    }
    const connection = await pool.getConnection();
    const saved: any[] = [];
    try {
      await connection.beginTransaction();
    for (const r of rows) {
      const departmentName = String(r?.departmentName || "").trim();
      if (!departmentName) throw new Error("Each salary row requires a department name.");
      const id = String(r?.id || "").trim() || uuid();
      const departmentId = r?.departmentId ? String(r.departmentId).trim() : null;
      const salaryAmount = Number(r?.salaryAmount || 0) || 0;
      const otHours = Number(r?.otHours || 0) || 0;
      const otAmount = Number(r?.otAmount || 0) || 0;

      await connection.execute(
        `INSERT INTO hr_weekly_department_salaries
          (id, week_start_date, week_end_date, department_id, department_name, salary_amount, ot_hours, ot_amount, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           week_start_date = VALUES(week_start_date),
           week_end_date = VALUES(week_end_date),
           department_id = VALUES(department_id),
           department_name = VALUES(department_name),
           salary_amount = VALUES(salary_amount),
           ot_hours = VALUES(ot_hours),
           ot_amount = VALUES(ot_amount),
           updated_at = CURRENT_TIMESTAMP`,
        [id, weekStartDate, weekEndDate, departmentId, departmentName, salaryAmount, otHours, otAmount, userId]
      );
      saved.push({
        id,
        weekStartDate,
        weekEndDate,
        departmentId,
        departmentName,
        salaryAmount,
        otHours,
        otAmount,
      });
    }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return ok(res, { count: saved.length, rows: saved });
  },
  async deleteWeeklyDepartmentSalary(req: AuthenticatedRequest, res: Response) {
    await ensureWeeklySalariesTable();
    const id = String(req.params.id || "").trim();
    await pool.execute(`DELETE FROM hr_weekly_department_salaries WHERE id = ?`, [id]);
    return ok(res, { deleted: true });
  },
};
