const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {officeEmOnTime: onTime, officeEmDueDate: dueDate} = require('../dist/modules/reports/application/services/OfficeEmTimeliness');
const {buildFmsDeadlines} = require('../dist/modules/reports/application/services/OfficeEmFmsDeadlines');
const task = (due_date, completed_at) => ({due_date, completed_at});
// Same planned IST day, including 11 AM after the displayed 9 AM schedule.
assert.equal(onTime(task('2026-12-04 03:30:00','2026-12-04 05:30:00')),true);
assert.equal(onTime(task('2026-12-04 03:30:00','2026-12-04 18:29:59.999')),true);
assert.equal(onTime(task('2026-12-04 03:30:00','2026-12-04 18:30:00')),false);
assert.equal(onTime(task('2026-12-04','2026-12-04 18:29:59')),true);
assert.equal(onTime(task('2026-12-04','2026-12-04 18:30:00')),false);
assert.equal(dueDate('2026-12-04').toISOString(),'2026-12-04T18:29:59.999Z');
assert.equal(onTime(task('2026-12-04',null)),false);
assert.equal(onTime({...task('2026-12-04',null),isNotApplicable:true}),true);
const row=(step_id,sequence_order,extra={})=>({instance_id:'one',instance_created_at:'2026-12-01 09:00:00',step_id,instance_step_id:step_id+'-instance',sequence_order,is_sequential:1,timeline_hours:1,timeline_unit:'days',status:'Pending',depends_on_step_ids:[],...extra});
const rows=[row('a',0,{status:'Completed',completed_at:'2026-12-04 09:00:00'}),row('b',1,{depends_on_step_ids:['a']}),row('parallel',2,{is_sequential:0,timeline_hours:0}),row('c',3,{depends_on_step_ids:['b','a'],timeline_unit:'hours',timeline_hours:2})];
const dates=buildFmsDeadlines(rows);
assert.equal(dates.get('b-instance').toISOString(),'2026-12-05T09:00:00.000Z');
assert.equal(dates.get('parallel-instance').toISOString(),'2026-12-01T09:00:00.000Z');
assert.equal(dates.get('c-instance').toISOString(),'2026-12-05T11:00:00.000Z');
assert.equal(onTime(task(dates.get('b-instance'),'2026-12-05 10:00:00')),true);
assert.equal(onTime(task(dates.get('b-instance'),'2026-12-05 18:30:00')),false);
if (!process.env.OFFICE_EM_TZ_CHILD) {
 for(const TZ of ['UTC','Asia/Kolkata','America/Los_Angeles']) {
  const child=spawnSync(process.execPath,[__filename],{env:{...process.env,TZ,OFFICE_EM_TZ_CHILD:'1'},encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);
 }
 console.log('PASS: IST same-day/next-day boundaries, date-only delegation, checklist 9 AM/11 AM, dependent/sequential/parallel FMS deadlines, UTC/IST/US hosts.');
}
