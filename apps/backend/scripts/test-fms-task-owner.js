require('express-async-errors');
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const express=require('express');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {env}=require('../dist/config/env');
const {JwtService}=require('../dist/infrastructure/security/jwt.service');
const {FmsExecutionService}=require('../dist/modules/fms/application/services/FmsExecutionService');
const {FmsTaskOwnerService,FmsTaskOwnerError}=require('../dist/modules/fms/application/services/FmsTaskOwnerService');
const {TaskCenterService}=require('../dist/modules/taskcenter/application/services/TaskCenterService');
const {OfficeEmService}=require('../dist/modules/reports/application/services/OfficeEmService');
const router=require('../dist/modules/fms/presentation/routes/fms.routes').default;
const managers=[],employees=[],users=[];let before,server;
const snapshot=async()=>{const output=[];for(const table of ['fms_managers','fms_steps','fms_instances','fms_instance_steps','audit_logs']){const [rows]=await pool.query('SELECT * FROM '+table+' ORDER BY id');output.push(rows);}return createHash('sha256').update(JSON.stringify(output)).digest('hex');};
const stepsFor=async id=>(await pool.query('SELECT * FROM fms_instance_steps WHERE instance_id=? ORDER BY id',[id]))[0];
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local DB only');before=await snapshot();
 const [admins]=await pool.query(`SELECT DISTINCT u.id,u.email FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.deleted_at IS NULL AND r.name IN ('System Admin','Super Admin','Admin') LIMIT 1`);assert.ok(admins.length);
 const old=randomUUID();employees.push(old);
 await pool.query("INSERT INTO employees(id,employee_code,full_name,status,deleted_at) VALUES(?,?,?,'inactive',UTC_TIMESTAMP())",[old,'OLD-'+old.slice(0,8),'Abhishak fixture']);
 const people=[];
 for(const name of ['Rohit fixture','Fixed doer fixture','Inactive fixture']){
  const uid=randomUUID(),eid=randomUUID();users.push(uid);employees.push(eid);
  const status=name==='Inactive fixture'?'inactive':'active';
  await pool.query('INSERT INTO users(id,email,password_hash,full_name,status) VALUES(?,?,?,?,?)',[uid,uid+'@fms-owner.invalid','unusable-local-test-fixture',name,status]);
  await pool.query('INSERT INTO employees(id,employee_code,full_name,user_id,status) VALUES(?,?,?,?,?)',[eid,'T-'+eid.slice(0,8),name,uid,status]);
  people.push({uid,eid,email:uid+'@fms-owner.invalid'});
 }
 const [rohit,fixed,inactive]=people;
 const manager=randomUUID();managers.push(manager);
 await pool.query('INSERT INTO fms_managers(id,name,description) VALUES(?,?,?)',[manager,'Task owner regression '+manager,'Disposable local test']);
 const defs=[];
 for(let i=0;i<5;i++){
  const id=randomUUID();defs.push(id);
  await pool.query('INSERT INTO fms_steps(id,fms_id,step_name,doer_employee_ids,timeline_hours,timeline_unit,is_sequential,sequence_order,depends_on_step_ids) VALUES(?,?,?,?,1,\'days\',1,?,?)',[id,manager,'Owner step '+i,JSON.stringify(i===3?[fixed.eid]:[]),i,JSON.stringify(i===1?[defs[0]]:i===2?[defs[1]]:[])]);
 }
 const instance=randomUUID(),untouched=randomUUID(),closed=randomUUID();
 for(const id of [instance,untouched,closed]){
  await pool.query("INSERT INTO fms_instances(id,fms_manager_id,reference_title,status,creator_id,created_at) VALUES(?,?,?, ?,?,'2026-12-08 03:30:00')",[id,manager,id,id===closed?'Completed':'In Progress',old]);
  const states=['Completed','In Progress','Pending','In Progress','Skipped'];
  for(let i=0;i<5;i++)await pool.query('INSERT INTO fms_instance_steps(id,instance_id,fms_step_id,status,completed_by,completed_at,input_data) VALUES(?,?,?,?,?,?,?)',[randomUUID(),id,defs[i],states[i],['Completed','Skipped'].includes(states[i])?old:null,['Completed','Skipped'].includes(states[i])?'2026-12-09 05:00:00':null,JSON.stringify({fixture:i})]);
 }
 const original=await stepsFor(instance),otherBefore=await stepsFor(untouched);
 const ownerService=new FmsTaskOwnerService(pool),exec=new FmsExecutionService(pool),notices=[];
 exec.notificationService={notify:async n=>notices.push(n)};
 assert.equal((await exec.getMyPendingTasks(rohit.eid,{statusFilter:'all'})).items.length,0);
 const input={instanceIds:[instance],taskOwnerEmployeeId:rohit.eid,expectedOwners:{[instance]:old}};
 await assert.rejects(()=>ownerService.assign({...input,instanceIds:[instance,closed],expectedOwners:{[instance]:old,[closed]:old}},admins[0].id),FmsTaskOwnerError);
 assert.equal((await pool.query('SELECT task_owner_id FROM fms_instances WHERE id=?',[instance]))[0][0].task_owner_id,null,'Mixed batch must roll back');
 await assert.rejects(()=>ownerService.assign({...input,taskOwnerEmployeeId:inactive.eid},admins[0].id),FmsTaskOwnerError);
 const app=express();app.use(express.json());app.use('/api/v1',router);app.use((err,req,res,next)=>res.status(err.statusCode||500).json({message:err.message}));
 server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const call=async(actor,body)=>{const token=actor?JwtService.signAccessToken({sub:actor.uid||actor.id,email:actor.email,roles:[]}):null;const res=await fetch(`http://127.0.0.1:${server.address().port}/api/v1/fms/instances/task-owner`,{method:'PUT',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:res.status,body:await res.json()};};
 assert.equal((await call(null,input)).status,401);assert.equal((await call(rohit,input)).status,403);
 const assigned=await call(admins[0],input);assert.equal(assigned.status,200,JSON.stringify(assigned.body));assert.equal(assigned.body.data[0].remainingTasks,2);
 const row=(await pool.query('SELECT * FROM fms_instances WHERE id=?',[instance]))[0][0];assert.equal(row.creator_id,old);assert.equal(row.task_owner_id,rohit.eid);
 assert.deepEqual(await stepsFor(instance),original,'Reassignment must not alter any task/history field');
 assert.deepEqual(await stepsFor(untouched),otherBefore,'Unselected instance stays unchanged');
 assert.equal((await call(admins[0],input)).status,409,'Stale owner guard');
 const idempotent=await call(admins[0],{...input,expectedOwners:{[instance]:rohit.eid}});assert.equal(idempotent.status,200);assert.equal(idempotent.body.data[0].changed,false);
 const [audit]=await pool.query("SELECT * FROM audit_logs WHERE entity_id=? AND action='FMS_TASK_OWNER_ASSIGNED'",[instance]);assert.equal(audit.length,1);
 const current=await exec.getMyPendingTasks(rohit.eid,{statusFilter:'all'});assert.equal(current.counts.actionNeeded,1);assert.equal(current.counts.pending,1);assert.equal(current.counts.completed,0);
 assert.ok(current.items.every(t=>t.instanceId===instance));
 const oldTasks=await exec.getMyPendingTasks(old,{statusFilter:'all'});assert.ok(!oldTasks.items.some(t=>t.instanceId===instance&&!['Completed','Skipped'].includes(t.status)));assert.equal(oldTasks.items.filter(t=>t.instanceId===instance&&['Completed','Skipped'].includes(t.status)).length,2);
 const grid=await exec.getInstancesByManagerId(manager,rohit.eid,false);assert.equal(grid.length,1);assert.equal(grid[0].creatorId,old);assert.equal(grid[0].creatorName,'Abhishak fixture');assert.equal(grid[0].taskOwnerName,'Rohit fixture');
 const stats=await new TaskCenterService().getDashboardStats(rohit.uid,false);assert.equal(stats.fms.pending,2);assert.equal(stats.fms.completed,0);
 const report=await new OfficeEmService().generateGapScoreReport(rohit.uid,'2026-W50');assert.ok(!report.modules.fms.tasks.some(t=>original.filter(x=>x.completed_by===old).some(x=>x.id===t.id)));assert.equal(report.modules.fms.completedPoints,0);
 const active=original.find(t=>t.fms_step_id===defs[1]),history=original.find(t=>t.fms_step_id===defs[0]),explicit=original.find(t=>t.fms_step_id===defs[3]);
 await assert.rejects(()=>exec.completeStep(rohit.eid,history.id,{inputData:{status:'Completed'}}),/not authorized/);
 await assert.rejects(()=>exec.completeStep(rohit.eid,explicit.id,{inputData:{status:'Completed'}}),/not authorized/);
 await assert.rejects(()=>exec.completeStep(old,active.id,{inputData:{status:'Completed'}}),/not authorized/);
 await exec.completeStep(rohit.eid,active.id,{inputData:{status:'Completed'}});
 const after=await stepsFor(instance);assert.equal(after.find(t=>t.fms_step_id===defs[2]).status,'In Progress');assert.equal(after.find(t=>t.id===active.id).completed_by,rohit.eid);assert.ok(notices.some(n=>n.assignedUserId===rohit.uid));
 for(const historical of original.filter(t=>['Completed','Skipped'].includes(t.status)))assert.deepEqual(after.find(t=>t.id===historical.id),historical);
 // Chain successor ownership without ever using a real process as the target.
 const chainManager=randomUUID(),targetManager=randomUUID();managers.push(chainManager,targetManager);
 for(const [id,name] of [[chainManager,'BUYER ORDER TO CARTON ORDER'],[targetManager,'Owner-chain fixture '+targetManager]])await pool.query('INSERT INTO fms_managers(id,name,description) VALUES(?,?,?)',[id,name,'Disposable local chain test']);
 for(const id of [chainManager,targetManager])await pool.query("INSERT INTO fms_steps(id,fms_id,step_name,doer_employee_ids,timeline_hours,timeline_unit,is_sequential,sequence_order,depends_on_step_ids) VALUES(?,?,?,'[]',0,'hours',1,0,'[]')",[randomUUID(),id,'Owner chain step']);
 const chainDb={getConnection:()=>pool.getConnection(),query:(sql,args)=>sql.includes("SELECT id FROM fms_managers WHERE name = 'FINISHED PRODUCTS TO DELIVERY'")?Promise.resolve([[{id:targetManager}]]):pool.query(sql,args)};
 const chainExec=new FmsExecutionService(chainDb);chainExec.notificationService={notify:async()=>{}};
 const chain=await chainExec.startFmsInstance(chainManager,{referenceTitle:'Owner chain fixture 1',creatorId:old});
 const chain2=await chainExec.startFmsInstance(chainManager,{referenceTitle:'Owner chain fixture 2',creatorId:old});
 const chainedBulk=await call(admins[0],{instanceIds:[chain.id,chain2.id],taskOwnerEmployeeId:rohit.eid,expectedOwners:{[chain.id]:old,[chain2.id]:old}});
 assert.equal(chainedBulk.status,200);assert.equal(chainedBulk.body.data.length,2);
 for(const parent of [chain,chain2]){const [first]=await stepsFor(parent.id);await chainExec.completeStep(rohit.eid,first.id,{inputData:{status:'Completed'}});}
 const [children]=await pool.query('SELECT creator_id,task_owner_id FROM fms_instances WHERE fms_manager_id=?',[targetManager]);assert.equal(children.length,2);assert.ok(children.every(child=>child.creator_id===old&&child.task_owner_id===rohit.eid));
 console.log('PASS: bulk ownership for two orders carries into both automatically started successor FMS instances.');
 // One atomic batch can span independent FMS processes.
 const [childIds]=await pool.query('SELECT id FROM fms_instances WHERE fms_manager_id=?',[targetManager]);
 const childId=childIds[0].id;
 const batchBefore=[await stepsFor(untouched),await stepsFor(childId)];
 const batch=await call(admins[0],{instanceIds:[untouched,childId],taskOwnerEmployeeId:fixed.eid,expectedOwners:{[untouched]:old,[childId]:rohit.eid}});
 assert.equal(batch.status,200,JSON.stringify(batch.body));assert.equal(batch.body.data.length,2);
 const [batchInstances]=await pool.query('SELECT id,creator_id,task_owner_id FROM fms_instances WHERE id IN (?)',[[untouched,childId]]);
 assert.ok(batchInstances.every(instance=>instance.creator_id===old&&instance.task_owner_id===fixed.eid));
 assert.deepEqual([await stepsFor(untouched),await stepsFor(childId)],batchBefore,'Bulk assignment must preserve all step states and completions');
 console.log('PASS: one bulk request updates two FMS processes atomically while preserving creators and step history.');
 console.log('PASS: admin-only owner transfer, original deleted creator/history preserved, active linked-user validation, stale/batch rollback guards, no duplicate audit on retry, unchanged unselected FMS and explicit doers, new owner task visibility/authorization, Office EM and dashboard history isolation, next-step notifications, chained ownership.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
 if(server)await new Promise(resolve=>server.close(resolve));
 if(managers.length){await pool.query('DELETE FROM audit_logs WHERE entity_type=\'fms_instance\' AND entity_id IN (SELECT id FROM fms_instances WHERE fms_manager_id IN (?))',[managers]);await pool.query('DELETE FROM fms_instance_steps WHERE instance_id IN (SELECT id FROM fms_instances WHERE fms_manager_id IN (?))',[managers]);await pool.query('DELETE FROM fms_instances WHERE fms_manager_id IN (?)',[managers]);await pool.query('DELETE FROM fms_steps WHERE fms_id IN (?)',[managers]);await pool.query('DELETE FROM fms_managers WHERE id IN (?)',[managers]);}
 if(employees.length)await pool.query('DELETE FROM employees WHERE id IN (?)',[employees]);if(users.length)await pool.query('DELETE FROM users WHERE id IN (?)',[users]);
 if(before){assert.equal(await snapshot(),before,'Existing FMS data or audit changed');console.log('PASS: existing definitions, creators, completions and audit unchanged; disposable fixtures removed; no real notifications sent.');}
 await pool.end();
});
