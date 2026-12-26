const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const compile = text => ts.transpileModule(text, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
(async () => {
  // Actual image-position handlers, with isolated React state and no uploads.
  const form = read('src/modules/sourcewiz/pages/SourcewizProductFormPage.tsx');
  const original = [
    {id:'a',url:'/original-a.jpg',previewUrl:'/preview-a.webp',isMain:true},
    {id:'b',url:'/original-b.jpg',previewUrl:'/preview-b.webp',isMain:false},
    {id:'c',label:'Custom close-up',url:'/original-c.jpg',previewUrl:'/preview-c.webp',isMain:false},
  ];
  let images = original;
  const exports = {};
  const source = form.slice(form.indexOf('  const normalizeOrderedImages'), form.indexOf('  const handleSaveProduct'));
  vm.runInNewContext(compile(source + '\nexports.move=handleMoveImageToPosition; exports.remove=handleRemoveImage;'), {exports,setImages:update=>{images=update(images)}});
  exports.move('c', 0);
  assert.equal(images.map(p=>p.id).join(','), 'c,a,b');
  assert.equal(images.filter(p=>p.isMain).length, 1);
  assert.equal(images[0].url, '/original-c.jpg');
  assert.equal(images[0].label, 'Custom close-up');
  assert.equal(images[0].previewUrl, '/preview-c.webp');
  exports.move('a', 99);
  assert.equal(images.map(p=>p.id).join(','), 'c,b,a');
  exports.remove('c');
  assert.equal(images[0].id, 'b'); assert.equal(images[0].isMain, true);
  assert.equal(original.map(p=>p.id).join(','), 'a,b,c');
  assert.equal(original[0].isMain, true);

  // Service-worker activation keeps other apps' caches; only icons/manifest intercepted.
  const handlers = {}, deleted = [];
  const self = {location:{origin:'https://fixture.invalid'}, addEventListener:(name,fn)=>{handlers[name]=fn}, clients:{claim:async()=>{}},skipWaiting(){}};
  vm.runInNewContext(read('public/sw.js'), {self,URL,Response,fetch:async()=>new Response('icon'),caches:{keys:async()=>['other-app','lii-nexus-pwa-v0','lii-nexus-pwa-v1'],delete:async key=>{deleted.push(key)},match:async()=>undefined}});
  let activated;
  handlers.activate({waitUntil:value=>{activated=value}}); await activated;
  assert.deepEqual(deleted,['lii-nexus-pwa-v0']);
  let intercepted = 0;
  for(const pathname of ['/api/v1/catalogue/products','/uploads/photo.png','/admin','/assets/app.js','/src/main.tsx'])
    handlers.fetch({request:{method:'GET',url:'https://fixture.invalid'+pathname},respondWith(){intercepted++}});
  assert.equal(intercepted,0);
  handlers.fetch({request:{method:'GET',url:'https://fixture.invalid/icons/icon-192.png'},respondWith(){intercepted++}});
  assert.equal(intercepted,1);

  // Actual Home helpers with fixed UTC clock: IST rolls to the next day.
  const RealDate = Date;
  class FixedDate extends RealDate {constructor(...args){super(...(args.length?args:['2026-12-25T18:45:00Z']))}}
  const dates = {};
  vm.runInNewContext(compile(read('src/shared/utils/dateUtils.ts')), {exports:dates,Date:FixedDate});
  const home = read('src/modules/dashboard/components/HomeTasksOverview.tsx');
  const functions = home.slice(home.indexOf('function istDay'),home.indexOf('function priorityStyle'));
  const homeExports = {}; let pages = 0;
  vm.runInNewContext(compile(functions+'\nexports.day=istDay;exports.today=getTodayStr;exports.overdue=isDateOverdue;exports.list=listAllDelegations;'),{
    exports:homeExports,Date:FixedDate,Intl,parseUtcDateTime:dates.parseUtcDateTime,
    delegationApi:{list:async({page})=>{pages++;return {items:[{id:String(page)}],totalItems:3}}}
  });
  assert.equal(homeExports.today(),'2026-12-26');
  assert.equal(homeExports.day('2026-12-25 18:45:00'),'2026-12-26');
  assert.equal(homeExports.overdue('2026-12-26'),false);
  assert.equal(homeExports.overdue('2026-12-25'),true);
  assert.equal((await homeExports.list('all')).items.length,3); assert.equal(pages,3);
  assert.doesNotMatch(home,/nameToKey/);
  assert.match(home,/t\.completedAt \? istDay/);
  assert.doesNotMatch(read('src/shared/components/AdminLayout.tsx'),/sourcewiz\/resource-library/);
  console.log('PASS: actual image reorder/remove preserves IDs/originals/previews and input; PWA caches only icons/manifest and preserves unrelated caches; Home IST rollover, paginated tasks and stable-ID grouping. No DB/network writes.');
})().catch(error=>{console.error(error);process.exitCode=1});
