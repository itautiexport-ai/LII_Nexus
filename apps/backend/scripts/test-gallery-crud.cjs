'use strict';
require('express-async-errors');
const assert=require('node:assert/strict'),http=require('node:http'),express=require('express');
const fs=require('node:fs'),path=require('node:path');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {JwtService}=require('../dist/infrastructure/security/jwt.service');
const {CatalogueProductService}=require('../dist/modules/catalogue/application/services/CatalogueProductService');
const {errorHandlerMiddleware}=require('../dist/shared/middlewares/error-handler.middleware');
const {resolveModuleCrudAccess}=require('../dist/shared/utils/moduleCrud');
const router=require('../dist/modules/catalogue/presentation/routes/catalogueProduct.routes').default;
const role=action=>'CRUD: Laxmi Gallery -> '+action;
const saved={query:pool.query,getConnection:pool.getConnection};
const original={};for(const key of ['list','get','create','update','remove'])original[key]=CatalogueProductService.prototype[key];
let roles=['Merchant'],createdArgs,server;
const uid='00000000-0000-4000-8000-000000000001';
(async()=>{
 pool.query=async sql=>{
  if(sql.includes('SELECT r.name')&&sql.includes('JOIN user_roles'))return [roles.map(name=>({name}))];
  if(sql.includes('FROM users u'))return [roles.map(role_name=>({role_name,email:'fixture@example.invalid'}))];
  throw Error('Unexpected database query in isolated test');
 };
 CatalogueProductService.prototype.list=async()=>[];
 CatalogueProductService.prototype.get=async id=>({id,createdBy:'other-owner'});
 CatalogueProductService.prototype.create=async(...args)=>{createdArgs=args;return {product:{id:'fixture'},alreadyImported:false}};
 CatalogueProductService.prototype.update=async()=>({id:'fixture'});
 CatalogueProductService.prototype.remove=async()=>{};
 const app=express();app.use(express.json());app.use('/catalogue',router);app.use(errorHandlerMiddleware);
 server=http.createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const token=JwtService.signAccessToken({sub:uid,email:'fixture@example.invalid',roles:['System Admin']});
 async function request(method,route,expected,body={}) {
  const response=await fetch(base+'/catalogue'+route,{method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body)})});
  assert.equal(response.status,expected,method+' '+route);await response.arrayBuffer();
 }
 await request('GET','/products',200);await request('POST','/products',201);await request('PUT','/products/fixture',200);await request('DELETE','/products/fixture',403);
 roles=[role('Read')];
 await request('GET','/products',200);await request('POST','/products',403);await request('PUT','/products/fixture',403);await request('POST','/images',403);await request('POST','/products/bulk-delete',403);
 roles=[role('Write')];
 await request('POST','/products',201);await request('PUT','/products/fixture',403);await request('POST','/products/import',201,{legacyId:'sourcewiz:fixture',product:{}});assert.equal(createdArgs[3],false);
 roles=[role('Edit')];
 await request('PUT','/products/fixture',200);await request('POST','/products',403);await request('POST','/images',400);
 roles=[role('Configured')];await request('GET','/products',403);await request('POST','/products',403);
 roles=[role('Delete')];await request('DELETE','/products/fixture',403);
 roles=['System Admin',role('Configured')];await request('DELETE','/products/fixture',200);await request('POST','/products',201);
 const unauth=await fetch(base+'/catalogue/products');assert.equal(unauth.status,401);await unauth.arrayBuffer();
 CatalogueProductService.prototype.update=original.update;roles=[role('Edit')];
 await assert.rejects(()=>new CatalogueProductService().update('fixture',{},uid),/Only the creator or System Admin/);
 CatalogueProductService.prototype.create=original.create;
 let updates=0;
 const old={sku:'00042',name:'Fixture',image:'/uploads/old.png',images:[],source:{key:'sourcewiz:fixture'}};
 const row={id:'fixture',created_by:uid,legacy_import_key:'key',product_json:JSON.stringify(old)};
 pool.getConnection=async()=>({query:async(sql)=>{
   if(sql.includes('GET_LOCK'))return [[{acquired:1}]];
   if(sql.includes('RELEASE_LOCK'))return [[{released:1}]];
   if(sql.includes('SELECT * FROM catalogue_products'))return [[row]];
   if(sql.startsWith('UPDATE')){updates++;return [{affectedRows:1}]}
   throw Error('Unexpected SQL in import fixture');
 },beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release(){}});
 const data={...old,image:'/uploads/new.png',images:[{url:'/uploads/new.png'}]};
 const service=new CatalogueProductService();
 await assert.rejects(()=>service.importSourcewiz(data,uid,'sourcewiz:fixture','key',false),/Edit permission/);assert.equal(updates,0);
 await service.importSourcewiz(old,uid,'sourcewiz:fixture','key',false);assert.equal(updates,0);
 await service.importSourcewiz(data,uid,'sourcewiz:fixture','key',true);assert.ok(updates>0);
 assert.equal(row.product_json,JSON.stringify(old));
 assert.equal(fs.readFileSync(path.resolve('../frontend/src/shared/utils/moduleCrud.ts'),'utf8'),fs.readFileSync(path.resolve('src/shared/utils/moduleCrud.ts'),'utf8'));
 assert.equal(resolveModuleCrudAccess({email:'fixture@example.invalid',roles:['Merchant']},'Laxmi Gallery').canWrite,true);
 console.log('PASS: real local HTTP routes + auth use fresh mocked roles; legacy, Read/Write/Edit/deny-all, uploads/bulk-delete; System Admin-only Delete; creator checks; Write-only import cannot enrich existing products; frontend/backend policy parity. No real DB or uploaded-file writes.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
 if(server)await new Promise(resolve=>server.close(resolve));
 pool.query=saved.query;pool.getConnection=saved.getConnection;for(const [key,value]of Object.entries(original))CatalogueProductService.prototype[key]=value;await pool.end();
});
