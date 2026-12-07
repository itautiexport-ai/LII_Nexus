import { utcDate } from "./OfficeEmChecklistTasks";

// Mirrors the FMS grid's prerequisite-based Plan Date calculation.
export function buildFmsDeadlines(rows: any[]): Map<string, Date> {
  const result = new Map<string, Date>();
  const instances = new Map<string, any[]>();
  for (const row of rows) {
    const group = instances.get(row.instance_id) || [];
    group.push(row);
    instances.set(row.instance_id, group);
  }
  for (const group of instances.values()) {
    group.sort((a, b) => Number(a.sequence_order) - Number(b.sequence_order));
    const plans = new Map<string, Date>();
    const lookup = new Map<string, any>();
    for (const row of group) {
      lookup.set(row.step_id, row);
      if (row.instance_step_id) lookup.set(row.instance_step_id, row);
    }
    const effective = (id: string): Date | undefined => {
      const row = lookup.get(id);
      return row && ['Completed', 'Skipped'].includes(row.status) && row.completed_at
        ? utcDate(row.completed_at) : plans.get(id);
    };
    for (let i = 0; i < group.length; i++) {
      const row = group[i];
      let deps = row.depends_on_step_ids || [];
      if (typeof deps === 'string') {
        try { deps = JSON.parse(deps); } catch { deps = []; }
      }
      if (!Array.isArray(deps)) deps = [];
      deps = deps.filter(Boolean);
      let start = utcDate(row.instance_created_at).getTime();
      if (deps.length) {
        const times = deps.map(effective).filter(Boolean).map((date: Date) => date.getTime());
        if (times.length) start = Math.max(...times);
      } else if (row.is_sequential && i > 0) {
        start = effective(group[i - 1].step_id)?.getTime() ?? start;
      }
      const timeline = Number(row.timeline_hours ?? 0);
      const due = new Date(start + timeline * (row.timeline_unit === 'days' ? 86400000 : 3600000));
      plans.set(row.step_id, due);
      if (row.instance_step_id) result.set(row.instance_step_id, due);
    }
  }
  return result;
}
