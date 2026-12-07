// Mocked AI integration: no external API requests, task writes or notifications.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {JarvisService}=require('../dist/modules/jarvis/application/services/JarvisService');
const {JarvisController}=require('../dist/modules/jarvis/presentation/controllers/JarvisController');
const originalQuery=pool.query,originalFetch=global.fetch;
const admin=randomUUID(),ordinary=randomUUID(),employee=randomUUID();
const actor={userId:admin,roles:['System Admin']};
let writes=0,delegated,assigned;
pool.query=async(sql,params=[])=>{
 if(/role_name/.test(sql))return [[{role_name:params[0]===admin?'System Admin':'Employee',email:'test@example.com'}]];
 if(/SELECT id FROM employees WHERE user_id/.test(sql))return [[{id:employee}]];
 if(/SELECT DISTINCT p\./.test(sql))return [[{key:'delegation.task.create'}]];
 if(/SELECT r.name FROM roles/.test(sql))return [[{name:'System Admin'}]];
 throw new Error('Unexpected DB query in mocked test: '+sql.slice(0,80));
};
(async()=>{
 const service=new JarvisService();
 service.delegationService={create:async(...args)=>{writes++;delegated=args;return {id:'delegation',title:args[0].title,dueDate:args[0].dueDate,priority:args[0].priority};}};
 service.checklistService={createChecklist:async(...args)=>{writes++;assigned=args;return {id:'checklist'};}};
 const future='2099-02-28';
 const tool=(name,args,who=actor)=>service.executeTool(name,args,who,[],{target:null});
 const delegation={assigneeEmployeeId:randomUUID(),title:'x'.repeat(500),dueDate:future,priority:'high'};
 for(const name of ['create_delegation','assign_checklist']){
  const denied=await tool(name,{}, {userId:ordinary,roles:['System Admin']});assert.equal(denied.success,false);
 }
 assert.equal(writes,0);
 assert.equal((await tool('create_delegation',{...delegation,title:'x'.repeat(501)})).success,false);
 assert.equal((await tool('create_delegation',{...delegation,dueDate:'2099-02-30'})).success,false);
 assert.equal((await tool('create_delegation',{...delegation,priority:undefined})).success,false);
 assert.equal((await tool('create_delegation',delegation)).success,true);
 assert.equal(delegated[1],admin);assert.equal(delegated[2],true);assert.equal(delegated[0].title.length,500);
 const checklist={assigneeEmployeeId:randomUUID(),taskName:'Fixture',plannedDate:future,priority:'High',frequency:'Fortnightly'};
 assert.equal((await tool('assign_checklist',{...checklist,plannedDate:'2099-02-30'})).success,false);
 assert.equal((await tool('assign_checklist',{...checklist,frequency:undefined})).success,false);
 assert.equal((await tool('assign_checklist',checklist)).success,true);
 assert.equal(assigned[0].plannedDate,'2099-02-28T03:30:00.000Z');assert.equal(assigned[0].assignBy,employee);
 service.getApiKey=async()=>'';
 global.fetch=()=>{throw new Error('External API must not be used');};
 assert.equal((await service.chat([{role:'user',content:'Hi'}],actor)).requiresApiKey,true);
 service.getApiKey=async()=>'fixture-key';service.getCachedEmployees=async()=>[];
 assert.equal((await service.chat([{role:'user',content:'Open costing tracker'}],actor)).navigateTo.path,'/admin/costing/tracker');
 let round=0;
 global.fetch=async()=>({ok:true,json:async()=>({candidates:[{content:{parts:round++===0?[{functionCall:{name:'navigate_to_module',args:{moduleKey:'task_center'}}}]:[{text:'Opened task center.'}]}}]})});
 const chat=await service.chat([{role:'user',content:'Take me to my task center please'}],actor);
 assert.equal(chat.navigateTo.path,'/admin/task-center');assert.equal(chat.actionsExecuted.length,1);
 // Controller must take actor identity from authenticated server state.
 let captured;
 const controller=new JarvisController({chat:async(m,a)=>{captured=a;return {reply:'OK'}},saveApiKey:async()=>{throw new Error('must not save')}});
 const res={statusCode:200,status(n){this.statusCode=n;return this},json(x){this.body=x;return this}};
 await controller.chat({user:{sub:ordinary,roles:['Employee']},body:{messages:[{role:'user',content:'Hi'}],userId:admin}},res);
 assert.equal(captured.userId,ordinary);
 await controller.saveConfig({user:{sub:ordinary,roles:['Employee']},body:{apiKey:'fixture'}},res);assert.equal(res.statusCode,403);
 assert.equal(writes,2);
 console.log('PASS: mocked Kiki tools, admin creation checks, spoofed-role denial, 500-character validation, valid IST dates/frequencies, config restriction, missing-key state, navigation and Gemini tool round-trip; no real writes/uploads/API calls.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{pool.query=originalQuery;global.fetch=originalFetch;await pool.end();});
