import { pool } from "../../infrastructure/database/mysql/connection";

export function checklistIstDay(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : value.replace(' ', 'T') + 'Z'
  );
  return new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

// Mandatory for every checklist, including records saved with the old opt-out.
export function isChecklistNonWorkingDay(value: Date | string, holidays: Set<string>): boolean {
  const day = checklistIstDay(value);
  return new Date(day + 'T00:00:00Z').getUTCDay() === 0 || holidays.has(day);
}

export async function getChecklistHolidays(employeeIds: string[]): Promise<Set<string>> {
  const ids = [...new Set(employeeIds.filter(Boolean))];
  const [rows] = await pool.query<any[]>(
    `SELECT DISTINCT record_date FROM attendance_entries
     WHERE (employee_id IN (?) OR employee_id IS NULL) AND status = 'Holiday'`,
    [ids.length ? ids : ['']]
  );
  return new Set(rows.filter(row => row.record_date).map(row => checklistIstDay(row.record_date)));
}
