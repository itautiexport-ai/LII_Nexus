require('express-async-errors');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const express = require('express');
const { pool } = require('../dist/infrastructure/database/mysql/connection');
const { env } = require('../dist/config/env');
const { JwtService } = require('../dist/infrastructure/security/jwt.service');
const { evaluationEmployeeScope } = require('../dist/modules/performance-evaluation/application/services/EvaluationEmployeeScope');
const { performanceEvaluationService } = require('../dist/modules/performance-evaluation/application/services/PerformanceEvaluationService');
const { officeEmService } = require('../dist/modules/reports/application/services/OfficeEmService');
const { MySqlUserRepository } = require('../dist/modules/identity/infrastructure/repositories/MySqlUserRepository');
const { MySqlEmployeeRepository } = require('../dist/modules/organization/infrastructure/repositories/MySqlEmployeeRepository');
const { performanceEvaluationRouter } = require('../dist/modules/performance-evaluation/interfaces/http/router');
const ids = { users: [], employees: [], departments: [], designations: [], roles: [] };
let server, before;
const originalReport = officeEmService.generateGapScoreReport;
const tables = ['users','employees','departments','designations','roles','user_roles','hod_evaluations','hr_evaluations','fms_instances','fms_instance_steps','audit_logs'];
async function snapshot() { const rows = []; for (const table of tables) rows.push((await pool.query('SELECT * FROM '+table+' ORDER BY 1'))[0]); return createHash('sha256').update(JSON.stringify(rows)).digest('hex'); }
(async () => {
  assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host) && env.nodeEnv !== 'production', 'Local DB only');
  before = await snapshot();
  const prefix = 'Scope-'+randomUUID().slice(0,8);
  for (const label of ['Assembly','Accounts']) { const id=randomUUID();ids.departments.push(id);await pool.query('INSERT INTO departments(id,name) VALUES(?,?)',[id,prefix+label]); }
  const [depA,depB]=ids.departments;
  const designation=randomUUID();ids.designations.push(designation);await pool.query("INSERT INTO designations(id,title) VALUES(?,?)",[designation,prefix+' HOD']);
  const role=randomUUID();ids.roles.push(role);await pool.query("INSERT INTO roles(id,name,is_system_role) VALUES(?,'System Admin',1)",[role]).catch(async e=>{ if(e.code!=='ER_DUP_ENTRY')throw e;ids.roles.pop(); });
  const [adminRole]=await pool.query("SELECT id FROM roles WHERE name='System Admin'");
  async function person(label,dept,status='active') {
    const uid=randomUUID(),eid=randomUUID(),email=uid+'@evaluation-fixture.invalid';ids.users.push(uid);ids.employees.push(eid);
    await pool.query('INSERT INTO users(id,email,password_hash,full_name,status) VALUES(?,?,?,?,?)',[uid,email,'unusable-fixture',prefix+label,status]);
    await pool.query('INSERT INTO employees(id,employee_code,full_name,user_id,department_id,designation_id,status) VALUES(?,?,?,?,?,?,?)',[eid,'E-'+eid.slice(0,8),prefix+label,uid,dept,designation,status]);
    return {uid,eid,email,name:prefix+label};
  }
  const hod=await person('HOD',depA), target=await person('Employee',depA), other=await person('Other',depB), missing=await person('NoDepartment',null), inactive=await person('Inactive',depA,'inactive'), admin=await person('Admin',null);
  await pool.query("INSERT INTO user_roles(user_id,role_id,scope_type,scope_id) VALUES(?,?,'global','')",[admin.uid,adminRole[0].id]);
  const deleted=randomUUID();ids.employees.push(deleted);await pool.query("INSERT INTO employees(id,employee_code,full_name,user_id,status,deleted_at) VALUES(?,?,?,?,'inactive',UTC_TIMESTAMP())",[deleted,'D-'+deleted.slice(0,8),'Keep historical name',target.uid]);
  const scope=await evaluationEmployeeScope.list(hod.uid);assert.deepEqual(scope.map(e=>e.id),[target.eid]);
  assert.deepEqual(await evaluationEmployeeScope.list(missing.uid),[]);
  assert.ok((await evaluationEmployeeScope.list(admin.uid)).some(e=>e.id===other.eid));
  await assert.rejects(evaluationEmployeeScope.list(inactive.uid),e=>e.statusCode===403);
  const app=express();app.use(express.json());app.use('/evaluation',performanceEvaluationRouter);app.use((err,req,res,next)=>res.status(err.statusCode||500).json({error:err.message}));
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  async function call(actor,path,body) { const token=actor&&JwtService.signAccessToken({sub:actor.uid,email:actor.email,roles:[]});const r=await fetch(`http://127.0.0.1:${server.address().port}/evaluation${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()}; }
  assert.equal((await call(null,'/employees')).status,401);
  assert.deepEqual((await call(hod,'/employees')).body.data.map(e=>e.id),[target.eid]);
  const data={employeeId:other.eid,evaluationPeriod:'2099-W01',score:4};
  const quiet=console.error;console.error=()=>{};try{assert.equal((await call(hod,'/hod',data)).status,403);}finally{console.error=quiet;}
  assert.equal((await call(hod,'/hod',{...data,employeeId:target.eid})).status,201);
  const [history]=await pool.query('SELECT * FROM hod_evaluations WHERE employee_id=?',[target.eid]);
  const userRepo=new MySqlUserRepository(),employeeRepo=new MySqlEmployeeRepository();
  await userRepo.update(target.uid,{fullName:prefix+' Renamed From User'});
  assert.equal((await employeeRepo.findById(target.eid)).fullName,prefix+' Renamed From User');
  assert.equal((await employeeRepo.findById(deleted)),null);
  assert.equal((await pool.query('SELECT full_name FROM employees WHERE id=?',[deleted]))[0][0].full_name,'Keep historical name');
  await employeeRepo.update(target.eid,{fullName:prefix+' Renamed From Employee'});
  assert.equal((await userRepo.findById(target.uid)).fullName,prefix+' Renamed From Employee');
  // Emulate a previously unsynchronized employee name: reads use the current linked user.
  await pool.query('UPDATE employees SET full_name=? WHERE id=?',['Legacy stale name',target.eid]);
  const renamed=await employeeRepo.list({page:1,pageSize:500,search:prefix+' Renamed From Employee'});
  assert.equal(renamed.items.find(e=>e.id===target.eid).fullName,prefix+' Renamed From Employee');assert.equal(renamed.total,1);
  assert.equal((await call(hod,'/employees')).body.data[0].fullName,prefix+' Renamed From Employee');
  assert.equal((await call(hod,'/hod')).body.data[0].employee_name,prefix+' Renamed From Employee');
  officeEmService.generateGapScoreReport=async()=>({finalGapScore:-5});
  assert.equal((await call(hod,'/list')).body.data[0].fullName,prefix+' Renamed From Employee');
  await userRepo.update(hod.uid,{fullName:prefix+' HOD renamed'});
  assert.deepEqual((await evaluationEmployeeScope.list(hod.uid)).map(e=>e.id),[target.eid]);
  await employeeRepo.update(target.eid,{departmentId:depB});assert.deepEqual(await evaluationEmployeeScope.list(hod.uid),[]);
  await employeeRepo.update(target.eid,{departmentId:depA});
  assert.deepEqual((await pool.query('SELECT * FROM hod_evaluations WHERE employee_id=?',[target.eid]))[0],history,'Rename must not change history');
  // Force the second write to fail: neither identity name may change.
  const getConnection=pool.getConnection.bind(pool);pool.getConnection=async()=>{const c=await getConnection();const query=c.query.bind(c);c.query=async(sql,args)=>{if(String(sql).startsWith('UPDATE employees SET full_name'))throw new Error('fixture forced sync failure');return query(sql,args);};const release=c.release.bind(c);c.release=()=>{c.query=query;c.release=release;release();};return c;};
  try{await assert.rejects(userRepo.update(target.uid,{fullName:'Must rollback'}),/forced sync failure/);}finally{pool.getConnection=getConnection;}
  assert.equal((await userRepo.findById(target.uid)).fullName,prefix+' Renamed From Employee');
  await userRepo.update(target.uid,{fullName:prefix+' Renamed From Employee'});
  pool.getConnection=async()=>{const c=await getConnection();const query=c.query.bind(c);c.query=async(sql,args)=>{if(String(sql).startsWith('UPDATE users u JOIN employees'))throw new Error('fixture reverse sync failure');return query(sql,args);};const release=c.release.bind(c);c.release=()=>{c.query=query;c.release=release;release();};return c;};
  try{await assert.rejects(employeeRepo.update(target.eid,{fullName:'Reverse must rollback'}),/reverse sync failure/);}finally{pool.getConnection=getConnection;}
  assert.equal((await employeeRepo.findById(target.eid)).fullName,prefix+' Renamed From Employee');
  assert.equal((await userRepo.findById(target.uid)).fullName,prefix+' Renamed From Employee');
  console.log('PASS: authenticated HOD department dropdown/list/read/write scope, cross-department rejection, no-department empty, Admin access, inactive exclusion, live department/name changes.');
  console.log('PASS: user-to-employee and employee-to-user name sync, legacy mismatches searchable by current name, stable IDs, untouched history/deleted identities, transaction rollback.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  officeEmService.generateGapScoreReport=originalReport;
  if(server)await new Promise(resolve=>server.close(resolve));
  if(ids.employees.length){await pool.query('DELETE FROM hod_evaluations WHERE employee_id IN (?)',[ids.employees]);await pool.query('DELETE FROM employees WHERE id IN (?)',[ids.employees]);}
  if(ids.users.length){await pool.query('DELETE FROM user_roles WHERE user_id IN (?)',[ids.users]);await pool.query('DELETE FROM users WHERE id IN (?)',[ids.users]);}
  for(const table of ['departments','designations','roles'])if(ids[table].length)await pool.query('DELETE FROM '+table+' WHERE id IN (?)',[ids[table]]);
  if(before){assert.equal(await snapshot(),before,'Existing local data must be unchanged');console.log('PASS: disposable fixtures removed; existing profiles, FMS, evaluations and audit snapshots unchanged. No notifications sent.');}
  await pool.end();
});
