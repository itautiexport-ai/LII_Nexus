const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const helper = fs.readFileSync(path.join(root, 'src/shared/utils/createUuid.ts'), 'utf8');
function loadUuid(crypto) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(helper, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText, {exports, crypto, Uint8Array});
  return exports.createUuid;
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const native = {randomUUID() {assert.equal(this, native); return 'native-id';}};
assert.equal(loadUuid(native)(), 'native-id');
const httpCrypto = {getRandomValues: bytes => webcrypto.getRandomValues(bytes)};
const createUuid = loadUuid(httpCrypto);
const ids = new Set(Array.from({length: 1000}, () => createUuid()));
assert.equal(ids.size, 1000);
for (const id of ids) assert.match(id, uuidPattern);
assert.throws(loadUuid(undefined), /cannot generate image IDs/);
assert.throws(loadUuid({}), /cannot generate image IDs/);
const source = fs.readFileSync(path.join(root, 'src/modules/sourcewiz/pages/SourcewizProductFormPage.tsx'), 'utf8');
const start = source.indexOf('  const handleFileUpload =');
const end = source.indexOf('  const handleSwatchUpload', start);
assert.ok(start >= 0 && end > start);
const handler = ts.transpileModule(source.slice(start, end) + '\nexports.upload = handleFileUpload;', {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}}).outputText;
async function simulate({existing = [], failAt = -1, uuid = createUuid, canSave = true} = {}) {
  let images = existing.slice(), error = '', busy = false;
  const uploads = [], exports = {};
  vm.runInNewContext(handler, {
    exports, images: existing, isUploadingImages: false, isSaving: false, canSaveProduct: canSave,
    createUuid: uuid, getAssetUrl: value => value,
    catalogueError: value => value.message,
    setImages: update => {images = update(images);},
    setSaveError: value => {error = value;},
    setIsUploadingImages: value => {busy = value;},
    catalogueProductsApi: {uploadWithPreview: async (file, name) => {
      const i = uploads.length; uploads.push({file, name});
      if (i === failAt) throw new Error('Fixture upload failed');
      return {url: `/uploads/original-${i}.jpg`, previewUrl: `/uploads/preview-${i}.webp`};
    }},
  });
  const files = [{name: 'photo-1.jpg'}, {name: 'photo-2.png'}];
  const event = {target: {files, value: 'fixture'}};
  await exports.upload(event);
  return {images, error, busy, uploads, files, event};
}
(async () => {
  const result = await simulate();
  assert.equal(result.error, ''); assert.equal(result.busy, false);
  assert.equal(result.images.length, 2);
  assert.equal(result.event.target.value, '');
  for (let i = 0; i < 2; i++) {
    assert.match(result.images[i].id, uuidPattern);
    assert.equal(result.images[i].url, `/uploads/original-${i}.jpg`);
    assert.equal(result.images[i].previewUrl, `/uploads/preview-${i}.webp`);
    assert.equal(result.images[i].isMain, i === 0);
    assert.equal(result.uploads[i].file, result.files[i]);
  }
  const previous = {id: 'existing-image', url: '/uploads/existing.jpg', isMain: true};
  const partial = await simulate({existing: [previous], failAt: 1});
  assert.equal(partial.images[0], previous);
  assert.equal(partial.images.length, 2);
  assert.equal(partial.images[1].isMain, false);
  assert.equal(partial.error, 'Fixture upload failed');
  assert.equal(partial.busy, false);
  const denied = await simulate({canSave:false});
  assert.equal(denied.uploads.length, 0); assert.match(denied.error, /not allowed/);
  const unsupported = await simulate({uuid: loadUuid({})});
  assert.equal(unsupported.uploads.length, 0);
  assert.match(unsupported.error, /cannot generate image IDs/);
  for (const page of ['SourcewizProductFormPage', 'SourcewizManageProductsPage']) {
    const code = fs.readFileSync(path.join(root, `src/modules/sourcewiz/pages/${page}.tsx`), 'utf8');
    assert.doesNotMatch(code, /crypto\.randomUUID\(/);
    assert.match(code, /import \{ createUuid \}/);
  }
  console.log('PASS: native UUID; HTTP fallback/version/variant/unique IDs; actual upload handler without randomUUID; original/preview URLs and file objects preserved; main-photo selection; partial failures retain existing/successful images; missing RNG fails before upload. Mock uploads only; no DB, network or file uploads.');
})().catch(error => {console.error(error); process.exitCode = 1;});
