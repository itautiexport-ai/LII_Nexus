import { pool } from "../../../../infrastructure/database/mysql/connection";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "../../../../core/domain/errors/DomainError";
import { isSystemAdminUser } from "../../../../shared/middlewares/rbac.middleware";

const schema = z.object({
  catalogueName: z.string().trim().min(1).max(255), buyerCompany: z.string().max(255).default(''),
  buyerEmail: z.string().max(255).optional(), status: z.enum(['Draft','Active']).default('Draft'),
  productIds: z.array(z.string().uuid()).max(3000).default([]), token:z.string().max(100).optional(),
  linkDeactivated:z.boolean().optional(), linkExpiryDate:z.string().max(30).optional(),
  linkPasscode:z.string().max(100).optional(), version:z.number().int().positive().optional(),
}).passthrough();
export function publicCatalogueProduct(product:any,includePricing=true) {
  const keys=['id','sku','name','category','subCategory','collectionName','material','woodFinish','metalFinish','sizeCm','dimensions','cbm','moq','gp40ft','assembledKd','image','images','stockStatus','buyerCode','description','netWeight','grossWeight','color','productionTechnique','container20ft','loadability40hc','samplingTime','productionTime','remarks'];
  if(includePricing)keys.push('fobPriceUsd','sellingPrice','sellingPriceCurrency');
  const result=Object.fromEntries(keys.filter(key=>product[key]!==undefined).map(key=>[key,product[key]]));
  // Publish only explicit buyer-facing metadata; internal costs/vendor/source fields never leave the server.
  const publicDetails=['productId','productName','category','subCategory','collectionName','color','productionTechnique','material','sizeCm','assembledKd','metalFinish','woodFinish','cbm','loadability20ft','loadability40ftHc','gp40ft','samplingTime','leadTimeDays','moq','remarks','netWeight','grossWeight'];
  for(const key of publicDetails)if(result[key]===undefined&&product.fullDetails?.[key]!==undefined)result[key]=product.fullDetails[key];
  const details=product.fullDetails||{};
  if(result.container20ft===undefined)result.container20ft=details.loadability20ft??details.ft20??details.container20ft;
  if(result.loadability40hc===undefined)result.loadability40hc=details.loadability40ftHc;
  if(result.productionTime===undefined)result.productionTime=details.productionTime??details.leadTimeDays;
  return result;
}
const parse=(v:any)=>typeof v==='string'?JSON.parse(v):v;
const iso=(v:any)=>v instanceof Date?v.toISOString():String(v).replace(' ','T')+'Z';
export class CatalogueRecordService {
  private map(row:any) {
    const {linkPasscode, ...data}=parse(row.record_json);
    return {...data,id:row.id,createdById:row.created_by,createdBy:row.creator_name||'',createdByEmail:row.creator_email||'',
      hasPasscode:Boolean(row.passcode_hash),version:row.version,createdAt:iso(row.created_at),updatedAt:iso(row.updated_at)};
  }
  async list() {
    const [rows]=await pool.query<any[]>(`SELECT c.*,u.full_name AS creator_name,u.email AS creator_email
      FROM catalogue_records c LEFT JOIN users u ON u.id=c.created_by WHERE c.deleted_at IS NULL ORDER BY c.updated_at DESC,c.id`);
    return rows.map(r=>this.map(r));
  }
  async get(id:string) {
    const [rows]=await pool.query<any[]>(`SELECT c.*,u.full_name AS creator_name,u.email AS creator_email FROM catalogue_records c
      LEFT JOIN users u ON u.id=c.created_by WHERE c.id=? AND c.deleted_at IS NULL`,[id]);
    if(!rows.length)throw new NotFoundError('Catalogue not found.');
    return this.map(rows[0]);
  }
  async save(id:string,input:any,userId:string,access = {canWrite:true,canEdit:true}) {
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw new ValidationError('Invalid catalogue ID.');
    const parsed=schema.safeParse(input);if(!parsed.success)throw new ValidationError('Enter a catalogue name and valid product selection.',parsed.error.flatten());
    const {version,linkPasscode,createdBy,createdById,createdByEmail,createdAt,updatedAt,hasPasscode,productSummaries,id:_id,...data}=parsed.data;
    if(Buffer.byteLength(JSON.stringify(data))>1000000)throw new ValidationError('Catalogue settings are too large.');
    const conn=await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [existing]=await conn.query<any[]>('SELECT * FROM catalogue_records WHERE id=? FOR UPDATE',[id]);
      const previous=existing[0];
      if (previous ? !access.canEdit : !access.canWrite) throw new ForbiddenError(previous ? "Edit permission is required." : "Write permission is required.");
      if(previous?.deleted_at)throw new ConflictError('This catalogue was deleted.');
      if(previous&&previous.created_by!==userId&&!await isSystemAdminUser(userId))throw new ForbiddenError('Only the creator or System Admin can edit this catalogue.');
      if(previous&&version!==previous.version)throw new ConflictError('Catalogue changed in another session. Reload before saving.');
      const ids=[...new Set(data.productIds)];
      const products:any[]=[];
      if(ids.length){
        const [rows]=await conn.query<any[]>('SELECT id,product_json FROM catalogue_products WHERE id IN (?) AND deleted_at IS NULL',[ids]);
        if(rows.length!==ids.length)throw new ValidationError('Some selected products are missing or deleted. Reload the catalogue.');
        for(const pid of ids){const row=rows.find(r=>r.id===pid)!;products.push({...parse(row.product_json),id:pid});}
      }
      const expiry=data.linkExpiryDate;
      if(expiry&&(!/^\d{4}-\d{2}-\d{2}$/.test(expiry)||Number.isNaN(new Date(expiry+'T00:00:00Z').getTime())||new Date(expiry+'T00:00:00Z').toISOString().slice(0,10)!==expiry))throw new ValidationError('Choose a valid expiry date.');
      let hash=previous?.passcode_hash||null;
      if(linkPasscode!==undefined)hash=linkPasscode?await bcrypt.hash(linkPasscode,12):null;
      const record={...data,productIds:ids,productCount:ids.length,productSummaries:products.map(p=>({id:p.id,sku:p.sku,name:p.name,category:p.category,image:p.image}))};
      if(previous)await conn.query('UPDATE catalogue_records SET record_json=?,passcode_hash=?,version=version+1,updated_at=UTC_TIMESTAMP() WHERE id=?',[JSON.stringify(record),hash,id]);
      else await conn.query('INSERT INTO catalogue_records(id,record_json,created_by,passcode_hash,created_at,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',[id,JSON.stringify(record),userId,hash]);
      if(data.token){
        const [decks]=await conn.query<any[]>('SELECT created_by_user_id FROM catalogue_shared_decks WHERE token=?',[data.token]);
        if(!decks.length||(decks[0].created_by_user_id!==userId&&!await isSystemAdminUser(userId)))throw new ForbiddenError('Invalid catalogue share token.');
        const [linked]=await conn.query<any[]>('SELECT record_id FROM catalogue_record_tokens WHERE token=?',[data.token]);
        if(linked.length&&linked[0].record_id!==id)throw new ConflictError('Share token already belongs to a different catalogue.');
        if(!linked.length)await conn.query('INSERT INTO catalogue_record_tokens(token,record_id) VALUES(?,?)',[data.token,id]);
      }
      await conn.commit();return await this.get(id);
    }catch(error){await conn.rollback();throw error;}finally{conn.release();}
  }
  async remove(id:string,version:number,userId:string) {
    const existing=await this.get(id);
    if(existing.createdById!==userId&&!await isSystemAdminUser(userId))throw new ForbiddenError();
    const [result]=await pool.query<any>('UPDATE catalogue_records SET deleted_at=UTC_TIMESTAMP(),updated_at=UTC_TIMESTAMP(),version=version+1 WHERE id=? AND version=? AND deleted_at IS NULL',[id,version]);
    if(!result.affectedRows)throw new ConflictError('Catalogue changed. Reload before deleting.');
  }
  private async authorize(row:any,passcode?:string) {
    const data=parse(row.record_json);
    if(row.deleted_at||data.status!=='Active'||data.linkDeactivated)throw new NotFoundError('Catalogue link is inactive.');
    if(data.linkExpiryDate&&Date.now()>new Date(data.linkExpiryDate+'T23:59:59.999+05:30').getTime())throw new NotFoundError('Catalogue link has expired.');
    if(row.passcode_hash&&(!passcode||!await bcrypt.compare(passcode,row.passcode_hash)))throw new UnauthorizedError('Catalogue password required or incorrect.');
  }
  async publicPreview(id:string,passcode?:string) {
    const [rows]=await pool.query<any[]>('SELECT c.*,u.full_name AS creator_name FROM catalogue_records c LEFT JOIN users u ON u.id=c.created_by WHERE c.id=?',[id]);
    if(!rows.length)throw new NotFoundError('Catalogue not found.');
    await this.authorize(rows[0],passcode);
    const record=this.map(rows[0]);
    const [products]=record.productIds.length?await pool.query<any[]>('SELECT id,product_json FROM catalogue_products WHERE id IN (?) AND deleted_at IS NULL',[record.productIds]):[[]];
    // Contact/admin settings are not part of the public response.
    const publicRecord={id:record.id,catalogueName:record.catalogueName,buyerCompany:record.buyerCompany,
      themeId:record.themeId,fieldsConfig:record.fieldsConfig,selectedAttributes:record.selectedAttributes,productCount:record.productCount,status:record.status,
      createdAt:record.createdAt,updatedAt:record.updatedAt};
    return {record:publicRecord,products:products.map(p=>publicCatalogueProduct({...parse(p.product_json),id:p.id},record.fieldsConfig?.includePricing!==false))};
  }
  async authorizeToken(token:string,passcode?:string) {
    const [rows]=await pool.query<any[]>('SELECT c.* FROM catalogue_record_tokens t JOIN catalogue_records c ON c.id=t.record_id WHERE t.token=?',[token]);
    if(rows.length)await this.authorize(rows[0],passcode);
  }
}
export const catalogueRecordService=new CatalogueRecordService();
