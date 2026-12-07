const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {isChecklistNonWorkingDay:skip,checklistIstDay}=require('../dist/shared/services/ChecklistCalendar');
const {StandaloneChecklistService}=require('../dist/modules/checklist/application/services/StandaloneChecklistService');
const {ChecklistService}=require('../dist/modules/officeperf/application/services/ChecklistService');
const {CreateStandaloneChecklistSchema}=require('../dist/modules/checklist/application/dto/checklist.dto');
const {buildChecklistOccurrences}=require('../dist/modules/reports/application/services/OfficeEmChecklistTasks');
const NativeDate=Date;
const ids=[], attendanceIds=[];
const setClock=iso=>{global.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[iso]));}static now(){return new NativeDate(iso).getTime();}};};
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local DB only');
 assert.equal(skip('2030-11-23T18:30:00Z',new Set()),true); // IST Sunday, UTC Saturday
 assert.equal(skip('2030-11-24T18:30:00Z',new Set()),false); // IST Monday, UTC Sunday
 assert.equal(skip('2030-11-25',new Set(['2030-11-25'])),true);
 const [users]=await pool.query(`SELECT u.id uid,e.id eid FROM users u JOIN employees e ON e.user_id=u.id WHERE u.deleted_at IS NULL AND e.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM attendance_entries a WHERE a.employee_id=e.id AND a.record_date BETWEEN '2030-11-22' AND '2030-12-05') LIMIT 2`);
 assert.equal(users.length,2);
 const holidayId=randomUUID();attendanceIds.push(holidayId);
 await pool.query("INSERT INTO attendance_entries(id,employee_id,record_date,status) VALUES(?,?,?,'Holiday')",[holidayId,users[0].eid,'2030-11-25']);
 const service=new StandaloneChecklistService();
 for(const user of users){
  const id=randomUUID();ids.push(id);
  await pool.query("INSERT INTO standalone_checklists(id,assigned_by,task_name,assign_to,planned_date,priority,mode,frequency,skip_on_holidays) VALUES(?,?,?,?,?,'High','Online','Daily',0)",[id,user.eid,'Calendar regression '+id,user.eid,'2030-11-22 03:30:00']);
  const dto=CreateStandaloneChecklistSchema.parse({taskName:'test',assignBy:user.eid,assignTo:user.eid,plannedDate:'2030-11-22T03:30:00Z',priority:'High',mode:'Online',frequency:'Daily',skipOnHolidays:false});assert.equal(dto.skipOnHolidays,true);
 }
 await pool.query('INSERT INTO standalone_checklist_completions(id,checklist_id,occurrence_date,completed_at,completed_by) VALUES(?,?,?,?,?)',[randomUUID(),ids[0],'2030-11-23','2030-11-23 04:00:00',users[0].eid]);
 setClock('2030-11-24T06:00:00Z'); // Sunday
 for(const user of users){const data=await service.getDashboardData(user.uid);assert.equal(data.active.length,0);assert.ok(data.pipeline.every(t=>!skip(t.plannedDate,new Set())));}
 setClock('2030-11-25T06:00:00Z'); // Employee-specific Monday holiday
 const first=await service.getDashboardData(users[0].uid);assert.equal(first.active.length,0);assert.ok(first.pipeline.every(t=>checklistIstDay(t.plannedDate)!=='2030-11-25'));
 const second=await service.getDashboardData(users[1].uid);assert.ok(second.active.some(t=>t.id===ids[1]&&t.occurrenceDate==='2030-11-25'));
 setClock('2030-11-26T06:00:00Z');
 const working=await service.getDashboardData(users[0].uid);
 const own=working.active.filter(t=>t.id===ids[0]);
 assert.deepEqual(own.map(t=>t.occurrenceDate).sort(),['2030-11-22','2030-11-26']);
 assert.ok(working.history.some(t=>t.checklistId===ids[0]&&t.occurrenceDate==='2030-11-23'));
 assert.ok(own.every(t=>t.skipOnHolidays===true));
 const [stored]=await pool.query('SELECT skip_on_holidays,planned_date FROM standalone_checklists WHERE id IN (?)',[ids]);assert.ok(stored.every(t=>t.skip_on_holidays===0&&t.planned_date==='2030-11-22 03:30:00'));
 const templates=[{id:'old-opt-out',task_name:'test',planned_date:'2030-11-22 03:30:00',frequency:'Daily',skip_on_holidays:0}];
 const report=buildChecklistOccurrences(templates,[],[],new Set(['2030-11-25']),new NativeDate('2030-11-22T00:00:00Z'),new NativeDate('2030-11-26T18:29:59Z'));
 assert.deepEqual(report.map(t=>checklistIstDay(t.due_date)),['2030-11-22','2030-11-23','2030-11-26']);
 setClock('2030-11-24T06:00:00Z');
 const legacy=new ChecklistService({listTemplatesAssignedToEmployee:()=>{throw new Error('Should not generate a Sunday instance');}},{requireEmployeeForUser:async()=>({id:users[0].eid})});
 assert.deepEqual(await legacy.getMyChecklists(users[0].uid),[]);
 console.log('PASS: legacy opt-out ignored for two users, Sunday IST boundaries, employee holiday isolation, future pipeline, old backlog preserved on working days, Office EM consistency, legacy Sunday generation suppressed; no production records updated.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 global.Date=NativeDate;
 if(ids.length)await pool.query('DELETE FROM standalone_checklist_completions WHERE checklist_id IN (?)',[ids]);
 if(ids.length)await pool.query('DELETE FROM standalone_checklists WHERE id IN (?)',[ids]);
 if(attendanceIds.length)await pool.query('DELETE FROM attendance_entries WHERE id IN (?)',[attendanceIds]);
 await pool.end();
});
