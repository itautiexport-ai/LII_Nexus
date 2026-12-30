const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const file=path.resolve(__dirname,'../src/modules/catalogue/presentation/controllers/ShippingInvoiceController.ts');
let existing=[],writes=[],saved={id:'fixture',sample_no:'SMP-FIXTURE',buyer_name:'Fixture buyer',sample_name:'Fixture sample',status:'Not Started'};
const pool={query:async sql=>[sql.includes('SELECT sample_no, status')?existing:sql.includes('COUNT(*)')?[{cnt:0}]:[saved]],execute:async(sql,params)=>{writes.push({sql,params});return[{}]}};
const exportsObject={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText,{exports:exportsObject,__dirname:path.dirname(file),console,require:name=>name.includes('database/mysql/connection')?{pool}:name==='./excelFormExtractor'?{}:require(name)});
const Controller=exportsObject.ShippingInvoiceController;Controller.samplingTableEnsured=true;const controller=new Controller();
const response=()=>({statusCode:200,status(code){this.statusCode=code;return this},json(body){this.body=body;return this}});
(async()=>{
 const body={buyerName:'Fixture buyer',sampleName:'Fixture sample',aliasName:'Alias',material:'Wood',woodFinish:'Natural',metalFinish:'Black',quantity:0,status:'Approved'};
 let res=response();await controller.saveSamplingRequest({params:{},body,user:{sub:'stable-user-id',email:'fixture@example.invalid'}},res);
 let write=writes.find(w=>w.sql.includes('INSERT INTO production_sampling_requests'));assert.equal(write.params.length,16);assert.equal(write.params[4],'Alias');assert.equal(write.params[7],'Wood');assert.equal(write.params[8],0);assert.equal(write.params[10],'Natural');assert.equal(write.params[11],'Black');assert.equal(write.params[14],'Not Started');assert.equal(write.params[15],'stable-user-id');assert.doesNotMatch(write.sql,/created_by\s*=\s*VALUES/);
 for(const status of ['Planned','Under Production','Completed','Approved','Not Approved']){existing=[{sample_no:'SMP-ORIGINAL',status}];writes=[];await controller.saveSamplingRequest({params:{id:'fixture'},body,user:{sub:'stable-user-id'}},response());write=writes[0];assert.equal(write.params[1],'SMP-ORIGINAL');assert.equal(write.params[14],status);}
 for(const status of ['Approved','Not Approved','Not Started Yet']){writes=[];res=response();await controller.updateSamplingStatus({params:{id:'fixture'},body:{status}},res);assert.equal(writes[0].params[0],status==='Not Started Yet'?'Not Started':status);}
 writes=[];res=response();await controller.updateSamplingStatus({params:{id:'fixture'},body:{status:'INVALID'}},res);assert.equal(res.statusCode,400);assert.equal(writes.length,0);
 console.log('PASS: sampling fields and zero quantity, new Not Started default, existing sample number/status/creator preservation, approval statuses, legacy status compatibility and invalid-status rejection. Mock SQL only; no database connection.');
})().catch(e=>{console.error(e);process.exitCode=1});
