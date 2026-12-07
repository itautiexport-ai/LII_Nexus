// Local-only integration regression; UUID fixtures are removed in finally.
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const {env}=require('../dist/config/env');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {MySqlCostingRepository}=require('../dist/modules/costing/infrastructure/MySqlCostingRepository');
const repo=new MySqlCostingRepository();
const sheetIds=[],requestIds=[];const bunch=randomUUID(),marker='Dashboard regression '+randomUUID();
let bunchCreated=false,before,server;
async function snapshot(){const [s]=await pool.query('SELECT * FROM cost_estimations ORDER BY id');const [r]=await pool.query('SELECT * FROM costing_request_items ORDER BY id');return createHash('sha256').update(JSON.stringify([s,r])).digest('hex');}
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local DB only');
 const baseline=await repo.getDashboardMetrics();before=await snapshot();
 for(let i=0;i<22;i++){
  const id=randomUUID();sheetIds.push(id);
  await pool.query('INSERT INTO cost_estimations(id,estimation_number,title,product_name,product_code,status,form_data) VALUES(?,?,?,?,?,?,?)',[id,'TEST-'+id,marker,'Shared product name','SAME-CODE',i<10?'Draft':i<20?'In Review':'Approved',JSON.stringify({imageUrl:'/uploads/costing/preserved.png',woodItems:[]})]);
 }
 await pool.query('INSERT INTO costing_request_bunches(id,bunch_code,merchant_name) VALUES(?,?,?)',[bunch,'TEST-'+bunch,marker]);bunchCreated=true;
 for(let i=0;i<5;i++){
  const id=randomUUID();requestIds.push(id);
  await pool.query('INSERT INTO costing_request_items(id,bunch_id,bunch_code,product_code,product_name,merchant_name,stage,estimation_id,estimation_number) VALUES(?,?,?,?,?,?,?,?,?)',[id,bunch,'TEST-'+bunch,'SAME-CODE','Shared product name',marker,i<3?'Approved':i===3?'Pending':'In Progress',i===0?sheetIds[20]:i===4?randomUUID():null,i===2?'TEST-'+sheetIds[20]:null]);
 }
 await pool.query('UPDATE cost_estimations SET costing_request_item_id=? WHERE id=?',[requestIds[1],sheetIds[20]]);
 const result=await repo.getDashboardMetrics();
 assert.equal(result.sheet_metrics.total,baseline.sheet_metrics.total+22);
 assert.equal(result.sheet_metrics.draft,baseline.sheet_metrics.draft+10);
 assert.equal(result.sheet_metrics.in_review,baseline.sheet_metrics.in_review+10);
 assert.equal(result.sheet_metrics.approved,baseline.sheet_metrics.approved+2);
 assert.equal(result.sheet_metrics.standalone,baseline.sheet_metrics.standalone+21);
 assert.equal(result.sheet_metrics.linked,baseline.sheet_metrics.linked+1);
 const rows=result.costing_sheets.filter(s=>sheetIds.includes(s.id));
 assert.equal(rows.length,22);assert.equal(new Set(rows.map(s=>s.id)).size,22);
 assert.equal(rows.filter(s=>s.request_item_id).length,1);
 const pending=result.requests_without_sheet.filter(r=>requestIds.includes(r.id));
 assert.deepEqual(new Set(pending.map(r=>r.id)),new Set(requestIds.slice(3)));
 assert.equal(result.metrics.total_requests,baseline.metrics.total_requests+5);
 assert.equal(result.metrics.total_bunches,baseline.metrics.total_bunches+1);
 // Both SKU and Merchant lists use the same read-only projection.
 const records=await repo.findAllCostingRecords();
 const saved=records.filter(r=>r.record_source==='sheet'&&sheetIds.includes(r.estimation_id));
 const unsaved=records.filter(r=>r.record_source==='request'&&requestIds.includes(r.request_item_id));
 assert.equal(saved.length,22);assert.equal(new Set(saved.map(r=>r.id)).size,22);
 assert.deepEqual(new Set(unsaved.map(r=>r.request_item_id)),new Set(requestIds.slice(3)));
 assert.equal(saved.filter(r=>r.merchant_folder_key==='unassigned').length,21);
 assert.ok(saved.every(r=>r.image_urls[0]==='/uploads/costing/preserved.png'));
 const byNumber=await repo.findAllCostingRecords('TEST-'+sheetIds[0]);assert.equal(byNumber.length,1);assert.equal(byNumber[0].estimation_id,sheetIds[0]);
 const drafts=await repo.findAllCostingRecords(undefined,'Draft');assert.equal(drafts.filter(r=>sheetIds.includes(r.estimation_id)).length,10);
 const batched=await repo.findAllCostingRecords(undefined,undefined,undefined,'TEST-'+bunch);assert.equal(batched.filter(r=>sheetIds.includes(r.estimation_id)||requestIds.includes(r.request_item_id)).length,3);
 const {buildCostingListRecords}=require('../dist/modules/costing/infrastructure/CostingListRecords');
 const isolated=buildCostingListRecords([
  {id:'a',status:'Draft',created_by:'same-author',merchant_name:' Merchant A ',form_data:JSON.stringify({imageUrls:['/a.png','/b.png'],buyerCode:'buyer'})},
  {id:'b',status:'Approved',created_by:'same-author',merchant_name:'Merchant B',form_data:'invalid JSON'},
  {id:'c',status:'In Review',created_by:'same-author',merchant_name:'merchant a',form_data:null},
  {id:'d',status:'Draft',created_by:'same-author',merchant_name:'   ',form_data:null}
 ],[]);
 assert.equal(isolated[0].id.startsWith('sheet:'),true);
 const keys=Object.fromEntries(isolated.map(r=>[r.estimation_id,r.merchant_folder_key]));
 assert.equal(keys.a,keys.c);assert.notEqual(keys.a,keys.b);assert.equal(keys.d,'unassigned');
 assert.deepEqual(isolated.find(r=>r.estimation_id==='a').image_urls,['/a.png','/b.png']);
 const express=require('express');const app=express();
 app.use('/costing',require('../dist/modules/costing/presentation/routes/costing.routes').default);
 app.use(require('../dist/shared/middlewares/error-handler.middleware').errorHandlerMiddleware);
 server=await new Promise(resolve=>{const handle=app.listen(0,'127.0.0.1',()=>resolve(handle));});
 const url=`http://127.0.0.1:${server.address().port}/costing/records`;
 assert.equal((await fetch(url)).status,401);
 const [users]=await pool.query("SELECT id,email FROM users WHERE deleted_at IS NULL AND status='active' LIMIT 1");
 const token=require('../dist/infrastructure/security/jwt.service').JwtService.signAccessToken({sub:users[0].id,email:users[0].email,roles:[]});
 const response=await fetch(url+'?search='+encodeURIComponent('TEST-'+sheetIds[0]),{headers:{Authorization:'Bearer '+token}});
 assert.equal(response.status,200);const body=await response.json();assert.equal(body.data.length,1);assert.equal(body.data[0].estimation_id,sheetIds[0]);
 console.log('PASS: unified SKU/Merchant records, all link directions, unassigned merchant, case-normalized folders independent of creator, multi-photo metadata, Draft/number/batch filters and authenticated read-only API.');
 const again=await repo.getDashboardMetrics();assert.deepEqual(again.sheet_metrics,result.sheet_metrics);
 assert.equal(result.sheet_metrics.total,result.sheet_metrics.draft+result.sheet_metrics.in_review+result.sheet_metrics.approved+result.sheet_metrics.rejected);
 console.log('PASS: 22 sheets (10 Draft, 10 In Review, 2 Approved); 21 standalone + 1 linked; forward/backward/number links do not multiply sheets; identical product names/codes stay distinct; unstarted and dangling requests stay separate; repeated reads stable.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
 if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 if(sheetIds.length)await pool.query('DELETE FROM cost_estimations WHERE id IN (?)',[sheetIds]);
 if(requestIds.length)await pool.query('DELETE FROM costing_request_items WHERE id IN (?)',[requestIds]);
 if(bunchCreated)await pool.query('DELETE FROM costing_request_bunches WHERE id=?',[bunch]);
 if(before){try{assert.equal(await snapshot(),before);console.log('PASS: existing sheet/request records and snapshots unchanged; temporary fixtures removed.');}catch(e){console.error(e);process.exitCode=1;}}
 await pool.end();
});
