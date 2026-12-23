const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('node:assert/strict');
let queries = 0, closed = false;
const logs = [];
const moduleMock = { exports: {} };
const processMock = { argv: ['node', 'migration'], chdir() { }, once() { }, removeListener() { } };
const context = { module: moduleMock, exports: moduleMock.exports, __dirname: path.resolve('scripts'), process: processMock, AbortController, clearInterval, setInterval, console: { log: value => logs.push(value), error: () => { throw Error('Unexpected failure'); } }, require: name => { if (name === 'fs')
        return new Proxy(fs, { get(target, key) { if (/write|append|mkdir|unlink|chmod|openSync/.test(String(key)))
                throw Error('Dry-run filesystem write'); return target[key]; } }); if (name === '../dist/config/env')
        return { env: { db: { host: 'fixture', port: 3306, user: 'fixture', password: 'private', name: 'fixture' } } }; if (name === 'mysql2/promise')
        return { createConnection: async () => ({ query: async (sql) => { assert.match(sql, /^SELECT id,version/); queries++; return [queries === 1 ? [{ id: 'fixture', version: 1, raw_json: JSON.stringify({ image: 'https://directus-g-p.sourcerer.tech/image?token=secret' }) }] : []]; }, end: async () => { closed = true; } }) }; if (name.startsWith('./lib'))
        return require(path.resolve('scripts', name)); return require(name); } };
vm.runInNewContext(fs.readFileSync('scripts/migrate-sourcewiz-images.cjs', 'utf8'), context);
(async () => { await moduleMock.exports.main(); const report = JSON.parse(logs[0]); assert.equal(report.uniqueUrls, 1); assert.equal(report.databaseWrites, 0); assert.equal(report.filesWritten, 0); assert.equal(report.networkRequests, 0); assert.ok(closed); assert.doesNotMatch(logs.join(''), /secret|private/); console.log('PASS: actual CLI default dry run issues SELECT only, creates no files and prints no source tokens. Mock DB only.'); })().catch(e => { console.error(e); process.exitCode = 1; });
