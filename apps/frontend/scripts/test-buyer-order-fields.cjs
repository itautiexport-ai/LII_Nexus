const assert=require('node:assert/strict'),fs=require('fs'),Module=require('module'),ts=require('typescript'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
function load(file,mocks={}){const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;const mod=new Module(file,module);mod.paths=module.paths;mod.require=name=>mocks[name]||require(name);mod._compile(source,file);return mod.exports;}
const {buyerOrderFields,buyerOrderPayload,buyerOrderDisplayFields}=load('apps/frontend/src/modules/ordermanagement/utils/buyerOrderFields.ts');
const configured=[{name:'companyname',label:'Company Name',type:'dropdown',options:['LII','LIE']},{name:'aliasname',label:'Alias Name',type:'text'},{name:'drawing',label:'Item Drawing',type:'image',required:true},{name:'notes',label:'Order Notes',type:'textarea'}];
const d=buyerOrderFields(configured);assert.equal(d.fields.length,5);assert.equal(d.fields.filter(f=>f.type==='image').length,1);assert.equal(d.erp.required,true);assert.deepEqual(d.company.options,['LII','LIE']);assert.equal(configured.length,4);
const upload={fileUrl:'/uploads/drawing.png',fileName:'drawing.png',mimetype:'image/png'};const payload=buyerOrderPayload({erpOrderNumber:' 26-001 ',companyname:'LIE',aliasname:'MR-51',drawing:upload,notes:'Keep note'},d);assert.equal(payload.erpOrderNumber,'26-001');assert.equal(payload.companyName,'LIE');assert.equal(payload.aliasName,'MR-51');assert.deepEqual(payload.drawing,upload);assert.equal(payload.notes,'Keep note');
const fallback=buyerOrderFields([]);assert.equal(fallback.fields.length,4);assert.equal(fallback.fields.at(-1).type,'image');
const {BuyerOrderDefinitionFields}=load('apps/frontend/src/modules/fms/components/BuyerOrderDefinitionFields.tsx',{'../../../services/api/axiosInstance':{axiosInstance:{}}});
const html=renderToStaticMarkup(React.createElement(BuyerOrderDefinitionFields,{fields:d.fields,formData:{drawing:upload},setFormData:()=>{},uploadingFields:{},setUploadingFields:()=>{}}));assert.match(html,/type="file"/);assert.match(html,/accept="image\/\*"/);assert.match(html,/drawing.png/);assert.match(html,/Order Notes/);assert.match(html,/ERP Order Number/);assert.match(html,/Company Name/);assert.match(html,/Alias Name/);
console.log('PASS: saved custom fields and image upload render; required ERP/company/alias retained, configured keys map to legacy payload, uploaded metadata/custom values preserved, no duplicate image field, missing definition has image input.');

const combined={fileUrl:'/uploads/combined.png',fileName:'combined.png',mimetype:'image/png'};
assert.ok(buyerOrderDisplayFields(d).every(field=>!['image','document','file'].includes(field.type)));
assert.equal(buyerOrderDisplayFields(d).filter(field=>field.label==='ERP Order Number').length,1);
const combinedPayload=buyerOrderPayload({erpOrderNumber:'test',fms_attachments:[combined]},d);
assert.deepEqual(combinedPayload.drawing,combined);assert.deepEqual(combinedPayload.fms_attachments,[combined]);
assert.equal(buyerOrderPayload({fms_attachments:[{fileUrl:'/uploads/test.pdf',fileName:'test.pdf',mimetype:'application/pdf'}]},d).drawing,undefined);
console.log('PASS: one combined uploader on Buyer Order; image-only fields hidden, required image mapping and existing keys preserved.');
