'use strict';
const assert=require('node:assert/strict');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {ReportingService}=require('../dist/modules/reports/application/services/ReportingService');
const {MySqlDprEntryRepository}=require('../dist/modules/dpr/infrastructure/repositories/MySqlDprEntryRepository');
const original={query:pool.query,getConnection:pool.getConnection};
const filters={dateFrom:'2026-12-26',dateTo:'2026-12-26',departmentId:'fixture-dept'};
const entry={id:'fixture-entry',uom:'Pcs',total_achievement:5,total_rework:0};
const items=[
 {id:'fixture-a',dpr_entry_id:entry.id,product_code:'fixture-product-a',alias_name:'fixture-alias',wood_type:null,order_qty:4,ok_qty:4,rework_qty:0,uom:'Pcs',qty_as_per_uom:4},
 {id:'fixture-b',dpr_entry_id:entry.id,product_code:'fixture-product-b',alias_name:'fixture-alias',wood_type:null,order_qty:1,ok_qty:1,rework_qty:0,uom:'Pcs',qty_as_per_uom:1},
 {id:'fixture-legacy',dpr_entry_id:entry.id,product_code:'fixture-legacy',alias_name:'fixture-alias',wood_type:null,order_qty:0,ok_qty:0,rework_qty:0,uom:'',qty_as_per_uom:null}
];
let commits=0,rollbacks=0,temporaryConnection;
function assertRows(report,expectedUnit,expectedQty){
 const byId=id=>report.rows.find(row=>row[report.columns.indexOf('_dpr_item_id')]===id);
 assert.equal(byId('fixture-a')[report.columns.indexOf('UOM')],expectedUnit);
 assert.equal(byId('fixture-a')[report.columns.indexOf('Qty as per UOM')],expectedQty);
 assert.equal(byId('fixture-b')[report.columns.indexOf('UOM')],'Pcs');
 assert.equal(byId('fixture-legacy')[report.columns.indexOf('UOM')],'Pcs');
}
(async()=>{
 const report=new ReportingService(),repository=new MySqlDprEntryRepository();
 pool.getConnection=async()=>({
  beginTransaction:async()=>{},commit:async()=>commits++,rollback:async()=>rollbacks++,release(){},
  query:async(sql,args)=>{
   if(sql.startsWith('UPDATE dpr_entry_items SET ')){
    const row=items.find(item=>item.id===args.at(-2)&&item.dpr_entry_id===args.at(-1));
    assert.ok(row);const fields=sql.slice(0,sql.indexOf(' WHERE ')).match(/\b[a-z_]+ = \?/g);
    fields.forEach((field,index)=>{row[field.split(' ')[0]]=args[index];});return [{affectedRows:1}];
   }
   assert.match(sql,/UPDATE dpr_entries de/);assert.doesNotMatch(sql,/SET\s+uom/i);
   entry.total_achievement=items.reduce((sum,item)=>sum+(item.qty_as_per_uom??0),0);
   entry.total_rework=items.reduce((sum,item)=>sum+item.rework_qty,0);return [{affectedRows:1}];
  }
 });
 pool.query=async(sql,args)=>{
  assert.match(sql,/COALESCE\(NULLIF\(TRIM\(di\.uom\), ''\), de\.uom\) AS uom/);
  assert.match(sql,/GROUP BY[\s\S]*de\.uom, di\.uom/);
  assert.match(sql,/de\.deleted_at IS NULL/);assert.match(sql,/de\.factory_department_id = \?/);
  assert.deepEqual(args,['2026-12-26','2026-12-26','fixture-dept']);
  return [items.map(item=>({...item,dpr_entry_id:entry.id,dpr_item_id:item.id,entry_date:'2026-12-26',dept:'Fixture department',total_manpower:1,item_rework_qty:item.rework_qty,uom:item.uom?.trim()||entry.uom}))];
 };
 const sibling=JSON.stringify(items[1]);
 await repository.updateItem(entry.id,'fixture-a',{uom:'CBM',qtyAsPerUom:0.74});
 assertRows(await report.run('dpr_detailed_report',filters),'CBM',0.74);
 assert.equal(entry.uom,'Pcs');assert.equal(JSON.stringify(items[1]),sibling);
 assert.equal(items[0].order_qty,4);assert.equal(items[0].ok_qty,4);
 await repository.updateItem(entry.id,'fixture-a',{uom:'Nos',qtyAsPerUom:0});
 assertRows(await report.run('dpr_detailed_report',filters),'Nos',0);
 items[2].uom=null;
 assertRows(await report.run('dpr_detailed_report',filters),'Nos',0);
 assert.equal(commits,2);assert.equal(rollbacks,0);
 console.log('PASS: item edit -> detailed report reload uses the saved item UOM; sibling/header units and quantities preserved; zero quantity and legacy blank/null fallback. Mock database only.');

 if(process.argv.includes('--local-temp-db')){
  // LOCAL ONLY: temporary tables shadow real names on this connection and disappear on close.
  const {env}=require('../dist/config/env');
  assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host),'Local database only');
  assert.notEqual(env.nodeEnv,'production','Local database only');
  temporaryConnection=await require('mysql2/promise').createConnection({host:env.db.host,port:env.db.port,user:env.db.user,password:env.db.password,database:env.db.name});
  const definitions={
   dpr_entries:'id VARCHAR(64) PRIMARY KEY, entry_date DATE, factory_department_id VARCHAR(64), supervisor_id VARCHAR(64), hod_id VARCHAR(64), shift_id VARCHAR(64), total_operator INT, total_helper INT, total_contractor INT, uom VARCHAR(20), total_achievement DECIMAL(14,3), total_rework DECIMAL(14,3), deleted_at DATETIME',
   dpr_entry_items:'id VARCHAR(64) PRIMARY KEY, dpr_entry_id VARCHAR(64), product_code VARCHAR(64), alias_name VARCHAR(64), wood_type VARCHAR(64), order_qty DECIMAL(14,3), ok_qty DECIMAL(14,3), rework_qty DECIMAL(14,3), uom VARCHAR(20) NULL, qty_as_per_uom DECIMAL(14,3) NULL',
   departments:'id VARCHAR(64) PRIMARY KEY, name VARCHAR(64)',
   employees:'id VARCHAR(64) PRIMARY KEY, full_name VARCHAR(64)',
   master_hods:'id VARCHAR(64) PRIMARY KEY, name VARCHAR(64)',
   shifts:'id VARCHAR(64) PRIMARY KEY, name VARCHAR(64)'
  };
  for(const [table,definition]of Object.entries(definitions))await temporaryConnection.query('CREATE TEMPORARY TABLE `'+table+'` ('+definition+') ENGINE=InnoDB');
  await temporaryConnection.query("INSERT INTO departments (id,name) VALUES ('fixture-dept','Fixture department')");
  await temporaryConnection.query("INSERT INTO dpr_entries (id,entry_date,factory_department_id,uom,total_operator,total_helper,total_contractor,total_achievement,total_rework) VALUES ('fixture-entry','2026-12-26','fixture-dept','Pcs',1,0,0,5,0)");
  for(const item of items)await temporaryConnection.query('INSERT INTO dpr_entry_items (id,dpr_entry_id,product_code,alias_name,wood_type,order_qty,ok_qty,rework_qty,uom,qty_as_per_uom) VALUES (?,?,?,?,?,?,?,?,?,?)',[item.id,item.dpr_entry_id,item.product_code,item.alias_name,item.wood_type,item.order_qty,item.ok_qty,item.rework_qty,item.uom,item.qty_as_per_uom]);
  pool.query=(...args)=>temporaryConnection.query(...args);
  await temporaryConnection.query("UPDATE dpr_entry_items SET uom='CBM',qty_as_per_uom=0.74 WHERE id='fixture-a'");
  assertRows(await report.run('dpr_detailed_report',filters),'CBM',0.74);
  await temporaryConnection.query("UPDATE dpr_entry_items SET uom='Nos',qty_as_per_uom=0 WHERE id='fixture-a'");
  assertRows(await report.run('dpr_detailed_report',filters),'Nos',0);
  const [header]=await temporaryConnection.query("SELECT uom FROM dpr_entries WHERE id='fixture-entry'");assert.equal(header[0].uom,'Pcs');
  console.log('PASS: actual MySQL detailed-report query reads persisted item edits from connection-local temporary fixtures; mixed UOM, zero, null fallback and department/date filters verified. Existing tables/records never written.');
 }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{Object.assign(pool,original);if(temporaryConnection)await temporaryConnection.end();await pool.end();});
