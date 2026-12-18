const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript'),XLSX=require('xlsx');
const exp={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('../frontend/src/modules/sourcewiz/utils/sourcewizWorkbook.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:exp,require:p=>p==='xlsx'?XLSX:require(p)});
const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Instructions'],['Use Data Sheet']]),'instruction_sheet');
const row=Object.fromEntries(exp.SOURCEWIZ_HEADERS.map(h=>[h,'']));Object.assign(row,{'DBID':'123','Product ID':'00042','Product Name':'Fixture','Selling Price_Currency':'INR','Selling Price':'1,234.50','Image URL':'https://example.invalid/main.jpg','Image URL 2':'https://example.invalid/side.jpg','Image URL 13':'https://example.invalid/last.jpg','Vendor Name':'Fixture vendor','Remarks':'Preserve this','CBM':'0.125'});
XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet([row],{header:exp.SOURCEWIZ_HEADERS}),'Data Sheet');XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Ignore validation rows']]),'validation_sheet');
const parsed=exp.readSourcewizWorkbook(XLSX.write(wb,{type:'buffer',bookType:'xlsx'}));assert.equal(parsed.sheet,'Data Sheet');assert.equal(parsed.rows.length,1);
const payload=exp.bulkProductPayload(parsed.rows[0]);assert.equal(payload.sku,'00042');assert.equal(payload.sellingPrice,1234.5);assert.equal(payload.fobPriceUsd,null);assert.equal(payload.moq,null);assert.equal(payload.assembledKd,'');assert.equal(payload.images.length,3);assert.equal(Object.keys(payload.source.raw).length,51);assert.equal(payload.fullDetails.vendorName,'Fixture vendor');assert.equal(payload.fullDetails.remarks,'Preserve this');
assert.throws(()=>exp.bulkProductPayload({...parsed.rows[0],name:''}),/required/);const textCbm=exp.bulkProductPayload({...parsed.rows[0],cbm:'Top-0.141 Legs-0.097'});assert.equal(textCbm.cbm,null);assert.equal(textCbm.fullDetails.cbm,'Top-0.141 Legs-0.097');
if(process.argv[2]){
 const bytes=fs.readFileSync(process.argv[2]);const source=exp.readSourcewizWorkbook(bytes);const workbook=XLSX.read(bytes);const raw=XLSX.utils.sheet_to_json(workbook.Sheets['Data Sheet'],{defval:''}).filter(row=>Object.values(row).some(value=>value!==''&&value!==null));
 assert.equal(source.sheet,'Data Sheet');assert.equal(source.rows.length,raw.length);
 for(let index=0;index<raw.length;index++){
  const urls=[...new Set(['Image URL',...Array.from({length:12},(_,i)=>`Image URL ${i+2}`)].map(key=>String(raw[index][key]||'').trim()).filter(Boolean))];
  assert.deepEqual(Array.from(source.rows[index].imageUrls),urls);
 }
 const prepared=exp.prepareBulkRows(source.rows);assert.equal(prepared.ready.length+prepared.skipped.length,raw.length);
 assert.ok(source.rows.filter(row=>!row.sku||!row.name).every(row=>prepared.skipped.some(item=>item.row===row.source.row)));
 console.log(`PASS: current workbook Data Sheet: ${source.rows.length} rows, ${prepared.ready.length} valid, ${prepared.skipped.length} skipped; every image column compared to actual Excel.`);
}
console.log('PASS: Data Sheet detection, instruction/validation exclusion, all metadata/images, leading-zero IDs, source currency/blank preservation, and actionable validation.');
