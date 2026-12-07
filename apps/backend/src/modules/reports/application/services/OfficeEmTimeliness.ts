import { istDay, utcDate } from "./OfficeEmChecklistTasks";

// Date-only SQL fields represent an IST business date, not UTC midnight.
export function officeEmDueDate(value: Date | string): Date {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(value + 'T23:59:59.999+05:30');
  }
  return utcDate(value);
}
export function officeEmDeadline(value: Date | string): Date {
  return new Date(istDay(officeEmDueDate(value)) + 'T23:59:59.999+05:30');
}
export function officeEmOnTime(task: any): boolean {
  if (task.isNotApplicable) return true;
  if (!task.completed_at) return false;
  const completed = utcDate(task.completed_at).getTime();
  const deadline = officeEmDeadline(task.due_date).getTime();
  return Number.isFinite(completed) && Number.isFinite(deadline) && completed <= deadline;
}
