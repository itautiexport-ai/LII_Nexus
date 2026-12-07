const assert = require('node:assert/strict');
const {buildChecklistOccurrences: build, officeEmPeriod: period} = require('../dist/modules/reports/application/services/OfficeEmChecklistTasks');
const {officeEmOnTime}=require('../dist/modules/reports/application/services/OfficeEmTimeliness');
const {spawnSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const template = (id,frequency,day,extra={}) => ({id,task_name:id,priority:'High',frequency,planned_date:day+' 03:30:00',skip_on_holidays:1,...extra});
const completion = (checklist_id,occurrence_date,completed_at) => ({checklist_id,occurrence_date,completed_at});
const run = (templates,completions,week,holidays=[],legacy=[]) => {
 const {startDate,endDate}=period(week);
 return build(templates,completions,legacy,new Set(holidays),startDate,endDate);
};
function counts(tasks){return {total:tasks.length,done:tasks.filter(t=>t.base_status==='completed').length,onTime:tasks.filter(t=>t.completed_at&&officeEmOnTime(t)).length};}
const priya = [template('priya-fortnight','Fortnightly','2026-11-17'),...Array.from({length:3},(_,i)=>template('priya-alternate-'+i,'Alternate','2026-11-05'))];
assert.deepEqual(counts(run(priya,[],'2026-W48')),{total:9,done:0,onTime:0});
assert.deepEqual(counts(run(priya,[],'2026-W49')),{total:10,done:0,onTime:0});
assert.equal(run(priya,[],'2026-W48',['2026-11-25']).length,6);
const lokesh=[template('daily','Daily','2026-11-18'),template('restart','Weekly','2026-10-09'),template('reply','Weekly','2026-10-12'),template('orders','Weekly','2026-10-12'),template('listing','Monthly','2026-11-01'),template('backup','Monthly','2026-11-09'),template('quarterly','Quarterly','2026-10-15')];
const logs=[];
for(const day of ['18','19','20','21','23'])logs.push(completion('daily','2026-11-'+day,'2026-11-23 06:18:23'));
logs.push(completion('daily','2026-11-24','2026-11-24 03:55:58'),completion('daily','2026-11-25','2026-11-25 08:15:38'));
for(const day of ['26','27','28','30'])logs.push(completion('daily','2026-11-'+day,'2026-12-04 07:38:02'));
for(const day of ['01','02','02','03','04'])logs.push(completion('daily','2026-12-'+day,'2026-12-04 07:38:09'));
for(const id of ['orders','reply'])logs.push(completion(id,'2026-11-23','2026-11-23 06:18:19'),completion(id,'2026-11-30','2026-12-04 07:37:49'),completion(id,'2026-11-30','2026-12-04 07:37:50'));
logs.push(completion('listing','2026-12-01','2026-12-04 07:37:45'),completion('listing','2026-12-01','2026-12-04 07:37:47'),completion('restart','2026-11-20','2026-11-24 03:56:03'),completion('restart','2026-11-20','2026-11-24 03:56:09'),completion('restart','2026-11-27','2026-12-04 07:38:14'));
const w48=run(lokesh,logs,'2026-W48'),w49=run(lokesh,logs,'2026-W49');
assert.deepEqual(counts(w48),{total:9,done:9,onTime:5});
assert.deepEqual(counts(w49),{total:10,done:8,onTime:1});
assert.ok(!w49.some(t=>t.id==='restart:2026-11-27'));
assert.ok(w49.find(t=>t.id==='restart:2026-12-04').completed_at===null);
// Earliest successful completion wins even if a retry was late.
const t=[template('once','One-time','2026-11-23')];
const done=run(t,[completion('once',null,'2026-11-23 03:29:59'),completion('once',null,'2026-12-04 08:00:00')],'2026-W48');
assert.deepEqual(counts(done),{total:1,done:1,onTime:1});
assert.equal(run(t,[],'2026-W49').length,0);
const legacy=[{checklist_id:'once',due_date:'2026-11-23 03:30:00',completed_at:'2026-11-23 03:29:59'}];
assert.equal(run(t,[], '2026-W48',[],legacy).length,1);
assert.equal(run(t,[], '2026-W48',[],[{...legacy[0],due_date:'2026-11-23 18:29:59'}])[0].due_date,'2026-11-23T03:30:00.000Z');
assert.equal(run([template('old','Daily','2020-01-01')],[],'2026-W49').length,6);
// IST Monday is included; Sunday is skipped even when an old record opted out.
const edge=[template('monday','One-time','2026-11-23',{planned_date:'2026-11-22 18:30:00',skip_on_holidays:0}),template('sunday','One-time','2026-11-29',{planned_date:'2026-11-29 18:29:59',skip_on_holidays:0})];
assert.equal(run(edge,[],'2026-W48').length,1); // Sunday skipped even for legacy opt-out records.
for(const tz of ['UTC','Asia/Kolkata','America/Los_Angeles']){
 const modulePath=require.resolve('../dist/modules/reports/application/services/OfficeEmChecklistTasks');
 const r=spawnSync(process.execPath,['-e',`const p=require(${JSON.stringify(modulePath)}).officeEmPeriod('2026-W48');console.log(JSON.stringify([p.startLabel,p.endLabel,p.startDate.toISOString(),p.endDate.toISOString()]));`],{env:{...process.env,TZ:tz},encoding:'utf8'});
 assert.equal(r.status,0);assert.deepEqual(JSON.parse(r.stdout),['2026-11-23','2026-11-29','2026-11-22T18:30:00.000Z','2026-11-29T18:29:59.999Z']);
}
for(const frequency of ['Fortnightly','biweekly','bi-weekly','Monthly','Quarterly','half-yearly','yearly']){
 const origin=frequency==='Monthly'?'2026-11-01':frequency==='Quarterly'?'2026-09-01':frequency==='half-yearly'?'2026-06-01':frequency==='yearly'?'2025-12-01':'2026-11-17';
 assert.ok(run([template('frequency',frequency,origin)],[],'2026-W49').some(t=>t.id==='frequency:2026-12-01'));
}
assert.equal(period('2027-W01').startLabel,'2027-01-04');
console.log('PASS: Priya 9/10 scheduled tasks; Lokesh 9/10 tasks with 5/1 on-time and 4/7 late completions; duplicates, earliest completion, holidays, one-time, legacy overlap, old schedules and timezone boundaries.');

// Full local report path: temporary assigned checklists, cleaned by UUID only.
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {OfficeEmService}=require('../dist/modules/reports/application/services/OfficeEmService');
const ids=[];
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local development DB only');
 const [users]=await pool.query('SELECT u.id AS uid,e.id AS eid FROM users u JOIN employees e ON e.user_id=u.id WHERE u.deleted_at IS NULL AND e.deleted_at IS NULL LIMIT 2');assert.equal(users.length,2);
 const service=new OfficeEmService();
 for(const user of users){
  const id=randomUUID();ids.push(id);
  await pool.query("INSERT INTO standalone_checklists(id,assigned_by,task_name,assign_to,planned_date,priority,mode,frequency,skip_on_holidays) VALUES(?,?,?,?,?,'High','Online','Alternate',0)",[id,user.eid,'Office EM regression '+id,user.eid,'2026-11-05 03:30:00']);
  for(const completed of ['2026-12-04 07:00:00','2026-12-04 07:00:01'])await pool.query('INSERT INTO standalone_checklist_completions(id,checklist_id,occurrence_date,completed_at,completed_by) VALUES(?,?,?,?,?)',[randomUUID(),id,'2026-11-23',completed,user.eid]);
  await pool.query('INSERT INTO standalone_checklist_completions(id,checklist_id,occurrence_date,completed_at,completed_by) VALUES(?,?,?,?,?)',[randomUUID(),id,'2026-11-25','2026-11-25 05:30:00',user.eid]);
  const report=await service.generateGapScoreReport(user.uid,'2026-W48');
  const found=report.modules.checklist.tasks.filter(t=>t.id.startsWith(id+':'));
  assert.equal(found.length,3);assert.equal(found.filter(t=>t.baseStatus==='completed').length,2);
  assert.equal(found.find(t=>t.id===id+':2026-11-25').isOnTime,true);
  const completed=found.find(t=>t.id===id+':2026-11-23');assert.equal(completed.isOnTime,false);assert.equal(completed.dueDate,'2026-11-23T03:30:00.000Z');assert.ok(new Date(completed.completedAt)>new Date(completed.dueDate));
  assert.equal(report.periodStart,'2026-11-23');assert.equal(report.periodEnd,'2026-11-29');
  const later=await service.generateGapScoreReport(user.uid,'2026-W49');assert.ok(!later.modules.checklist.tasks.some(t=>t.id===id+':2026-11-23'));
 }
 console.log('PASS: real Office EM service/DB for two distinct users, occurrence IDs, later completion retained in planned week, duplicate log rows preserved.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(ids.length){await pool.query('DELETE FROM standalone_checklist_completions WHERE checklist_id IN (?)',[ids]);await pool.query('DELETE FROM standalone_checklists WHERE id IN (?)',[ids]);}
 await pool.end();
});
