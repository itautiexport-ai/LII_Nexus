const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {pool}=require('../dist/infrastructure/database/mysql/connection');
const {env}=require('../dist/config/env');
const {MySqlOrderInHandRepository}=require('../dist/modules/ordermanagement/infrastructure/repositories/MySqlOrderInHandRepository');
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local DB only');
 const digest=async()=>createHash('sha256').update(JSON.stringify((await pool.query('SELECT * FROM orders_in_hand ORDER BY id'))[0])).digest('hex');
 const before=await digest();const conn=await pool.getConnection();const query=pool.query.bind(pool);
 const shadow='orders_import_fixture';
 try{
  // Route repository reads/writes/DDL to a session-local shadow table.
  await conn.query('CREATE TEMPORARY TABLE '+shadow+' LIKE orders_in_hand');
  pool.query=(sql,args)=>conn.query(String(sql).replace(/\borders_in_hand\b/g,shadow),args);
  const repo=new MySqlOrderInHandRepository();
  const items=[{id:'item-1',productCode:'P-100',productName:'Fixture table',quantity:12}];
  const first=await repo.create({orderDate:'2026-12-16',company:'LII',aliasName:'Planning fixture',unit:'Assembly',factoryItems:items,productionDate:'2027-01-05',orderPunchingDate:'2026-12-16',customerName:'Fixture Buyer',merchantName:'Fixture Merchant'});
  const second=await repo.create({orderDate:'2026-12-16',company:'LIE',factoryItems:[],customerName:'Fixture Buyer 2'});
  assert.ok(first.factoryList);assert.notEqual(first.factoryList,second.factoryList);assert.notEqual(first.orderId,second.orderId);
  assert.deepEqual(first.factoryItems,items);assert.equal(first.productionDate,'2027-01-05');assert.equal(first.company,'LII');
  assert.equal(await repo.assignPlanningMonth([first.id,second.id],'2027-01'),2);
  assert.equal((await repo.findById(first.id)).planningMonth,'2027-01');
  await repo.update(first.id,{factoryItems:[{...items[0],quantity:15}],aliasName:'Updated fixture'});
  assert.equal((await repo.findById(first.id)).factoryItems[0].quantity,15);
  assert.equal((await repo.findById(second.id)).planningMonth,'2027-01');
  await repo.assignPlanningMonth([first.id],null);assert.equal((await repo.findById(first.id)).planningMonth,null);
  assert.equal((await repo.findAll()).length,2);
  console.log('PASS: factory list numbering, new/old order fields, JSON factory items, production dates, two-order monthly planning and isolated edits.');
 }finally{pool.query=query;await conn.query('DROP TEMPORARY TABLE IF EXISTS '+shadow);conn.release();}
 assert.equal(await digest(),before,'Existing orders must remain unchanged');
 console.log('PASS: temporary shadow table removed; existing orders and schema untouched.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>pool.end());
