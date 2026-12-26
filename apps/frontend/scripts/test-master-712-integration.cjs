const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function fn(file,name){const source=fs.readFileSync(path.join(root,file),'utf8'),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let text;function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text===name)text=n.getText(ast).replace(/^export /,'');ts.forEachChild(n,visit)}visit(ast);assert.ok(text,name);return vm.runInNewContext(ts.transpileModule(text+'; '+name+';',{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText,{Date,Set,Map,Error});}
(async()=>{
 const allPages=fn('src/shared/utils/loadPagedRecords.ts','loadPagedRecords');
 const data=Array.from({length:1201},(_,i)=>({id:'row-'+i,value:i}));const original=JSON.stringify(data);let calls=0;
 const rows=await allPages(async page=>{calls++;return {items:data.slice((page-1)*500,page*500),totalItems:data.length}});
 assert.equal(rows.length,1201);assert.equal(calls,3);assert.equal(rows.at(-1).id,'row-1200');assert.equal(JSON.stringify(data),original);
 await assert.rejects(()=>allPages(async()=>({items:[{id:'repeated'}],totalItems:2})),/Unable to load all/);
 await assert.rejects(()=>allPages(async()=>{throw Error('fixture unavailable')}),/fixture unavailable/);
 const cbm=fn('src/modules/reports/pages/EmProductionReportPage.tsx','extractEntryCbm');
 assert.equal(cbm({uom:'CBM',totalAchievement:10,items:[{uom:'CBM',qtyAsPerUom:0,okQty:7}]}),0);
 assert.equal(cbm({uom:'CBM',totalAchievement:10,items:[{uom:'CBM',qtyAsPerUom:null,okQty:7}]}),7);
 assert.equal(cbm({uom:'PCS',totalAchievement:10,items:[]}),0);
 const normalize=fn('src/modules/reports/pages/EmProductionReportPage.tsx','normalizeEmDepartmentGroup');
 assert.equal(normalize(' PRIMARY MS '),'MACHINE SHOP');assert.equal(normalize('assembly02'),'ASSEMBLY');assert.equal(normalize('PACKAGING'),'PACKING');
 const week=fn('src/modules/hr/pages/WeeklyPayrollPage.tsx','getSundayToSaturday');assert.deepEqual(JSON.parse(JSON.stringify(week('2026-12-26'))),{start:'2026-12-20',end:'2026-12-26'});
 const router=fs.readFileSync(path.join(root,'src/app/router/AppRouter.tsx'),'utf8');for(const name of ['AddBuyerPage','ListBuyersPage','SamplingRequestPage','SalaryRecordsPage','EmProductionReportPage'])assert.match(router,new RegExp('const '+name+' = lazy'));
 assert.match(router,/path="reports\/daily-production"/);assert.match(router,/path="reports\/em-production"/);
 assert.match(fs.readFileSync(path.join(root,'src/modules/reports/pages/EmProductionReportPage.tsx'),'utf8'),/role="alert"/);
 console.log('PASS: reports read 1,201 rows across all pages; repeated/failed pages reject; no fixture mutation; real CBM zero/null/unit rules; department grouping; week boundaries; lazy new routes and separate existing daily/EM reports. No DB/network writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
