const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const {env} = require('../dist/config/env');
const {pool} = require('../dist/infrastructure/database/mysql/connection');
const {JwtService} = require('../dist/infrastructure/security/jwt.service');
const {FinishingRecipeRepository} = require('../dist/modules/finishing/infrastructure/repositories/FinishingRecipeRepository');
const router = require('../dist/modules/finishing/presentation/routes/finishingRecipe.routes').default;
const repo = new FinishingRecipeRepository();
const ids = [], files = [];
let server, before;
const snapshot = async () => {
 const [recipes] = await pool.query('SELECT * FROM finishing_recipes ORDER BY id');
 const [steps] = await pool.query('SELECT * FROM finishing_recipe_steps ORDER BY id');
 return createHash('sha256').update(JSON.stringify([recipes,steps])).digest('hex');
};
(async () => {
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host) && env.nodeEnv !== 'production','Local DB only');
 before = await snapshot();
 const [users] = await pool.query('SELECT id,email FROM users WHERE deleted_at IS NULL LIMIT 2');
 const [admins] = await pool.query(`SELECT u.id,u.email FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.deleted_at IS NULL AND r.name IN ('System Admin','Admin','System Administrator') LIMIT 1`);
 assert.equal(users.length,2); assert.ok(admins.length,'An existing local admin is required');
 const app = express(); app.use(express.json()); app.use('/api/v1',router);
 app.use('/uploads',express.static(path.resolve('uploads')));
 app.use((err,req,res,next)=>res.status(err.statusCode || 500).json({error:err.message}));
 server = app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const origin = `http://127.0.0.1:${server.address().port}`;
 const auth = user => ({Authorization:'Bearer '+JwtService.signAccessToken({sub:user.id,email:user.email,roles:[]})});
 const call = async (method,url,user,body) => {
  const res = await fetch(origin+'/api/v1'+url,{method,headers:{...auth(user),'Content-Type':'application/json'},body:body ? JSON.stringify(body) : undefined});
  return {status:res.status,body:await res.json()};
 };
 const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1kAAAAASUVORK5CYII=','base64');
 const upload = async (bytes,type,user=users[0]) => {
  const form = new FormData(); form.append('file',new Blob([bytes],{type}),'swatch.png');
  const res = await fetch(origin+'/api/v1/finishing-recipes/upload-swatch',{method:'POST',headers:user?auth(user):{},body:form});
  return {status:res.status,body:await res.json()};
 };
 const uploaded = await upload(png,'image/png'); assert.equal(uploaded.status,200);
 const image = uploaded.body.data.fileUrl; files.push(path.resolve('.'+image));
 const imageResponse = await fetch(origin+image);
 assert.equal(imageResponse.status,200); assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),png);
 assert.equal((await upload(png,'image/png',null)).status,401);
 assert.equal((await upload(Buffer.from('text'),'text/plain')).status,400);
 assert.equal((await upload(Buffer.alloc(10*1024*1024+1),'image/png')).status,413);
 const payload = {itemCode:'FR regression '+randomUUID(),finishCode:'SAME-FINISH regression',createdOn:'2026-12-01',swatchImage:image,steps:[{stepNo:1,processMaterial:'Original'}]};
 const created = await call('POST','/finishing-recipes',users[0],payload);
 assert.equal(created.status,201,JSON.stringify(created.body)); const id=created.body.data.id; ids.push(id);
 const other = await call('POST','/finishing-recipes',users[0],{...payload,itemCode:'Other regression '+randomUUID()});
 assert.equal(other.status,201); ids.push(other.body.data.id);
 const original=await repo.findById(id), untouched=await repo.findById(ids[1]);
 for(const [i,actor] of [users[0],users[1],admins[0]].entries()) {
  const result = await call('PUT','/finishing-recipes/'+id,actor,{...payload,itemDescription:'Edited '+i,createdBy:actor.id,steps:[{stepNo:1,processMaterial:'Updated '+i},{stepNo:2,notes:'Next'}]});
  assert.equal(result.status,200); assert.equal(result.body.data.id,id);
  assert.equal(result.body.data.created_by,users[0].id); assert.equal(result.body.data.user_name,original.user_name);
  assert.equal(result.body.data.created_on,original.created_on); assert.equal(result.body.data.created_at,original.created_at);
  assert.equal(result.body.data.steps.length,2); assert.equal(result.body.data.swatch_image,image);
  const [count] = await pool.query('SELECT COUNT(*) n FROM finishing_recipes WHERE id IN (?)',[ids]);assert.equal(count[0].n,2);
 }
 assert.deepEqual(await repo.findById(ids[1]),untouched,'Same finish code must not select another FR');
 const noImage = {...payload};delete noImage.swatchImage;
 assert.equal((await call('PUT','/finishing-recipes/'+id,users[1],noImage)).body.data.swatch_image,image);
 assert.equal((await call('PUT','/finishing-recipes/'+id,admins[0],{...payload,swatchImage:null})).body.data.swatch_image,null);
 const beforeFailure = await repo.findById(id);
 await assert.rejects(()=>repo.update(id,{...payload,itemDescription:'Must roll back'},[{stepNo:1,processMaterial:'x'.repeat(1000)}]));
 assert.deepEqual(await repo.findById(id),beforeFailure,'Failed step update must roll back recipe and steps');
 assert.equal((await call('PUT','/finishing-recipes/'+randomUUID(),users[1],payload)).status,404);
 console.log('PASS: image upload + static retrieval, authentication, type/size errors; creator/other-user/admin edits keep FR ID, original creator/date and row count; same-code recipes stay separate; image preserve/remove and transaction rollback.');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
 if(server)await new Promise(resolve=>server.close(resolve));
 if(ids.length){await pool.query('DELETE FROM finishing_recipe_steps WHERE recipe_id IN (?)',[ids]);await pool.query('DELETE FROM finishing_recipes WHERE id IN (?)',[ids]);}
 for(const file of files)if(fs.existsSync(file))fs.unlinkSync(file);
 if(before){assert.equal(await snapshot(),before,'Existing recipes and steps must be unchanged');console.log('PASS: existing recipe data unchanged; test records and upload removed.');}
 await pool.end();
});
