import { v4 as uuid } from "uuid";

export class FmsTaskOwnerError extends Error {
  constructor(message: string, readonly statusCode = 409) { super(message); }
}

export function isFmsStepDone(status: string): boolean {
  return status === 'Completed' || status === 'Skipped';
}

// Past work belongs to its actual completer/original creator, never a later owner.
export function creatorTaskOwner(creatorId: string | null, taskOwnerId: string | null,
  status: string, completedBy?: string | null): string | null {
  return isFmsStepDone(status) ? completedBy || creatorId : taskOwnerId || creatorId;
}

export async function validateTaskOwnerEmployee(db: any, employeeId: string) {
  const [rows] = await db.query(
    `SELECT e.id, e.full_name, e.user_id FROM employees e JOIN users u ON u.id = e.user_id
     WHERE e.id = ? AND e.deleted_at IS NULL AND e.status = 'active'
       AND u.deleted_at IS NULL AND u.status = 'active' FOR UPDATE`, [employeeId]
  );
  if (rows.length !== 1) throw new FmsTaskOwnerError('Choose an active employee linked to an active user.', 400);
  return rows[0];
}

export interface AssignFmsTaskOwner {
  instanceIds: string[];
  taskOwnerEmployeeId: string;
  expectedOwners: Record<string, string | null>;
}

export class FmsTaskOwnerService {
  constructor(private dbPool: any) {}

  async assign(input: AssignFmsTaskOwner, actorUserId: string) {
    const ids = [...new Set(input.instanceIds)].sort();
    if (!ids.length || ids.length > 100) throw new FmsTaskOwnerError('Select between 1 and 100 FMS instances.', 400);
    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const owner = await validateTaskOwnerEmployee(conn, input.taskOwnerEmployeeId);
      const [instances] = await conn.query(
        'SELECT id, creator_id, task_owner_id, reference_title, status FROM fms_instances WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]
      );
      if (instances.length !== ids.length) throw new FmsTaskOwnerError('An FMS instance was removed. Refresh and retry.');
      const results = [];
      for (const instance of instances) {
        if (instance.status !== 'In Progress') throw new FmsTaskOwnerError('Only ongoing FMS instances can be reassigned.');
        const previousOwner = instance.task_owner_id || instance.creator_id || null;
        if (!Object.prototype.hasOwnProperty.call(input.expectedOwners, instance.id) || input.expectedOwners[instance.id] !== previousOwner) {
          throw new FmsTaskOwnerError('Task ownership changed. Refresh the grid before reassigning.');
        }
        const [steps] = await conn.query(
          `SELECT fis.id, fis.status, fs.doer_employee_ids FROM fms_instance_steps fis
           JOIN fms_steps fs ON fs.id = fis.fms_step_id
           WHERE fis.instance_id = ? AND fis.status IN ('Pending', 'In Progress', 'Under Process') FOR UPDATE`, [instance.id]
        );
        const remaining = steps.filter((step: any) => {
          const doers = typeof step.doer_employee_ids === 'string' ? JSON.parse(step.doer_employee_ids) : step.doer_employee_ids || [];
          if (!Array.isArray(doers)) throw new FmsTaskOwnerError('Invalid doer configuration. Review the FMS steps first.');
          return doers.length === 0;
        });
        if (!remaining.length) throw new FmsTaskOwnerError('No remaining creator-assigned steps in ' + instance.reference_title + '.');
        const changed = previousOwner !== owner.id;
        if (changed) {
          await conn.query('UPDATE fms_instances SET task_owner_id = ? WHERE id = ?', [owner.id, instance.id]);
          await conn.query(
            `INSERT INTO audit_logs(id, actor_user_id, action, entity_type, entity_id, before_state, after_state)
             VALUES (?, ?, 'FMS_TASK_OWNER_ASSIGNED', 'fms_instance', ?, ?, ?)`,
            [uuid(), actorUserId, instance.id,
             JSON.stringify({ creatorId: instance.creator_id, taskOwnerId: instance.task_owner_id, effectiveOwnerId: previousOwner }),
             JSON.stringify({ creatorId: instance.creator_id, taskOwnerId: owner.id, remainingTaskIds: remaining.map((step: any) => step.id) })]
          );
        }
        results.push({ instanceId: instance.id, referenceTitle: instance.reference_title,
          taskOwnerId: owner.id, taskOwnerName: owner.full_name, remainingTasks: remaining.length, changed });
      }
      await conn.commit();
      return results;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally { conn.release(); }
  }
}
