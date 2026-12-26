const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const {apiCrudRule,moduleCrudDenial,MODULE_API_PREFIXES}=require('../dist/shared/utils/moduleCrudRoutes');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {JwtService}=require('../dist/infrastructure/security/jwt.service');
const {authMiddleware}=require('../dist/shared/middlewares/auth.middleware');
const express=require('express');
const role=(label,action)=>`CRUD: ${label} -> ${action}`;
const user=(label,action)=>({email:'isolated@example.invalid',roles:[role(label,'Configured'),role(label,action)]});
const labels=[...new Set(MODULE_API_PREFIXES.map(x=>x[1]))];
for(const label of labels){
 const prefix=MODULE_API_PREFIXES.filter(x=>x[1]===label).slice(-1)[0][0];
 const url='/api/v1/'+prefix+'/fixture';
 assert.equal(moduleCrudDenial({roles:['Merchant']},url,'DELETE'),null,'legacy policy must be untouched');
 assert.equal(moduleCrudDenial(user(label,'Read'),url,'GET'),null);
 assert.ok(moduleCrudDenial(user(label,'Read'),url,'POST'));
 assert.ok(moduleCrudDenial(user(label,'Read'),url,'PATCH'));
 assert.ok(moduleCrudDenial(user(label,'Read'),url,'DELETE'));
 assert.equal(moduleCrudDenial(user(label,'Write'),url,'POST'),null);
 assert.equal(moduleCrudDenial(user(label,'Edit'),url,'PATCH'),null);
 assert.equal(moduleCrudDenial({roles:['System Admin',role(label,'Configured')]},url,'DELETE'),null);
 assert.ok(moduleCrudDenial(user(label,'Configured'),url,'GET'));
}
for(const path of ['/reports/run','/costing/calculate-cft','/kpi-engine/validate-formula','/catalogue/export-photo-offer-excel'])assert.deepEqual(apiCrudRule(path,'POST').actions,['Read']);
for(const path of ['/fms-tasks/fixture/complete','/delegation/tasks/fixture/extension-response','/users/fixture/roles/role'])assert.deepEqual(apiCrudRule(path,path.startsWith('/users')?'DELETE':'POST').actions,['Edit']);
assert.ok(moduleCrudDenial(user('Administration','Read'),'/API/v1/USERS/fixture','PATCH'));
assert.equal(apiCrudRule('/orders-in-hand/fixture','PUT',{planningMonth:'2027-01'}).module,'Production Planning');
assert.equal(moduleCrudDenial({roles:[role('Administration','Configured'),'Menu: HR -> Attendance',role('HR','Read')]},'/employees','GET'),null);
assert.ok(moduleCrudDenial({roles:[role('Administration','Configured'),role('HR','Read')]},'/employees','GET'));
assert.equal(apiCrudRule('/catalogue/shipping-invoices','POST').module,'Shipping & Dispatch');
assert.equal(apiCrudRule('/catalogue/manpower-logs','POST').module,'HR');
assert.equal(apiCrudRule('/catalogue/live-manufacturing/stage','PUT').module,'Manufacturing Insight');
for(const path of ['/auth/login','/auth/refresh','/me/permissions','/notifications','/table-freeze-settings/fixture'])assert.equal(apiCrudRule(path,'GET'),null);
assert.equal(fs.readFileSync(require.resolve('../src/shared/utils/moduleCrudRoutes.ts'),'utf8'),fs.readFileSync(require.resolve('../../frontend/src/shared/utils/moduleCrudRoutes.ts'),'utf8'));
// Real HTTP auth middleware, stale admin JWT, fresh mocked roles. No application database writes.
const original=pool.query;let roles=[],server;
(async()=>{
 pool.query=async sql=>{assert.ok(sql.includes('JOIN user_roles'));return [roles.map(name=>({name}))]};
 const app=express();app.use(authMiddleware);app.use((_req,res)=>res.json({ok:true}));app.use((err,_req,res,_next)=>res.status(err.statusCode||500).json({message:err.message}));
 server=http.createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const token=JwtService.signAccessToken({sub:'fixture',email:'isolated@example.invalid',roles:['System Admin']});
 for(const label of labels){
  roles=user(label,'Read').roles;
  const prefix=MODULE_API_PREFIXES.filter(x=>x[1]===label).slice(-1)[0][0];
  for(const [method,status] of [['GET',200],['POST',403],['PATCH',403],['DELETE',403]]){
   const response=await fetch(`http://127.0.0.1:${server.address().port}/api/v1/${prefix}/fixture`,{method,headers:{authorization:'Bearer '+token}});
   assert.equal(response.status,status,`${label} ${method}`);await response.arrayBuffer();
  }
 }
 console.log(`PASS: ${labels.length} server module families; legacy access, fresh roles, read/create/edit/delete isolation, System Admin, shared catalogue ownership, read-only exports and task action classification. No database mutations.`);
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{pool.query=original;if(server)await new Promise(resolve=>server.close(resolve));await pool.end()});
