const assert = require('node:assert/strict'), https = require('https'), { EventEmitter } = require('events');
const { download } = require('./lib/sourcewiz-image-migration.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
(async () => { const original = https.get; try {
    let calls = 0, mode = 'ok';
    https.get = (url, options, callback) => { calls++; assert.equal(typeof options.lookup, 'function'); assert.equal(options.headers['Accept-Encoding'], 'identity'); const request = new EventEmitter(); request.destroy = () => { request.emit('error', Error('STOP')); request.emit('close'); }; if (mode === 'timeout')
        return request; process.nextTick(() => { const response = new EventEmitter(); response.headers = { 'content-type': 'image/png', 'content-length': String(png.length) }; response.statusCode = mode === '404' ? 404 : mode === 'redirect' ? 302 : 200; if (mode === 'redirect')
        response.headers.location = 'https://evil.invalid/image'; response.resume = () => request.emit('close'); response.destroy = () => request.emit('close'); callback(response); if (response.statusCode === 200) {
        response.emit('data', png);
        response.emit('end');
        request.emit('close');
    } }); return request; };
    const url = 'https://directus-g-p.sourcerer.tech/image';
    assert.deepEqual(await download(url), png);
    mode = 'redirect';
    calls = 0;
    await assert.rejects(() => download(url));
    assert.equal(calls, 1);
    mode = '404';
    await assert.rejects(() => download(url));
    mode = 'ok';
    await assert.rejects(() => download(url, { maxBytes: 10 }));
    mode = 'timeout';
    await assert.rejects(() => download(url, { timeoutMs: 10 }));
    console.log('PASS: mocked HTTPS streaming, cross-host redirect refusal, HTTP errors, maximum size and total deadline; no external connections.');
}
finally {
    https.get = original;
} })().catch(e => { console.error(e); process.exitCode = 1; });
