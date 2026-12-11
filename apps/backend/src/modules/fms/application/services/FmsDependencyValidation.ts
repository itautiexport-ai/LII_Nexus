export class FmsDependencyError extends Error {
  readonly statusCode = 409;
}

export function dependencyIds(value: any): string[] {
  let ids: any;
  try { ids = typeof value === 'string' ? JSON.parse(value) : value ?? []; }
  catch { throw new FmsDependencyError('Invalid dependency configuration. Review the step dependencies before saving.'); }
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim())) {
    throw new FmsDependencyError('Step dependencies must contain valid step IDs.');
  }
  return [...new Set(ids)];
}

export async function validateDependencies(db: any, value: any, stepId?: string): Promise<void> {
  const ids = dependencyIds(value);
  if (stepId && ids.includes(stepId)) throw new FmsDependencyError('A step cannot depend on itself.');
  if (!ids.length) return;
  const [rows] = await db.query('SELECT id FROM fms_steps WHERE id IN (?)', [ids]);
  const known = new Set(rows.map((row: any) => row.id));
  const missing = ids.filter(id => !known.has(id));
  if (missing.length) throw new FmsDependencyError(
    'Missing dependency step(s): ' + missing.join(', ') + '. Select existing prerequisite steps before saving or starting this FMS.'
  );
}

export async function preventReferencedDeletion(db: any, removedIds: string[]): Promise<void> {
  if (!removedIds.length) return;
  const removed = new Set(removedIds);
  const [rows] = await db.query('SELECT id, step_name, depends_on_step_ids FROM fms_steps');
  const references = rows.filter((row: any) => !removed.has(row.id) && dependencyIds(row.depends_on_step_ids).some(id => removed.has(id)));
  if (references.length) throw new FmsDependencyError(
    'Cannot delete: other steps depend on this step/process: ' + references.map((row: any) => row.step_name + ' (' + row.id + ')').join('; ') + '. Update their dependencies first.'
  );
}

// Serialize dependency edits/deletes, so a prerequisite cannot disappear between
// validation and save. Transactions also prevent partially shifted step orders.
export async function withFmsDependencyLock<T>(pool: any, work: (db: any) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  let locked = false;
  try {
    const [rows] = await conn.query("SELECT GET_LOCK('lii:fms:dependencies', 10) AS acquired");
    locked = Number(rows[0]?.acquired) === 1;
    if (!locked) throw new FmsDependencyError('Another FMS configuration change is in progress. Please retry.');
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    if (locked) {
      try { await conn.query("SELECT RELEASE_LOCK('lii:fms:dependencies')"); }
      finally { conn.release(); }
    } else conn.release();
  }
}
