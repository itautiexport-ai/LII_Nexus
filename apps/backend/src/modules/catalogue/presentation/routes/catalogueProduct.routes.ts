import { requireGalleryAction } from "../../../../shared/middlewares/gallery-crud.middleware";
import { resolveModuleCrudAccess } from "../../../../shared/utils/moduleCrud";
import { sendCatalogueJson } from "./sendCatalogueJson";
import { catalogueWorkspaceService } from "../../application/services/CatalogueWorkspaceService";
import { pool } from "../../../../infrastructure/database/mysql/connection";
import { createHash } from "crypto";
import { catalogueRecordService } from "../../application/services/CatalogueRecordService";
import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { v4 as uuid } from "uuid";
import { CatalogueProductService } from "../../application/services/CatalogueProductService";
import { authMiddleware, AuthenticatedRequest } from "../../../../shared/middlewares/auth.middleware";
import { asyncHandler } from "../../../../shared/utils/asyncHandler";
import { ValidationError } from "../../../../core/domain/errors/DomainError";

const router = Router();
const service = new CatalogueProductService();
router.post("/public-records/:id", asyncHandler(async (req, res) => {
  res.json({ success: true, data: await catalogueRecordService.publicPreview(req.params.id, req.body.passcode) });
}));
const parseJson=(value:any)=>typeof value==='string'?JSON.parse(value):value;
async function buyerDeck(req:any) {
 const passcode=req.headers['x-catalogue-passcode'] as string|undefined;
 if(req.body.token){
  const [rows]=await pool.query<any[]>('SELECT * FROM catalogue_shared_decks WHERE token=?',[req.body.token]);
  if(!rows.length)throw new ValidationError('Catalogue link not found.');
  await catalogueRecordService.authorizeToken(req.body.token,passcode);
  return {key:'token:'+req.body.token,products:parseJson(rows[0].products_json),owner:rows[0].created_by_user_id};
 }
 const preview=await catalogueRecordService.publicPreview(req.body.catalogueId,passcode);
 const record=await catalogueRecordService.get(req.body.catalogueId);
 return {key:'record:'+record.id,products:preview.products,owner:record.createdById};
}
router.post('/buyer-shortlist',asyncHandler(async(req,res)=>{
 const deck=await buyerDeck(req);
 let visitor=req.cookies?.catalogue_visitor;
 if(!/^[0-9a-f-]{36}$/.test(visitor||'')){visitor=uuid();res.cookie('catalogue_visitor',visitor,{httpOnly:true,sameSite:'lax',secure:req.secure,maxAge:30*86400000,path:'/'});}
 if(req.body.action==='save'){
  const allowed=new Set(deck.products.map((p:any)=>String(p.id)));
  const ids=[...new Set<string>((Array.isArray(req.body.ids)?req.body.ids:[]).map(String))].filter(id=>allowed.has(id));
  const notes=Object.fromEntries(Object.entries(req.body.notes||{}).filter(([id])=>allowed.has(id)).map(([id,note])=>[id,String(note).slice(0,5000)]));
  await pool.query('INSERT INTO catalogue_buyer_shortlists(catalogue_key,visitor_id,data_json,updated_at) VALUES(?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE data_json=VALUES(data_json),updated_at=UTC_TIMESTAMP()',[deck.key,visitor,JSON.stringify({ids,notes})]);
 }
 const [rows]=await pool.query<any[]>('SELECT data_json FROM catalogue_buyer_shortlists WHERE catalogue_key=? AND visitor_id=?',[deck.key,visitor]);
 res.json({success:true,data:rows.length?parseJson(rows[0].data_json):{ids:[],notes:{}}});
}));
router.post('/shared-decks/enquiry',asyncHandler(async(req,res)=>{
 const deck=await buyerDeck(req);
 const email=String(req.body.buyerEmail||'').trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new ValidationError('Enter a valid buyer email.');
 const requested=Array.isArray(req.body.items)?req.body.items:[];
 if(!requested.length||requested.length>500)throw new ValidationError('Select products for the enquiry.');
 const items=requested.map((item:any)=>{
  const product=deck.products.find((p:any)=>String(p.id)===String(item.id||item.productId));
  if(!product)throw new ValidationError('Product does not belong to this catalogue.');
  return {id:uuid(),productId:product.id,sku:product.sku,name:product.name,material:product.material||'',sizeCm:product.sizeCm||'',image:product.image||'',qty:Number.isFinite(Number(item.qty))&&Number(item.qty)>0?Number(item.qty):null,unitPrice:null,cbm:product.cbm??null,note:String(item.note||'').slice(0,5000)};
 });
 const doc=await catalogueWorkspaceService.save('documents',uuid(),{docType:'quotation',buyerName:String(req.body.buyerCompany||email).slice(0,255),buyerEmail:email,remarks:String(req.body.requirements||'').slice(0,10000),currency:'',items},deck.owner);
 res.json({success:true,data:{id:doc.id,enquiryId:doc.enquiryId}});
}));
router.use(authMiddleware);
for(const [route,kind] of [['documents','documents'],['excel-templates','templates']] as const){
 router.get('/'+route,asyncHandler(async(req:AuthenticatedRequest,res)=>res.json({success:true,data:await catalogueWorkspaceService.list(kind,req.user!.sub)})));
 router.post('/'+route,asyncHandler(async(req:AuthenticatedRequest,res)=>res.json({success:true,data:await catalogueWorkspaceService.save(kind,String(req.body.id||''),req.body,req.user!.sub)})));
 router.delete('/'+route+'/:id',asyncHandler(async(req:AuthenticatedRequest,res)=>{await catalogueWorkspaceService.remove(kind,req.params.id,req.user!.sub);res.json({success:true});}));
}
router.get('/settings/:key',asyncHandler(async(req:AuthenticatedRequest,res)=>{
 const id=createHash('sha256').update(req.user!.sub+':'+req.params.key).digest('hex');
 res.json({success:true,data:await catalogueWorkspaceService.get('settings',id,req.user!.sub)});
}));
router.put('/settings/:key',asyncHandler(async(req:AuthenticatedRequest,res)=>{
 const id=createHash('sha256').update(req.user!.sub+':'+req.params.key).digest('hex');
 res.json({success:true,data:await catalogueWorkspaceService.save('settings',id,{value:req.body.value},req.user!.sub)});
}));
router.get("/records", asyncHandler(async (_req, res) => res.json({ success: true, data: await catalogueRecordService.list() })));
router.get("/records/:id", asyncHandler(async (req, res) => res.json({ success: true, data: await catalogueRecordService.get(req.params.id) })));
router.put("/records/:id", asyncHandler(async (req: AuthenticatedRequest, res) => res.json({ success: true, data: await catalogueRecordService.save(req.params.id, req.body, req.user!.sub, resolveModuleCrudAccess(req.user,"Laxmi Gallery")) })));
router.delete("/records/:id", asyncHandler(async (req: AuthenticatedRequest, res) => {
  await catalogueRecordService.remove(req.params.id, Number(req.body.version), req.user!.sub);res.json({ success: true });
}));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
router.post("/images", requireGalleryAction("Write", "Edit"), (req, res, next) => {
  upload.single("file")(req, res, (error: any) => next(error ? new ValidationError(error.message) : undefined));
}, asyncHandler(async (req, res) => {
  if (!req.file) throw new ValidationError("Choose an image to upload.");
  const bytes = req.file.buffer;
  let extension = "";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) extension = "jpg";
  else if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) extension = "png";
  else if (["GIF87a", "GIF89a"].includes(bytes.subarray(0, 6).toString())) extension = "gif";
  else if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") extension = "webp";
  if (!extension) throw new ValidationError("Supported images: JPEG, PNG, GIF and WebP.");
  const directory = path.resolve(__dirname, "../../../../../uploads/catalogue");
  await fs.mkdir(directory, { recursive: true });
  const filename = `${uuid()}.${extension}`;
  await fs.writeFile(path.join(directory, filename), bytes, { flag: "wx" });
  res.status(201).json({ success: true, data: { url: `/uploads/catalogue/${filename}` } });
}));

router.get("/products", requireGalleryAction("Read"), asyncHandler(async (req, res) => {
  await sendCatalogueJson(req, res, { success: true, data: await service.list() });
}));
router.post("/products/import", requireGalleryAction("Write"), asyncHandler(async (req: AuthenticatedRequest, res) => {
  if (typeof req.body.legacyId !== "string" || !req.body.legacyId || req.body.legacyId.length > 512) throw new ValidationError("Missing legacy product identifier.");
  res.status(201).json({ success: true, data: await service.create(req.body.product, req.user!.sub, req.body.legacyId, resolveModuleCrudAccess(req.user, "Laxmi Gallery").canEdit) });
}));
router.post("/products/bulk-delete", requireGalleryAction("Delete"), asyncHandler(async (req: AuthenticatedRequest, res) => {
  if (!Array.isArray(req.body.ids)) throw new ValidationError("Select products to delete.");
  await service.remove(req.body.ids, req.user!.sub);
  res.json({ success: true });
}));
router.get("/products/:id", requireGalleryAction("Read"), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await service.get(req.params.id) });
}));
router.post("/products", requireGalleryAction("Write"), asyncHandler(async (req: AuthenticatedRequest, res) => {
  const result = await service.create(req.body, req.user!.sub);
  res.status(201).json({ success: true, data: result.product });
}));
router.put("/products/:id", requireGalleryAction("Edit"), asyncHandler(async (req: AuthenticatedRequest, res) => {
  res.json({ success: true, data: await service.update(req.params.id, req.body, req.user!.sub) });
}));
router.delete("/products/:id", requireGalleryAction("Delete"), asyncHandler(async (req: AuthenticatedRequest, res) => {
  await service.remove([req.params.id], req.user!.sub);
  res.json({ success: true });
}));
export default router;
