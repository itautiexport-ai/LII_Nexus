'use strict';
require('express-async-errors');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const {pool} = require('../dist/infrastructure/database/mysql/connection');
const {JwtService} = require('../dist/infrastructure/security/jwt.service');
const {apiCrudRule,moduleCrudDenial} = require('../dist/shared/utils/moduleCrudRoutes');
const router = require('../dist/modules/purchase/presentation/routes/purchase.routes').default;
const original = {query:pool.query,execute:pool.execute};
let server,roles=['Employee'],businessWrites=0;
(async()=>{
  pool.query=async sql=>{
    if(sql.includes('SELECT r.name')&&sql.includes('JOIN user_roles'))return [roles.map(name=>({name}))];
    if(sql.includes('FROM users u'))return [roles.map(role_name=>({role_name,email:'fixture@example.invalid'}))];
    throw Error('Unexpected query: no real DB allowed');
  };
  pool.execute=async()=>{businessWrites++;throw Error('Unexpected write');};
  const app=express();app.use(express.json());app.use('/api/v1/purchase',router);
  app.use((error,_req,res,_next)=>res.status(error.statusCode||500).json({message:error.message}));
  server=http.createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const token=JwtService.signAccessToken({sub:'fixture',email:'fixture@example.invalid',roles:['System Admin']});
  const base='http://127.0.0.1:'+server.address().port+'/api/v1/purchase';
  for(const resource of ['items','lookups','boms','job-orders','indents','purchase-orders','material-issues']){
    const response=await fetch(base+'/'+resource+'/fixture',{method:'DELETE',headers:{authorization:'Bearer '+token}});
    assert.equal(response.status,403,'Legacy non-admin delete must be blocked: '+resource);await response.arrayBuffer();
  }
  roles=['CRUD: Procurement and Inventory Management -> Read'];
  for(const [method,route] of [['POST','/items'],['PATCH','/items/fixture/workflow'],['POST','/barcodes/scan']]){
    const response=await fetch(base+route,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{}'});
    assert.equal(response.status,403);await response.arrayBuffer();
  }
  assert.equal(apiCrudRule('/purchase/boms','POST').module,'Production');
  assert.deepEqual(apiCrudRule('/purchase/job-orders','POST',{id:'existing'}).actions,['Edit']);
  assert.deepEqual(apiCrudRule('/purchase/purchase-orders','POST',{id:'existing'}).actions,['Edit']);
  assert.ok(moduleCrudDenial({roles:['CRUD: Production -> Read']},'/purchase/boms','POST'));
  assert.equal(moduleCrudDenial({roles:['CRUD: Business Partner Management -> Read']},'/purchase/lookups','GET'),null);
  assert.equal(businessWrites,0);
  console.log('PASS: new purchase routes reject every non-admin destructive endpoint; read-only procurement blocks writes/scanning; PPIC edits retain Production restrictions. Mock roles/SQL only; no database writes.');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
  if(server)await new Promise(resolve=>server.close(resolve));Object.assign(pool,original);await pool.end();
});
