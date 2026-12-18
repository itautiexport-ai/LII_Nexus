require('express-async-errors');
const assert=require('node:assert/strict'),{randomUUID,createHash}=require('node:crypto'),express=require('express');
const {pool}=require('../dist/infrastructure/database/mysql/connection');const{env}=require('../dist/config/env');
const {CatalogueProductService}=require('../dist/modules/catalogue/application/services/CatalogueProductService');
const {CatalogueRecordService}=require('../dist/modules/catalogue/application/services/CatalogueRecordService');
const {JwtService}=require('../dist/infrastructure/security/jwt.service');const router=require('../dist/modules/catalogue/presentation/routes/catalogue.routes').default;
const users=[],records=[],tokens=[];let server,before;const tables=['catalogue_records','catalogue_record_tokens','catalogue_products','catalogue_shared_decks','users','employees','audit_logs'];
const snapshot=async()=>{const out=[];for(const t of tables)out.push((await pool.query('SELECT * FROM '+t+' ORDER BY 1'))[0]);return createHash('sha256').update(JSON.stringify(out)).digest('hex');};
(async()=>{
 assert.ok(['localhost','127.0.0.1','::1'].includes(env.db.host)&&env.nodeEnv!=='production','Local fixtures only');before=await snapshot();
 for(let i=0;i<2;i++){const id=randomUUID();users.push(id);await pool.query("INSERT INTO users(id,email,password_hash,full_name,status) VALUES(?,?,? ,?,'active')",[id,id+'@catalogue-record.invalid','unusable fixture','Record fixture '+i]);}
 const products=new CatalogueProductService(),service=new CatalogueRecordService();
 const key='sourcewiz:fixture:'+randomUUID();
 const product={sku:'Source fixture',name:'Source fixture',image:'/uploads/source-fixture.png',images:[],fullDetails:{internalCostPriceVal:'999',vendorName:'Private vendor'},source:{raw:{DBID:'fixture'}}};
 const first=await products.create(product,users[0],key),again=await products.create(product,users[1],key);assert.equal(first.product.id,again.product.id);assert.equal(again.alreadyImported,true);
 const legacy=await products.create({sku:'Backfill '+key,name:'Edited product name',image:'/uploads/backfill-main.png',images:[],fullDetails:{remarks:'Keep edited note'}},users[0]);
 const enrichedInput={sku:'Backfill '+key,name:'Workbook name',image:'/uploads/backfill-main.png',images:Array.from({length:6},(_,i)=>({id:'image-'+i,label:'',url:i?'/uploads/backfill-'+i+'.png':'/uploads/backfill-main.png',previewUrl:i?'/uploads/backfill-'+i+'.png':'/uploads/backfill-main.png'})),fullDetails:{remarks:'Workbook note',material:'Wood'},source:{key:key+'-backfill',raw:{DBID:'backfill'}}};
 const enriched=await products.create(enrichedInput,users[0],key+'-backfill');
 assert.equal(enriched.product.id,legacy.product.id);assert.equal(enriched.product.images.length,6);assert.equal(enriched.product.name,'Edited product name');assert.equal(enriched.product.fullDetails.remarks,'Keep edited note');assert.equal(enriched.product.fullDetails.material,'Wood');assert.equal(enriched.product.createdAt,legacy.product.createdAt);assert.equal(enriched.product.createdBy,users[0]);
 const repeat=await products.create(enrichedInput,users[0],key+'-backfill');assert.equal(repeat.product.id,legacy.product.id);assert.equal(repeat.product.images.length,6);
 const extra={...enrichedInput,images:[...enrichedInput.images,{id:'extra',label:'',url:'/uploads/new-photo.png',previewUrl:'/uploads/new-photo.png'}]};await assert.rejects(products.create(extra,users[1],key+'-backfill'),e=>e.statusCode===403);assert.equal((await products.get(legacy.product.id)).images.length,6);
 console.log('PASS: older single-image product enriched to six photos with same ID, creator/date and edited fields preserved; retry deduplicated; unauthorized enrichment rejected.');
 const id=randomUUID();records.push(id);const draft={catalogueName:'Database fixture',buyerCompany:'Fixture buyer',buyerEmail:'private@invalid',status:'Draft',productIds:[first.product.id],fieldsConfig:{includePricing:false}};
 let saved=await service.save(id,draft,users[0]);assert.equal(saved.productCount,1);assert.equal(saved.createdById,users[0]);
 const reloaded=await new CatalogueRecordService().get(id);assert.equal(reloaded.catalogueName,draft.catalogueName);assert.equal(reloaded.version,1);assert.ok((await service.list()).some(r=>r.id===id));
 await assert.rejects(service.save(id,{...saved,catalogueName:'Wrong editor'},users[1]),e=>e.statusCode===403);
 await assert.rejects(service.save(id,{...saved,version:999},users[0]),e=>e.statusCode===409);
 await assert.rejects(service.publicPreview(id),e=>e.statusCode===404);
 saved=await service.save(id,{...saved,status:'Active',linkPasscode:'fixture-secret'},users[0]);assert.equal(saved.hasPasscode,true);assert.equal(saved.linkPasscode,undefined);
 await assert.rejects(service.publicPreview(id),e=>e.statusCode===401);await assert.rejects(service.publicPreview(id,'wrong'),e=>e.statusCode===401);
 const publicData=await service.publicPreview(id,'fixture-secret');assert.equal(publicData.products[0].fullDetails,undefined);assert.equal(publicData.products[0].source,undefined);assert.equal(publicData.record.buyerEmail,undefined);
 const token=randomUUID().replace(/-/g,'');tokens.push(token);await pool.query('INSERT INTO catalogue_shared_decks(id,token,title,customer_name,theme_id,include_pricing,products_json,created_by_user_id,created_by_name) VALUES(?,?,?,?,?,1,?,?,?)',[randomUUID(),token,'Fixture','','studio',JSON.stringify([product]),users[0],'Fixture']);
 saved=await service.save(id,{...saved,token},users[0]);await assert.rejects(service.authorizeToken(token),e=>e.statusCode===401);await service.authorizeToken(token,'fixture-secret');
 const app=express();app.use(express.json());app.use('/catalogue',router);app.use((e,req,res,next)=>res.status(e.statusCode||500).json({success:false,error:{message:e.message}}));server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 async function get(path,actor,headers={}){const jwt=actor&&JwtService.signAccessToken({sub:actor,email:actor+'@catalogue-record.invalid',roles:[]});const r=await fetch(`http://127.0.0.1:${server.address().port}/catalogue${path}`,{headers:{...headers,...(jwt?{Authorization:'Bearer '+jwt}:{})}});return {status:r.status,data:await r.json()};}
 assert.equal((await get('/records')).status,401);assert.equal((await get('/records',users[1])).status,200);assert.equal((await get('/shared-decks/'+token)).status,401);const shared=await get('/shared-decks/'+token,null,{'X-Catalogue-Passcode':'fixture-secret'});assert.equal(shared.status,200);assert.equal(shared.data.data.products[0].fullDetails,undefined);
 saved=await service.save(id,{...saved,linkDeactivated:true},users[0]);assert.equal((await get('/shared-decks/'+token,null,{'X-Catalogue-Passcode':'fixture-secret'})).status,404);
 saved=await service.save(id,{...saved,linkDeactivated:false,linkExpiryDate:'2000-01-01',linkPasscode:''},users[0]);assert.equal(saved.hasPasscode,false);await assert.rejects(service.publicPreview(id),e=>e.statusCode===404);
 saved=await service.save(id,{...saved,linkExpiryDate:''},users[0]);await service.publicPreview(id);await service.remove(id,saved.version,users[0]);await assert.rejects(service.get(id),e=>e.statusCode===404);await assert.rejects(service.authorizeToken(token),e=>e.statusCode===404);
 const [retained]=await pool.query('SELECT deleted_at FROM catalogue_records WHERE id=?',[id]);assert.ok(retained[0].deleted_at);
 console.log('PASS: shared database drafts/history/settings across users and service restart; creator-only edits, versions, soft deletion, Sourcewiz cross-user deduplication, public password/expiry/deactivation enforcement, no private product fields exposed.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(server)await new Promise(resolve=>server.close(resolve));if(records.length){await pool.query('DELETE FROM catalogue_record_tokens WHERE record_id IN (?)',[records]);await pool.query('DELETE FROM catalogue_records WHERE id IN (?)',[records]);}if(tokens.length)await pool.query('DELETE FROM catalogue_shared_decks WHERE token IN (?)',[tokens]);if(users.length){await pool.query('DELETE FROM catalogue_products WHERE created_by IN (?)',[users]);await pool.query('DELETE FROM users WHERE id IN (?)',[users]);}
 if(before){assert.equal(await snapshot(),before);console.log('PASS: disposable fixtures removed; all existing catalogue/profile/audit snapshots unchanged.');}await pool.end();
});
