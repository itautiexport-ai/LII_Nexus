import { isChecklistNonWorkingDay } from "../../../../shared/services/ChecklistCalendar";
// Office EM reports scheduled occurrences, rather than completion-log rows.
const IST = 330 * 60 * 1000;
const DAY = 86400000;

export function utcDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  const raw = value.trim();
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : raw.replace(' ', 'T') + 'Z');
}
export function istDay(value: Date | string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date(utcDate(value).getTime() + IST).toISOString().slice(0, 10);
}
export function officeEmPeriod(period: string, now = new Date()) {
  // Use a UTC-backed IST calendar so host TZ cannot shift the ISO week.
  const today = new Date(istDay(now) + 'T00:00:00Z');
  let start = new Date(today), end = new Date(today);
  if (/^\d{4}-W\d{2}$/.test(period)) {
    const [year, week] = period.split('-W').map(Number);
    start = new Date(Date.UTC(year, 0, 4));
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() || 7) - 1) + (week - 1) * 7);
    end = new Date(start.getTime() + 6 * DAY);
  } else if (period === 'weekly') {
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() || 7) - 1));
  } else if (period === 'yearly') {
    start.setUTCMonth(0, 1);
  } else {
    start.setUTCDate(1);
  }
  const startLabel = start.toISOString().slice(0, 10), endLabel = end.toISOString().slice(0, 10);
  return {
    startLabel, endLabel,
    startDate: new Date(start.getTime() - IST),
    endDate: new Date(end.getTime() + DAY - IST - 1),
  };
}

function nextOccurrence(date: Date, frequency: string): Date {
  // Same IST calendar increments as My Checklist; retain the selected time.
  const next = new Date(date.getTime() + IST);
  const days: Record<string, number> = { daily: 1, alternate: 2, weekly: 7, fortnightly: 14, biweekly: 14, 'bi-weekly': 14 };
  const months: Record<string, number> = { monthly: 1, quarterly: 3, 'half-yearly': 6, half_yearly: 6, 'half yearly': 6, 'bi-annually': 6, yearly: 12, annually: 12 };
  if (months[frequency]) next.setUTCMonth(next.getUTCMonth() + months[frequency]);
  else next.setUTCDate(next.getUTCDate() + (days[frequency] || 1));
  return new Date(next.getTime() - IST);
}

export function buildChecklistOccurrences(
  templates: any[], completions: any[], legacy: any[],
  holidays: Set<string>, start: Date, end: Date,
): any[] {
  const result = new Map<string, any>();
  const byTemplate = new Map(templates.map(t => [t.id, t]));
  const keyFor = (id: string, date: Date) => `${id}:${istDay(date)}`;
  const inPeriod = (date: Date) => date >= start && date <= end;
  const skipped = (_t: any, due: Date) => isChecklistNonWorkingDay(due, holidays);
  const merge = (template: any, due: Date, completed: Date | null) => {
    if (!Number.isFinite(due.getTime()) || !inPeriod(due) || skipped(template, due)) return;
    const key = keyFor(template.id, due);
    const previous = result.get(key);
    // First successful completion wins; repeated clicks/retries are not extra work.
    const previousTime = previous?.completed_at ? utcDate(previous.completed_at) : null;
    const done = previousTime && (!completed || previousTime <= completed) ? previousTime : completed;
    result.set(key, { id: key, name: template.task_name, priority: template.priority,
      due_date: previous?.due_date || due.toISOString(), base_status: done ? 'completed' : 'pending',
      completed_at: done ? done.toISOString() : null });
  };
  for (const template of templates) {
    let due = utcDate(template.planned_date);
    if (!Number.isFinite(due.getTime())) continue;
    const frequency = (template.frequency || 'one-time').trim().toLowerCase();
    const once = ['one-time', 'once', 'single'].includes(frequency);
    while (due <= end) {
      merge(template, due, null);
      if (once) break;
      const next = nextOccurrence(due, frequency);
      if (next <= due) break;
      due = next;
    }
  }
  for (const completion of completions) {
    const template = byTemplate.get(completion.checklist_id);
    if (!template || !completion.completed_at) continue;
    const completed = utcDate(completion.completed_at);
    if (!Number.isFinite(completed.getTime())) continue;
    const seed = utcDate(template.planned_date);
    const once = ['one-time', 'once', 'single'].includes((template.frequency || 'one-time').trim().toLowerCase());
    // Old records without occurrence_date use the historical completion-day fallback.
    const day = once ? istDay(seed) : istDay(completion.occurrence_date || completed);
    const clock = new Date(seed.getTime() + IST).toISOString().slice(11, 23);
    const due = new Date(new Date(`${day}T${clock}Z`).getTime() - IST);
    merge(template, due, completed);
  }
  for (const item of legacy) {
    const template = byTemplate.get(item.checklist_id);
    if (template) merge(template, utcDate(item.due_date), item.completed_at ? utcDate(item.completed_at) : null);
  }
  return [...result.values()].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id));
}
