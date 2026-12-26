'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const {pool} = require('../dist/infrastructure/database/mysql/connection');
const {ShippingInvoiceController} = require('../dist/modules/catalogue/presentation/controllers/ShippingInvoiceController');
const migration = require('./lib/sourcewiz-image-migration.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const saved = {read:fs.readFileSync,real:fs.realpathSync,stat:fs.statSync,download:migration.download,query:pool.query,execute:pool.execute};
(async()=>{
  pool.query = pool.execute = async()=>{throw Error('Unexpected database access in export fixture')};
  let network = 0;
  migration.download = async()=>{network++;return png};
  const controller = new ShippingInvoiceController();
  assert.equal(await controller.resolveImageForExcel('http://127.0.0.1/private'),null);
  assert.equal(await controller.resolveImageForExcel('https://example.invalid/photo.jpg'),null);
  assert.equal(network,0);
  const allowed = await controller.resolveImageForExcel('https://directus-g-p.sourcerer.tech/assets/fixture');
  assert.equal(allowed.extension,'png'); assert.equal(network,1);
  const root = fs.realpathSync(path.resolve('uploads'));
  const image = path.join(root,'catalogue/migrated/isolated-virtual.png');
  fs.realpathSync = file => String(file)===image ? image : saved.real(file);
  fs.statSync = file => String(file)===image ? {size:png.length,isFile:()=>true} : saved.stat(file);
  fs.readFileSync = (file,...rest)=>String(file)===image ? png : saved.read(file,...rest);
  const nested = await controller.resolveImageForExcel('/uploads/catalogue/migrated/isolated-virtual.png');
  assert.ok(nested.buffer.equals(png));
  assert.equal(await controller.resolveImageForExcel('/uploads/%2e%2e%2f.env'),null);
  const headers = {}; let bytes;
  const response = {setHeader:(key,value)=>{headers[key]=value},send:value=>{bytes=value;return response},status:()=>response,json:()=>response};
  const products = [
    {sku:'00042',name:'Currency fixture',sellingPrice:123.45,sellingPriceCurrency:'INR',cbm:null,images:[{url:'/uploads/catalogue/migrated/isolated-virtual.png',isMain:true}],internalCostPriceVal:'PRIVATE-SECRET'},
    {sku:'00043',name:'Zero fixture',sellingPrice:0,sellingPriceCurrency:'EUR',cbm:0},
    {sku:'00044',name:'Missing fixture'},
    {sku:'00045',name:'Composite CBM fixture',fullDetails:{cbm:'Top-0.3 Legs-0.1'}}
  ];
  const original=JSON.stringify(products);
  await controller.exportPhotoOfferExcel({body:{products,customerName:'Synthetic buyer',paymentTerms:'Fixture terms'}},response);
  assert.equal(JSON.stringify(products),original);
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(bytes);
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('D10').value,'00042');
  assert.equal(sheet.getCell('J10').value,'INR 123.45');
  assert.equal(sheet.getCell('N10').value,'');
  assert.equal(sheet.getCell('J11').value,'EUR 0');
  assert.equal(sheet.getCell('N11').value,0);
  assert.equal(sheet.getCell('J12').value,'');
  assert.equal(sheet.getCell('A12').value,'');
  assert.equal(sheet.getCell('N13').value,'Top-0.3 Legs-0.1');
  assert.ok(sheet.getImages().length>=1);
  assert.equal(sheet.views[0].ySplit,9);
  let content='';sheet.eachRow(row=>row.eachCell(cell=>{content+=String(cell.value)}));
  assert.doesNotMatch(content,/PRIVATE-SECRET|USD|90 DAYS|6 MONTHS/);
  assert.equal(network,1);
  console.log('PASS: real in-memory Photo Offer XLSX embeds nested local image; leading-zero SKU, INR/EUR/zero/blank/composite CBM retained; no fabricated terms/private values; external hosts/traversal refused; Sourcewiz download mocked; no DB or actual network/file writes.');
})().catch(error=>{console.error(error);process.exitCode=1}).finally(async()=>{
  fs.readFileSync=saved.read;fs.realpathSync=saved.real;fs.statSync=saved.stat;migration.download=saved.download;pool.query=saved.query;pool.execute=saved.execute;await pool.end();
});
