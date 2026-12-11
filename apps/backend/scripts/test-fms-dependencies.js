const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {FmsManagerService}=require('../dist/modules/fms/application/services/FmsManagerService');
const {FmsExecutionService}=require('../dist/modules/fms/application/services/FmsExecutionService');
const {FmsManagerController}=require('../dist/modules/fms/presentation/controllers/FmsManagerController');
const {FmsDependencyError}=require('../dist/modules/fms/application/services/FmsDependencyValidation');
const fmsIds=[];let before;
const snapshot=async()=>{const result=[];for(const table of ['fms_managers','fms_steps','fms_instances','fms_instance_steps']){const [rows]=await pool.query('SELECT * FROM '+table+' ORDER BY id');result.push(rows);}return createHash('sha256').update(JSON.stringify(result)).digest('hex');};
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local DB only');
 before=await snapshot();
 const manager=new FmsManagerService(pool),execution=new FmsExecutionService(pool);
 const notifications=[];execution.notificationService={notify:async data=>notifications.push(data)};
 const [employees]=await pool.query('SELECT id,user_id FROM employees WHERE user_id IS NOT NULL AND deleted_at IS NULL LIMIT 1');assert.equal(employees.length,1);
 const actor=employees[0];
 for(let i=0;i<3;i++){const id=randomUUID();fmsIds.push(id);await pool.query('INSERT INTO fms_managers(id,name,description) VALUES(?,?,?)',[id,'FMS dependency regression '+id,'Disposable local regression fixture']);}
 const dto=(stepName,deps=[])=>({stepName,doerEmployeeIds:[actor.id],timelineHours:1,timelineUnit:'hours',isSequential:true,dependsOnStepIds:deps});
 const missing=randomUUID();
 await assert.rejects(()=>manager.addStep(fmsIds[0],dto('Invalid',[missing])),FmsDependencyError);
 const first=await manager.addStep(fmsIds[0],dto('Step 5 fixture'));
 const next=await manager.addStep(fmsIds[0],dto('Step 6 fixture',[first.id]));
 await assert.rejects(()=>manager.updateStep(next.id,dto('Bad update',[first.id,missing])),FmsDependencyError);
 await assert.rejects(()=>manager.updateStep(next.id,dto('Self',[next.id])),FmsDependencyError);
 assert.deepEqual((await manager.getSteps(fmsIds[0]))[1].dependsOnStepIds,[first.id]);
 await assert.rejects(()=>manager.deleteStep(first.id),FmsDependencyError);
 const external=await manager.addStep(fmsIds[1],dto('Valid external dependency',[first.id]));
 await assert.rejects(()=>manager.deleteFms(fmsIds[0]),FmsDependencyError);
 const [stillThere]=await pool.query('SELECT id FROM fms_managers WHERE id=?',[fmsIds[0]]);assert.equal(stillThere.length,1);
 // Reproduce the VPS configuration without modifying any real process.
 await pool.query('UPDATE fms_steps SET depends_on_step_ids=? WHERE id=?',[JSON.stringify([missing,first.id]),next.id]);
 await assert.rejects(()=>execution.startFmsInstance(fmsIds[0],{referenceTitle:'Must not start',creatorId:actor.id}),FmsDependencyError);
 const [none]=await pool.query('SELECT id FROM fms_instances WHERE fms_manager_id=?',[fmsIds[0]]);assert.equal(none.length,0);
 await manager.updateStep(next.id,dto('Step 6 fixture',[first.id]));
 const started=await execution.startFmsInstance(fmsIds[0],{referenceTitle:'Valid transition',creatorId:actor.id});
 let [steps]=await pool.query('SELECT * FROM fms_instance_steps WHERE instance_id=?',[started.id]);
 const firstInstance=steps.find(s=>s.fms_step_id===first.id),nextInstance=steps.find(s=>s.fms_step_id===next.id);
 assert.equal(firstInstance.status,'In Progress');assert.equal(nextInstance.status,'Pending');
 await execution.completeStep(actor.id,firstInstance.id,{inputData:{status:'Completed'}});
 [steps]=await pool.query('SELECT * FROM fms_instance_steps WHERE instance_id=?',[started.id]);
 assert.equal(steps.find(s=>s.id===nextInstance.id).status,'In Progress');
 assert.ok(notifications.some(n=>n.referenceId===nextInstance.id));
 const myTasks=await execution.getMyPendingTasks(actor.id,{statusFilter:'under_process'});
 assert.ok(myTasks.items.some(t=>t.id===nextInstance.id||t.instanceStepId===nextInstance.id));
 const cross=await execution.startFmsInstance(fmsIds[1],{referenceTitle:'External prerequisite',creatorId:actor.id});
 const [crossSteps]=await pool.query('SELECT status FROM fms_instance_steps WHERE instance_id=?',[cross.id]);assert.equal(crossSteps[0].status,'In Progress');
 const target=await manager.addStep(fmsIds[2],dto('Concurrent prerequisite'));
 const raced=await Promise.allSettled([manager.addStep(fmsIds[2],dto('Concurrent dependent',[target.id])),manager.deleteStep(target.id)]);
 assert.equal(raced.filter(x=>x.status==='fulfilled').length,1);
 const remaining=await manager.getSteps(fmsIds[2]);const known=new Set(remaining.map(s=>s.id));assert.ok(remaining.every(s=>s.dependsOnStepIds.every(id=>known.has(id))));
 const res={statusCode:200,status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
 await new FmsManagerController(manager).addStep({params:{fmsId:fmsIds[2]},body:dto('Bad endpoint',[missing])},res);
 assert.equal(res.statusCode,409);assert.match(res.body.message,/Missing dependency/);
 console.log('PASS: missing/self dependency rejected; referenced step/process deletion blocked; invalid start leaves no partial instance; completing predecessor activates successor and Action Needed with notification; valid cross-FMS dependency preserved; concurrent save/delete stays consistent; actionable HTTP validation message.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
 if(fmsIds.length){await pool.query('DELETE FROM fms_instance_steps WHERE instance_id IN (SELECT id FROM fms_instances WHERE fms_manager_id IN (?))',[fmsIds]);await pool.query('DELETE FROM fms_instances WHERE fms_manager_id IN (?)',[fmsIds]);await pool.query('DELETE FROM fms_steps WHERE fms_id IN (?)',[fmsIds]);await pool.query('DELETE FROM fms_managers WHERE id IN (?)',[fmsIds]);}
 if(before){assert.equal(await snapshot(),before,'Existing FMS data changed');console.log('PASS: existing FMS definitions, instance history and statuses unchanged; fixtures removed; external notifications mocked.');}
 await pool.end();
});
