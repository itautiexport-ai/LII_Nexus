const assert=require('node:assert/strict');
const {previousNoteReader}=require('../dist/modules/fms/application/services/FmsPreviousNotes');
const {FmsExecutionService}=require('../dist/modules/fms/application/services/FmsExecutionService');
const file={fileUrl:'/uploads/spec.pdf',fileName:'spec.pdf'};
const rows=[
 {instanceId:'order-a',instanceStepId:'first',stepId:'first',sequenceOrder:1,stepName:'First',inputData:JSON.stringify({notes:[{id:'n',text:'Please check drawing',authorName:'First user'}]}),doerEmployeeIds:['user-a'],status:'Completed',stepStatus:'Completed',formData:{drawing:file},timelineHours:1},
 {instanceId:'order-a',instanceStepId:'next',stepId:'next',sequenceOrder:2,stepName:'Next',inputData:{},doerEmployeeIds:['user-b'],status:'In Progress',stepStatus:'In Progress',formData:{drawing:file},timelineHours:1},
 {instanceId:'order-b',instanceStepId:'unrelated',stepId:'unrelated',sequenceOrder:1,stepName:'Other',inputData:{notes:[{text:'PRIVATE unrelated order'}]},doerEmployeeIds:['outsider'],status:'Completed',formData:{},timelineHours:1},
 {instanceId:'order-a',instanceStepId:'future',stepId:'future',sequenceOrder:3,stepName:'Later',inputData:{comments:'future note'},doerEmployeeIds:['user-c'],status:'Pending',formData:{drawing:file},timelineHours:1}
];
(async()=>{const original=JSON.stringify(rows),read=previousNoteReader(rows);assert.equal(read(rows[0]).length,0);assert.equal(read(rows[1]).length,1);assert.equal(read(rows[1])[0].text,'Please check drawing');assert.ok(!JSON.stringify(read(rows[1])).includes('PRIVATE'));assert.ok(!JSON.stringify(read(rows[1])).includes('future note'));assert.equal(JSON.stringify(rows),original);
const service=new FmsExecutionService({query:async()=>[rows]});const result=await service.getMyPendingTasks('user-b',{statusFilter:'all'});assert.equal(result.items.length,1);assert.equal(result.items[0].previousNotes.length,1);assert.deepEqual(result.items[0].formData.drawing,file);assert.equal((await service.getMyPendingTasks('no-access',{statusFilter:'all'})).items.length,0);
const admin=await service.getInstancesByManagerId('manager',null,true);assert.equal(admin.find(i=>i.id==='order-a').steps.find(s=>s.id==='next').previousNotes.length,1);assert.equal(JSON.stringify(rows),original);console.log('PASS: next-user notes + form attachment, same-instance/earlier-step scope, admin visibility, outsider excluded, original history unchanged. No DB writes.');})().catch(error=>{console.error(error);process.exitCode=1});
