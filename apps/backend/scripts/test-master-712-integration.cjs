const assert=require('node:assert/strict');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {MasterDataController}=require('../dist/modules/masterdata/presentation/controllers/MasterDataController');
const {MySqlMasterDataRepository}=require('../dist/modules/masterdata/infrastructure/repositories/MySqlMasterDataRepository');
const {PayrollController}=require('../dist/modules/hr/presentation/controllers/PayrollController');
const {ShippingInvoiceController}=require('../dist/modules/catalogue/presentation/controllers/ShippingInvoiceController');
const {moduleCrudDenial,apiCrudRule}=require('../dist/shared/utils/moduleCrudRoutes');
const {expandLegacyMenuRoles,resolveModuleCrudAccess}=require('../dist/shared/utils/moduleCrud');
const original={query:pool.query,execute:pool.execute,getConnection:pool.getConnection};
const res=()=>({statusCode:200,status(n){this.statusCode=n;return this},json(data){this.data=data;return this}});
(async()=>{
 const controller=new MasterDataController();
 controller.service={getBuyers:async()=>[{id:'buyer',name:'Buyer',bank_account_number:'000123',aadhar_number:'private-fixture'}]};
 const shared=res();await controller.getBuyers({user:{roles:['Menu: Laxmi Gallery -> Products']}},shared);assert.equal(shared.data.data[0].bank_account_number,undefined);assert.equal(shared.data.data[0].name,'Buyer');
 const profile=res();await controller.getBuyers({user:{roles:['Menu: Buyer Creation -> List of Buyers']}},profile);assert.equal(profile.data.data[0].bank_account_number,'000123');
 const parsed=controller.extractBuyerPayload({name:'  Existing Buyer ',buyerCode:'0007'});
 assert.deepEqual(parsed,{name:'Existing Buyer',buyer_code:'0007'});
 assert.deepEqual(controller.extractBuyerPayload({name:'Buyer',bankName:''}),{name:'Buyer',bank_name:null});
 const record={id:'buyer',name:'Buyer',buyer_code:'0007',bank_name:'Original bank',bank_account_number:'000123456789',country:'IN',created_at:'original'};
 const repository=new MySqlMasterDataRepository();repository.ensureBuyerColumns=async()=>{};
 pool.query=async(sql,args)=>{
  if(sql.startsWith('UPDATE master_data_buyers')){const fields=[...sql.matchAll(/`([a-z_]+)` = \?/g)].map(x=>x[1]);fields.forEach((key,index)=>record[key]=args[index]);return [{affectedRows:1}]}
  if(sql.startsWith('SELECT * FROM master_data_buyers'))return [[{...record}]];
  throw Error('Unexpected query in buyer fixture');
 };
 const result=await repository.updateBuyer('buyer',parsed);
 assert.equal(result.name,'Existing Buyer');assert.equal(result.bank_name,'Original bank');assert.equal(result.bank_account_number,'000123456789');assert.equal(result.country,'IN');assert.equal(result.created_at,'original');
 await repository.updateBuyer('buyer',controller.extractBuyerPayload({name:'Existing Buyer',bankName:''}));assert.equal(record.bank_name,null);assert.equal(record.bank_account_number,'000123456789');
 // The new salary import is atomic: a failed later row restores the first row too.
 let rows=[],snapshot,failAt=2,calls=0,commits=0,rollbacks=0,releases=0;
 pool.execute=async sql=>{assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS'));return [{}]};
 pool.getConnection=async()=>({beginTransaction:async()=>{snapshot=rows.slice();calls=0},execute:async(_sql,args)=>{if(++calls===failAt)throw Error('Fixture row failure');rows.push(args);return [{}]},commit:async()=>commits++,rollback:async()=>{rollbacks++;rows=snapshot},release:()=>releases++});
 const req={body:{weekStartDate:'2026-12-20',weekEndDate:'2026-12-26',rows:[{departmentName:'Machine Shop',salaryAmount:100,otHours:0,otAmount:0},{departmentName:'Packing',salaryAmount:200,otHours:2,otAmount:10}]},user:{sub:'stable-user-id',email:'fixture@example.invalid'}};
 await assert.rejects(()=>PayrollController.saveWeeklyDepartmentSalariesBulk(req,res()),/Fixture row failure/);assert.equal(rows.length,0);assert.equal(rollbacks,1);assert.equal(releases,1);
 failAt=0;const response=res();await PayrollController.saveWeeklyDepartmentSalariesBulk(req,response);assert.equal(commits,1);assert.equal(rows.length,2);assert.equal(rows[0].at(-1),'stable-user-id');assert.equal(response.data.data.count,2);
 const invalid=res();await PayrollController.saveWeeklyDepartmentSalariesBulk({...req,body:{...req.body,rows:[{departmentName:'Packing',salaryAmount:Infinity}]}},invalid);assert.equal(invalid.statusCode,400);assert.equal(rows.length,2);
 // Editing a sample retains its number and never changes the historical creator.
 const shipping=new ShippingInvoiceController();shipping.ensureSamplingTable=async()=>{};let values;
 pool.query=async sql=>sql.includes('SELECT sample_no, status')?[[{sample_no:'SMP-2026-009',status:'Planned'}]]:sql.includes('SELECT * FROM production_sampling_requests')?[[{id:'sample',sample_no:'SMP-2026-009',buyer_name:'Buyer',sample_name:'Sample',images_json:'[]',status:'Planned',created_by:'original-owner'}]]:Promise.reject(Error('Unexpected sample query'));
 pool.execute=async(sql,args)=>{assert.ok(!sql.split('ON DUPLICATE KEY UPDATE')[1].includes('created_by'));values=args;return [{}]};
 const sampleRes=res();await shipping.saveSamplingRequest({params:{id:'sample'},body:{buyerName:'Buyer',sampleName:'Sample',quantity:2,status:'Planned'},user:req.user},sampleRes);
 assert.equal(values[1],'SMP-2026-009');assert.equal(values.at(-1),'stable-user-id');assert.equal(sampleRes.data.data.createdBy,'original-owner');
 const roles=['Employee','Menu: DPR Management -> DPR Entry','Menu: Administration -> Master Data -> Buyers'];const before=JSON.stringify(roles),expanded=expandLegacyMenuRoles(roles);
 assert.ok(expanded.includes('Menu: Production -> DPR Management -> DPR Entry'));assert.ok(!expanded.includes('Menu: Production'));assert.ok(!expanded.some(r=>r.includes('Sampling')));assert.ok(expanded.includes('Menu: Buyer Creation -> List of Buyers'));assert.equal(JSON.stringify(roles),before);
 assert.equal(resolveModuleCrudAccess({roles:['CRUD: DPR Management -> Read']},'Production').canWrite,false);
 assert.equal(apiCrudRule('/catalogue/sampling-requests','POST').module,'Production');assert.equal(apiCrudRule('/buyers','GET').module,'Buyer Creation');
 assert.ok(moduleCrudDenial({roles:['CRUD: Administration -> Read']},'/buyers','POST'));
 assert.equal(moduleCrudDenial({roles:['CRUD: Administration -> Configured','Menu: Laxmi Gallery -> Products','CRUD: Laxmi Gallery -> Read']},'/buyers','GET'),null);
 assert.deepEqual(apiCrudRule('/hr/weekly-salaries','POST',{id:'existing'}).actions,['Edit']);
 console.log('PASS: buyer partial updates preserve banking/contact data and leading zeroes; explicit clears; salary bulk rollback/validation; sample number/creator history; stable actor IDs; legacy menu aliases without new Sampling grants; moved-module CRUD restrictions. Mock database only.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{Object.assign(pool,original);await pool.end()});
