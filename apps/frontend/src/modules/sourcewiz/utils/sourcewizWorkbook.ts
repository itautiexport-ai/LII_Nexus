import * as XLSX from "xlsx";

// Sourcewiz's export contract; these are column labels, never sample product data.
export const SOURCEWIZ_HEADERS = [
  'DBID','Product Tag','Image URL','Product ID','Variant ID','Category','Sub Category','Variation_hinge',
  'Collection Name','Color','Production Technique','Material','Size (CM)','Product Name','Assembled/KD',
  'Selling Price_Currency','Selling Price','Selling Price_Unit','Theme','Season','Product Cost_Currency',
  'Product Cost','Product Cost_Unit','Search keywords','Vendor Name','Price from Vendor_Currency',
  'Price from Vendor','Price from Vendor_Unit','Sampling Time','Production Time','MOQ','Remarks',
  'Exclusive For',"20'ft",'Metal Finish','Wood Finish','CBM',"Loadability (40'ft HC)","40'ft GP",
  ...Array.from({length:12},(_,i)=>`Image URL ${i+2}`),
];
export interface DraftBulkProduct {
  tempId: string; sku: string; name: string; category: string; subCategory: string;
  collectionName: string; material: string; woodFinish: string; metalFinish: string;
  sizeCm: string; cbm: string; fobPriceUsd: string; moq: string; gp40ft: string;
  assembledKd: string; image: string; imageUrls?: string[];
  source?: { sheet: string; row: number; key: string; raw: Record<string, any> };
  fullDetails?: Record<string, string>;
}
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g,'');
export function readSourcewizWorkbook(buffer: ArrayBuffer): { rows: DraftBulkProduct[]; sheet: string } {
  const workbook=XLSX.read(buffer,{type:'array'});
  const sheet=workbook.SheetNames.find(n=>normalize(n)==='datasheet') || workbook.SheetNames.find(n=>{
    if (/instruction|validation/i.test(n)) return false;
    const first=XLSX.utils.sheet_to_json<any[]>(workbook.Sheets[n],{header:1,defval:''})[0] || [];
    const headers=first.map(v=>normalize(String(v)));
    return headers.some(v=>['productid','productidsku','sku'].includes(v)) && headers.some(v=>['productname','name'].includes(v));
  });
  if (!sheet) throw new Error('No product Data Sheet found. Choose a Sourcewiz export with Product ID and Product Name columns.');
  const data=XLSX.utils.sheet_to_json<Record<string,any>>(workbook.Sheets[sheet],{defval:''});
  const rows=data.map((raw,index)=>{
    const norm=Object.fromEntries(Object.entries(raw).map(([key,val])=>[normalize(key),val]));
    const get=(...keys:string[])=>{for(const key of keys){const v=norm[normalize(key)];if(v!==undefined&&v!==null&&String(v).trim()!=='')return String(v).trim();}return '';};
    const sku=get('Product ID','Product ID / SKU','sku','Product Code');
    const name=get('Product Name','Name');
    const fullDetails:Record<string,string>={
      buyerCode:get('Buyer Code'),description:get('Description'),netWeight:get('Net Weight','Net Weight (kg)'),grossWeight:get('Gross Weight','Gross Weight (kg)'),
      productId:sku,productName:name,category:get('Category'),subCategory:get('Sub Category'),
      collectionName:get('Collection Name'),color:get('Color'),productionTechnique:get('Production Technique'),
      material:get('Material'),sizeCm:get('Size (CM)','Size'),assembledKd:get('Assembled/KD'),
      sellingPriceCurrency:get('Selling Price_Currency') || (norm.sellingpriceusd !== undefined ? 'USD' : ''),sellingPriceVal:get('Selling Price','Selling Price (USD)'),
      sellingPriceUnit:get('Selling Price_Unit'),theme:get('Theme'),season:get('Season'),
      internalCostPriceCurrency:get('Product Cost_Currency'),internalCostPriceVal:get('Product Cost'),internalCostPriceUnit:get('Product Cost_Unit'),
      searchKeywords:get('Search keywords'),vendorName:get('Vendor Name'),priceFromVendorCurrency:get('Price from Vendor_Currency'),
      priceFromVendorVal:get('Price from Vendor'),priceFromVendorUnit:get('Price from Vendor_Unit'),
      samplingTime:get('Sampling Time'),leadTimeDays:get('Production Time'),moq:get('MOQ'),remarks:get('Remarks'),exclusiveFor:get('Exclusive For'),
      loadability20ft:get("20'ft"),metalFinish:get('Metal Finish'),woodFinish:get('Wood Finish'),cbm:get('CBM'),
      loadability40ftHc:get("Loadability (40'ft HC)"),gp40ft:get("40'ft GP",'40FT GP'),
    };
    const imageUrls=[...new Set(['Image URL',...Array.from({length:12},(_,i)=>`Image URL ${i+2}`)].map(h=>get(h)).filter(Boolean))];
    const key=get('DBID') ? `sourcewiz:${get('DBID')}` : `sourcewiz:${sku}:${get('Variant ID')}`;
    return {tempId:key,sku,name,category:fullDetails.category,subCategory:fullDetails.subCategory,
      collectionName:fullDetails.collectionName,material:fullDetails.material,woodFinish:fullDetails.woodFinish,
      metalFinish:fullDetails.metalFinish,sizeCm:fullDetails.sizeCm,cbm:fullDetails.cbm,
      fobPriceUsd:fullDetails.sellingPriceVal,moq:fullDetails.moq,gp40ft:fullDetails.gp40ft,
      assembledKd:fullDetails.assembledKd,image:imageUrls[0]||'',imageUrls,fullDetails,
      source:{sheet,row:typeof raw.__rowNum__ === "number" ? raw.__rowNum__ + 1 : index+2,key,raw}};
  }).filter(row=>Object.values(row.source.raw).some(v=>v!==''&&v!==null));
  if (!rows.length) throw new Error('The product Data Sheet is empty.');
  return {rows,sheet};
}
export function bulkProductPayload(row: DraftBulkProduct) {
  const numeric=(value:string,label:string)=>{
    if (!value.trim()) return null;
    const n=Number(value.replace(/,/g,''));
    if (!Number.isFinite(n)||n<0) throw new Error(`${label} must be a non-negative number for ${row.sku}.`);
    return n;
  };
  if (!row.sku.trim()||!row.name.trim()) throw new Error(`Sheet row ${row.source?.row ?? ''}: Product ID and Product Name are required. Fill the highlighted fields before importing.`);
  const urls=[...new Set([row.image,...(row.imageUrls||[])].filter(Boolean))];
  if(urls.some(url=>!/^https?:\/\//i.test(url)&&!/^\/uploads\/[a-zA-Z0-9_./-]+$/.test(url)))throw new Error(`Invalid image URL for ${row.sku}. Upload the image or use its permanent HTTP URL.`);
  const fullDetails:Record<string,string>={...row.fullDetails,productId:row.sku.trim(),productName:row.name.trim(),category:row.category,
    subCategory:row.subCategory,collectionName:row.collectionName,material:row.material,woodFinish:row.woodFinish,
    metalFinish:row.metalFinish,sizeCm:row.sizeCm,cbm:row.cbm,sellingPriceVal:row.fobPriceUsd,moq:row.moq,gp40ft:row.gp40ft,assembledKd:row.assembledKd};
  const price=numeric(row.fobPriceUsd,'Selling price');
  const currency=fullDetails.sellingPriceCurrency || '';
  return {buyerCode:fullDetails.buyerCode||'',description:fullDetails.description||'',netWeight:fullDetails.netWeight||'',grossWeight:fullDetails.grossWeight||'',sku:row.sku.trim(),name:row.name.trim(),category:row.category,subCategory:row.subCategory,
    collectionName:row.collectionName,material:row.material,woodFinish:row.woodFinish,metalFinish:row.metalFinish,
    sizeCm:row.sizeCm,dimensions:row.sizeCm,cbm:row.cbm.trim() && !Number.isFinite(Number(row.cbm.replace(/,/g,''))) ? null : numeric(row.cbm,'CBM'),sellingPrice:price,sellingPriceCurrency:currency,
    fobPriceUsd:currency==='$'||currency.toUpperCase()==='USD'?price:null,
    moq:numeric(row.moq,'MOQ'),gp40ft:numeric(row.gp40ft,'40ft GP'),assembledKd:row.assembledKd,
    image:urls[0]||'',images:urls.map((url,i)=>({id:`image-${i+1}`,label:'',url,previewUrl:url,isMain:i===0})),
    fullDetails,source:row.source};
}

export function prepareBulkRows(rows: DraftBulkProduct[]) {
  const ready: Array<{row:DraftBulkProduct;product:ReturnType<typeof bulkProductPayload>}> = [];
  const skipped: Array<{row:number|string;sku:string;reason:string}> = [];
  for (const row of rows) {
    try { ready.push({row,product:bulkProductPayload(row)}); }
    catch (error) { skipped.push({row:row.source?.row ?? row.tempId,sku:row.sku,reason:(error as Error).message}); }
  }
  return {ready,skipped};
}
