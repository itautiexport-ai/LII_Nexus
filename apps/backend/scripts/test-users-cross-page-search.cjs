// Local-only regression: all writes are connection-local temporary tables.
const assert=require('node:assert/strict');
const mysql=require('mysql2/promise');
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {MySqlUserRepository}=require('../dist/modules/identity/infrastructure/repositories/MySqlUserRepository');
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host));
 assert.notEqual(process.env.NODE_ENV,'production');
 const db=await mysql.createConnection({host:env.db.host,port:env.db.port,user:env.db.user,password:env.db.password,database:env.db.name});
 try {
 for(const table of ['users','employees','departments','designations']) await db.query(`CREATE TEMPORARY TABLE search_test_${table} LIKE ${table}`);
 await db.query('CREATE TEMPORARY TABLE search_test_linked LIKE employees');
 const adapter={query:(sql,values)=>db.query(sql.replace(/FROM employees linked/g,'FROM search_test_linked linked').replace(/\b(users|employees|departments|designations)\b/g,'search_test_$1'),values)};
 const repo=new MySqlUserRepository(adapter);
 for(let i=0;i<85;i++) await db.query('INSERT INTO search_test_users (id,email,full_name,password_hash,status,created_at) VALUES (?,?,?,?,?,?)',[`search-user-${i}`,`test${i}@example.invalid`,i===0?'Cross Page Needle':`Test User ${i}`,'synthetic-not-a-login','active',`2020-01-01 00:00:${String(i%60).padStart(2,'0')}`]);
 await db.query("UPDATE search_test_users SET created_at='2000-01-01' WHERE id='search-user-0'");
 const first=await repo.list({page:1,pageSize:50}); assert.equal(first.total,85); assert.equal(first.items.length,50); assert.ok(!first.items.some(x=>x.id==='search-user-0'));
 const found=await repo.list({page:1,pageSize:50,search:'  CROSS   page needle  '}); assert.equal(found.total,1); assert.equal(found.items[0].id,'search-user-0');
 const second=await repo.list({page:2,pageSize:50});assert.equal(second.items.length,35);assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,85);
 await db.query("INSERT INTO search_test_departments (id,name) VALUES ('search-dept','Search Department')");
 await db.query("INSERT INTO search_test_designations (id,title) VALUES ('search-title','Search Executive')");
 await db.query("INSERT INTO search_test_employees (id,user_id,employee_code,full_name,department_id,designation_id) VALUES ('search-employee','search-user-0','SEARCH001','Current Linked Name','search-dept','search-title')");
 await db.query("INSERT INTO search_test_employees (id,user_id,employee_code,full_name,deleted_at) VALUES ('search-old-employee','search-user-0','OLD001','Outdated Linked Name',NOW())");
 await db.query('INSERT INTO search_test_linked SELECT * FROM search_test_employees');
 for(const search of ['current linked name','SEARCH001','search department','search executive']) assert.equal((await repo.list({page:1,pageSize:50,search})).total,1);
 assert.equal((await repo.list({page:1,pageSize:50,departmentId:'search-dept'})).total,1);
 assert.equal((await repo.list({page:1,pageSize:50,search:'outdated linked name'})).total,0);
 assert.equal((await repo.list({page:1,pageSize:50})).total,85);
 const ordered=await repo.list({page:1,pageSize:50,sortBy:'fullName',sortDirection:'asc'});
 assert.equal(ordered.items[0].fullName,'Current Linked Name');
 assert.equal((await repo.list({page:1,pageSize:50,search:'%'})).total,0);
 assert.equal((await repo.list({page:1,pageSize:50,search:'_'})).total,0);
 assert.equal((await repo.list({page:1,pageSize:50,search:"' OR 1=1 --"})).total,0);
 assert.equal((await repo.list({page:1,pageSize:50,sortBy:'__proto__'})).total,85);
 console.log('PASS: cross-page search, filtered totals, stable pagination, current linked names, department/designation/code search, literal wildcards and sort allowlist. Temporary fixtures only.');
 }finally{await db.end();}
})().catch(e=>{console.error(e.code||e.message);process.exitCode=1}).finally(()=>pool.end());
