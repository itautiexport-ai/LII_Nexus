'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { EventEmitter } = require('events');
const assert = require('node:assert/strict');
const { download, imageType, Journal, Migration } = require('./lib/sourcewiz-image-migration.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
// Structural JPEG fixture only, not a pixel-decoder/visual-quality test.
const jpeg = Buffer.from([255,216,255,192,0,8,8,0,1,0,1,1,255,218,0,2,0,255,217]);
const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'nexus-mime-test-'));
(async () => {
  const originalGet = https.get;
  let body = png, mime = 'image/jpeg';
  https.get = (_url, options, callback) => {
    assert.equal(typeof options.lookup, 'function');
    const req = new EventEmitter();
    req.destroy = () => { req.emit('error', Error('STOP')); req.emit('close'); };
    process.nextTick(() => {
      const res = new EventEmitter();
      res.statusCode = 200;
      res.headers = { 'content-type': mime, 'content-length': String(body.length) };
      res.resume = res.destroy = () => req.emit('close');
      callback(res); res.emit('data', body); res.emit('end'); req.emit('close');
    });
    return req;
  };
  try {
    for (const [name, bytes, declared, extension] of [
      ['png-labelled-jpeg', png, 'image/jpeg', 'png'],
      ['jpeg-labelled-png', jpeg, 'image/png', 'jpg'],
      ['matching-png', png, 'image/png; charset=binary', 'png']
    ]) {
      body = bytes; mime = declared;
      const journal = new Journal(path.join(root, name), { fixture: name });
      const output = path.join(root, name + '-images');
      const migration = new Migration({ store: {}, journal, output, pauseMs: 0, minFreeBytes: 0 });
      try {
        const local = await migration.copy('https://directus-g-p.sourcerer.tech/fixture.png?token=private');
        assert.ok(local.endsWith('.' + extension));
        const record = journal.events.find(e => e.type === 'file');
        assert.equal(record.declaredMime, declared.split(';')[0]);
        assert.equal(record.detectedMime, extension === 'png' ? 'image/png' : 'image/jpeg');
        assert.equal(record.mimeMismatch, record.declaredMime !== record.detectedMime);
        assert.deepEqual(fs.readFileSync(path.join(output, record.name)), bytes);
        assert.equal(imageType(bytes), extension);
      } finally { journal.close(); }
      const reopened = new Journal(path.join(root, name), { fixture: name });
      try {
        const resume = new Migration({ store: {}, journal: reopened, output, pauseMs: 0, minFreeBytes: 0,
          fetchImage: async () => { throw Error('Resume must not download again'); } });
        assert.ok((await resume.copy('https://directus-g-p.sourcerer.tech/fixture.png?token=private')).endsWith('.' + extension));
      } finally { reopened.close(); }
    }
    for (const declared of ['text/html', 'application/octet-stream', 'image/gif', 'image/avif', '']) {
      body = png; mime = declared;
      await assert.rejects(() => download('https://directus-g-p.sourcerer.tech/fixture'));
    }
    mime = 'image/png'; body = Buffer.from('<html>not an image</html>');
    await assert.rejects(() => download('https://directus-g-p.sourcerer.tech/fixture'));
    body = Buffer.from(png); body[42] ^= 1;
    await assert.rejects(() => download('https://directus-g-p.sourcerer.tech/fixture'));
    body = jpeg.subarray(0, jpeg.length - 2);
    await assert.rejects(() => download('https://directus-g-p.sourcerer.tech/fixture'));
    console.log('PASS: both MIME mismatch directions, actual-format extensions, byte preservation, private mismatch journal, resume; HTML/unsupported/missing MIME/corrupt/truncated files rejected. Mock HTTPS and temporary files only.');
  } finally { https.get = originalGet; }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(root, { recursive: true, force: true }));
