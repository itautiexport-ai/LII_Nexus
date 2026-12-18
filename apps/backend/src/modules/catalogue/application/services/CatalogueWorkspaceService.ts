import { pool } from '../../../../infrastructure/database/mysql/connection';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../../core/domain/errors/DomainError';
import { isSystemAdminUser } from '../../../../shared/middlewares/rbac.middleware';
const parse=(v:any)=>typeof v==='string'?JSON.parse(v):v;
export class CatalogueWorkspaceService {
 private map(row:any) {return {...parse(row.data_json),id:row.id,createdBy:row.created_by,version:row.version,createdAt:row.created_at,updatedAt:row.updated_at};}
 async list(kind:string,userId:string) {
  const [rows]=await pool.query<any[]>('SELECT * FROM catalogue_workspace_records WHERE kind=? AND deleted_at IS NULL'+(kind==='settings'?' AND created_by=?':'')+' ORDER BY updated_at DESC',[kind,...(kind==='settings'?[userId]:[])]);
  return rows.map(row=>this.map(row));
 }
 async get(kind:string,id:string,userId:string) {
  const [rows]=await pool.query<any[]>('SELECT * FROM catalogue_workspace_records WHERE kind=? AND id=? AND deleted_at IS NULL',[kind,id]);
  if(!rows.length)return null;
  if(kind==='settings'&&rows[0].created_by!==userId)throw new ForbiddenError();
  return this.map(rows[0]);
 }
 async save(kind:string,id:string,input:any,userId:string) {
  if(!['documents','templates','settings'].includes(kind)||!id||id.length>100||!input||typeof input!=='object'||Buffer.byteLength(JSON.stringify(input))>1000000)throw new ValidationError('Invalid catalogue data.');
  if(kind==='templates'&&(!input.name?.trim()||!Array.isArray(input.attributes)||!input.attributes.length))throw new ValidationError('Template name and attributes are required.');
  if(kind==='documents'&&(!input.buyerName?.trim()||!['quotation','invoice'].includes(input.docType)||!Array.isArray(input.items)))throw new ValidationError('Buyer, document type and items are required.');
  const conn=await pool.getConnection();const lock='catalogue:workspace:'+kind;
  try {
   const [locks]=await conn.query<any[]>('SELECT GET_LOCK(?,15) AS acquired',[lock]);if(Number(locks[0].acquired)!==1)throw new ConflictError('Please retry shortly.');
   await conn.beginTransaction();
   const [rows]=await conn.query<any[]>('SELECT * FROM catalogue_workspace_records WHERE kind=? AND id=? FOR UPDATE',[kind,id]);const prev=rows[0];
   if(prev?.deleted_at)throw new ConflictError('This record was deleted.');
   if(prev&&prev.created_by!==userId&&!await isSystemAdminUser(userId))throw new ForbiddenError('Only the creator or System Admin can change this record.');
   if(prev&&input.version!==undefined&&input.version!==prev.version)throw new ConflictError('Record changed. Reload before saving.');
   const {version,createdAt,updatedAt,createdBy,...data}=input;
   if(kind==='documents') {
    if(prev){data.enquiryId=parse(prev.data_json).enquiryId;data.createdAtIso=parse(prev.data_json).createdAtIso;data.createdOnDisplay=parse(prev.data_json).createdOnDisplay;}
    else {
     const [others]=await conn.query<any[]>('SELECT data_json FROM catalogue_workspace_records WHERE kind=?',['documents']);
     const max=others.map(r=>parse(r.data_json)).filter(d=>d.docType===data.docType).reduce((n,d)=>Math.max(n,Number(String(d.enquiryId||'').replace(/\D/g,''))||0),0);
     data.enquiryId=data.docType==='invoice'?`PI-${String(max+1).padStart(3,'0')}`:String(max+1);
     data.createdAtIso=new Date().toISOString();data.createdOnDisplay=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata'}).format(new Date());
    }
   }
   if(prev)await conn.query('UPDATE catalogue_workspace_records SET data_json=?,version=version+1,updated_at=UTC_TIMESTAMP() WHERE kind=? AND id=?',[JSON.stringify(data),kind,id]);
   else await conn.query('INSERT INTO catalogue_workspace_records(kind,id,data_json,created_by,created_at,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())',[kind,id,JSON.stringify(data),userId]);
   await conn.commit();return await this.get(kind,id,userId);
  }catch(error){await conn.rollback();throw error;}finally{await conn.query('SELECT RELEASE_LOCK(?)',[lock]);conn.release();}
 }
 async remove(kind:string,id:string,userId:string) {
  const record=await this.get(kind,id,userId);if(!record)throw new NotFoundError();
  if(record.createdBy!==userId&&!await isSystemAdminUser(userId))throw new ForbiddenError();
  const [result]=await pool.query<any>('UPDATE catalogue_workspace_records SET deleted_at=UTC_TIMESTAMP(),version=version+1 WHERE kind=? AND id=? AND version=?',[kind,id,record.version]);
  if(!result.affectedRows)throw new ConflictError('Record changed. Reload before deleting.');
 }
}
export const catalogueWorkspaceService=new CatalogueWorkspaceService();
