const fs=require('fs'),path=require('path'),Module=require('module'),ts=require('typescript'),assert=require('node:assert/strict');
const modules=new Map();function load(file){file=path.resolve(file);if(modules.has(file))return modules.get(file);const m={exports:{}};modules.set(file,m.exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;const run=new Function('require','exports','module',code);run(name=>{if(name.includes('axiosInstance'))return {axiosInstance:{post:async()=>{throw Error('isolated offline fixture')}}};if(name==='xlsx')return {};if(name==='./pptxExport')return {};if(name.startsWith('.')){const base=path.resolve(path.dirname(file),name);return load(fs.existsSync(base+'.tsx')?base+'.tsx':base+'.ts');}return require(name);},m.exports,m);return m.exports;}
const {applyCatalogueProductAttrEdit:edit,getCatalogueProductAttrValue:value}=load('apps/frontend/src/modules/sourcewiz/utils/excelExport.ts');
const p={id:'fixture',sku:'00042',name:'Fixture',fobPriceUsd:null,moq:null,cbm:null,sellingPrice:123,sellingPriceCurrency:'INR',images:[{id:'photo',url:'/uploads/photo.png'}],source:{key:'sourcewiz:fixture'},fullDetails:{sellingPriceCurrency:'INR',sellingPriceVal:'123',cbm:'Top-0.1 Legs-0.2',internalCostPriceVal:'private'}};
assert.equal(value(p,'Selling Price'),'123');const changed=edit(p,'Selling Price','456');assert.equal(changed.fobPriceUsd,null);assert.equal(changed.sellingPrice,456);assert.equal(changed.sellingPriceCurrency,'INR');assert.equal(changed.source.key,p.source.key);assert.deepEqual(changed.images,p.images);assert.equal(changed.fullDetails.internalCostPriceVal,'private');
assert.equal(value(p,'CBM'),'Top-0.1 Legs-0.2');assert.equal(edit(p,'MOQ','').moq,null);assert.equal(edit(p,'MOQ','0').moq,0);assert.equal(value({...p,moq:0},'MOQ'),'0');assert.equal(edit(p,'CBM','Top-0.3 Legs-0.1').fullDetails.cbm,'Top-0.3 Legs-0.1');
const directory='apps/frontend/src/modules/sourcewiz';function scan(dir){for(const file of fs.readdirSync(dir)){const full=path.join(dir,file);if(fs.statSync(full).isDirectory())scan(full);else if(/\.(ts|tsx)$/.test(file)&&!/^LegacyCatalogue/.test(file)){const text=fs.readFileSync(full,'utf8');assert.doesNotMatch(text,/(?:localStorage|sessionStorage)\s*\./,'Browser business storage in '+full);}}}scan(directory);
console.log('PASS: database-only catalogue source guard; inline edits preserve currency, source ID/images/private metadata, optional blanks, genuine zeroes and composite CBM.');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function renderPage(file){
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
 new Function('require','exports','module',code)(name=>{
  if(name==='react')return React;
  if(name.includes('usePermissions'))return {useModuleCrudPermissions:()=>({canRead:true,canWrite:true,canEdit:true,canDelete:false})};
  if(name==='react-router-dom')return {useNavigate:()=>()=>{},useParams:()=>({}),useSearchParams:()=>[new URLSearchParams(),()=>{}],Link:({children,...props})=>React.createElement('a',props,children)};
  if(/\/(useReadOnlyLoad|useProductBatch|useCatalogueRefresh|LoadStatus|CatalogueCardImage)$/.test(name)){const base=path.resolve(path.dirname(file),name);return load(fs.existsSync(base+'.tsx')?base+'.tsx':base+'.ts');}
  if(name.endsWith('.css'))return {};
  if(name.includes('SourcewizBulkUploadPanel'))return {default:()=>null,__esModule:true};
  if(name.includes('catalogueProductsApi'))return {readCachedCatalogueProducts:()=>[],catalogueProductsApi:{list:async()=>[]},CATALOGUE_PRODUCTS_UPDATED_EVENT:'fixture'};
  return {};
 },m.exports,m);
 return renderToStaticMarkup(React.createElement(m.exports.default));
}
const form=renderPage('apps/frontend/src/modules/sourcewiz/pages/SourcewizProductFormPage.tsx');assert.match(form,/Net Weight/);assert.match(form,/Gross Weight/);assert.match(form,/Variants/);assert.match(form,/type="file"/);
const manage=renderPage('apps/frontend/src/modules/sourcewiz/pages/SourcewizManageProductsPage.tsx');assert.match(manage,/Manage Products/);assert.doesNotMatch(manage,/Nordic Haven|Heritage Oak|SW-LII-DT-12557/);
console.log('PASS: new single-product form (weight, variants, upload) and Manage Products render with an empty database without fabricated product rows.');
