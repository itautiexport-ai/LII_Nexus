import { pool } from "../../../../infrastructure/database/mysql/connection";
import { ForbiddenError } from "../../../../core/domain/errors/DomainError";

// Use stable IDs and current department membership, never the HOD's display name.
export class EvaluationEmployeeScope {
  constructor(private db: any = pool) {}
  async list(actorUserId: string): Promise<any[]> {
    if (!actorUserId) throw new ForbiddenError();
    const [actors] = await this.db.query(`
      SELECT u.id, e.id AS employee_id, e.department_id, g.title AS designation_title
      FROM users u
      LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL AND e.status = 'active'
      LEFT JOIN designations g ON g.id = e.designation_id
      WHERE u.id = ? AND u.deleted_at IS NULL AND u.status = 'active'`, [actorUserId]);
    if (!actors.length) throw new ForbiddenError();
    const actor = actors[0];
    const [roles] = await this.db.query(`SELECT r.name FROM roles r
      JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?`, [actorUserId]);
    const unrestricted = ['admin', 'system admin', 'hr admin', 'hr', 'hr manager', 'management', 'management executive', 'ceo', 'coo'];
    const globalAccess = roles.some((r: any) => unrestricted.includes(String(r.name).trim().toLowerCase())) ||
      unrestricted.includes(String(actor.designation_title || '').trim().toLowerCase());
    if (!globalAccess && !actor.department_id) return [];
    const [employees] = await this.db.query(`
      SELECT e.id, e.employee_code, COALESCE(u.full_name, e.full_name) AS full_name,
             e.department_id, e.designation_id, e.manager_id, e.user_id,
             d.name AS department_name, g.title AS designation_title, mh.name AS hod_name
      FROM employees e
      LEFT JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN designations g ON g.id = e.designation_id
      LEFT JOIN master_hods mh ON mh.id = e.manager_id
      WHERE e.deleted_at IS NULL AND e.status = 'active'
      ${globalAccess ? '' : 'AND e.department_id = ? AND e.id <> ?'}
      ORDER BY full_name, e.id`, globalAccess ? [] : [actor.department_id, actor.employee_id]);
    return employees;
  }
  async assertCanEvaluate(actorUserId: string, employeeId: string) {
    if (!(await this.list(actorUserId)).some(e => e.id === employeeId)) {
      throw new ForbiddenError('Choose an active employee in your department.');
    }
  }
}
export const evaluationEmployeeScope = new EvaluationEmployeeScope();
