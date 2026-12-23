'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), https = require('https'), dns = require('dns').promises;
const HOST = 'directus-g-p.sourcerer.tech';
const downloadMetadata = new WeakMap();
const MIME_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
function imageMetadata(bytes, mime) {
    const ext = imageType(bytes, mime);
    const declaredMime = mime.split(';')[0].trim().toLowerCase();
    return { declaredMime, detectedMime: MIME_TYPES[ext], mimeMismatch: declaredMime !== MIME_TYPES[ext] };
}
const hash = buffer => crypto.createHash('sha256').update(buffer).digest('hex');
function allowed(value) { try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname === HOST && !u.username && !u.password && (!u.port || u.port === '443');
}
catch {
    return false;
} }
function references(data) { const values = [data.image]; for (const image of Array.isArray(data.images) ? data.images : [])
    values.push(...(typeof image === 'string' ? [image] : [image?.url, image?.previewUrl])); return [...new Set(values.filter(v => typeof v === 'string' && allowed(v)))]; }
function replace(data, mapping) { const result = JSON.parse(JSON.stringify(data)); if (mapping.has(result.image))
    result.image = mapping.get(result.image); if (Array.isArray(result.images))
    result.images = result.images.map(image => typeof image === 'string' ? (mapping.get(image) || image) : ({ ...image, ...(mapping.has(image.url) ? { url: mapping.get(image.url) } : {}), ...(mapping.has(image.previewUrl) ? { previewUrl: mapping.get(image.previewUrl) } : {}) })); return result; }
function publicAddress(ip) { const p = ip.split('.').map(Number); if (p.length !== 4 || p.some(x => !Number.isInteger(x) || x < 0 || x > 255))
    return false; return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && (p[1] === 168 || p[1] === 0)) || (p[0] === 198 && (p[1] === 18 || p[1] === 19 || p[1] === 51)) || (p[0] === 203 && p[1] === 0 && p[2] === 113)); }
async function pinnedLookup(host, options, callback) { try {
    if (host !== HOST)
        throw Error('HOST');
    const addresses = await dns.lookup(host, { family: 4, all: true });
    if (!addresses.length || addresses.some(x => !publicAddress(x.address)))
        throw Error('DNS');
    const item = addresses[0];
    callback(null, options?.all ? [item] : item.address, options?.all ? undefined : 4);
}
catch {
    callback(Error('Unsafe/unavailable source DNS'));
} }
function imageType(bytes, mime = '') {
    let ext;
    if (bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
        if (bytes.toString('ascii', 12, 16) !== 'IHDR' || !bytes.readUInt32BE(16) || !bytes.readUInt32BE(20))
            throw Error('IMAGE');
        let at = 8, ended = false;
        while (at + 12 <= bytes.length) {
            const len = bytes.readUInt32BE(at);
            if (at + len + 12 > bytes.length)
                throw Error('TRUNCATED');
            const type = bytes.toString('ascii', at + 4, at + 8);
            let crc = 0xffffffff;
            for (const b of bytes.subarray(at + 4, at + 8 + len)) {
                crc ^= b;
                for (let bit = 0; bit < 8; bit++)
                    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
            }
            if ((crc ^ 0xffffffff) >>> 0 !== bytes.readUInt32BE(at + 8 + len))
                throw Error('CRC');
            at += len + 12;
            if (type === 'IEND') {
                ended = true;
                break;
            }
        }
        if (!ended || at !== bytes.length)
            throw Error('TRUNCATED');
        ext = 'png';
    }
    else if (bytes.length > 12 && bytes[0] === 255 && bytes[1] === 216 && bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217) {
        let at = 2, dimension = false;
        while (at + 4 <= bytes.length) {
            if (bytes[at++] !== 255)
                throw Error('JPEG');
            while (bytes[at] === 255)
                at++;
            const marker = bytes[at++];
            if (marker === 218)
                break;
            const len = bytes.readUInt16BE(at);
            if (len < 2 || at + len > bytes.length)
                throw Error('JPEG');
            if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) && len >= 8) {
                if (!bytes.readUInt16BE(at + 3) || !bytes.readUInt16BE(at + 5))
                    throw Error('DIMENSIONS');
                dimension = true;
            }
            at += len;
        }
        if (!dimension)
            throw Error('JPEG');
        ext = 'jpg';
    }
    else if (bytes.length >= 20 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length) {
        let at = 12, valid = false;
        while (at + 8 <= bytes.length) {
            const type = bytes.toString('ascii', at, at + 4), len = bytes.readUInt32LE(at + 4);
            if (at + 8 + len > bytes.length)
                throw Error('WEBP');
            if (['VP8 ', 'VP8L'].includes(type) && len >= 5)
                valid = true;
            at += 8 + len + (len % 2);
        }
        if (!valid || at !== bytes.length)
            throw Error('WEBP');
        ext = 'webp';
    }
    else
        throw Error('Unsupported/invalid image');
    // The complete structural checks above remain authoritative. Only known image
    // labels may disagree; missing/HTML/binary/unsupported MIME labels still fail.
    if (mime && !Object.values(MIME_TYPES).includes(mime.split(';')[0].trim().toLowerCase()))
        throw Error('MIME');
    return ext;
}
function download(url, { maxBytes = 25 * 1024 * 1024, timeoutMs = 20000, signal } = {}, redirects = 0) { return new Promise((resolve, reject) => { if (!allowed(url) || redirects > 3)
    return reject(Error('SOURCE')); const request = https.get(url, { lookup: pinnedLookup, timeout: timeoutMs, signal, headers: { 'Accept': 'image/png,image/jpeg,image/webp', 'Accept-Encoding': 'identity', 'User-Agent': 'Nexus-private-image-copy/1' } }, response => { if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
    const next = new URL(response.headers.location || '', url).href;
    response.resume();
    return download(next, { maxBytes, timeoutMs, signal }, redirects + 1).then(resolve, reject);
} if (response.statusCode !== 200) {
    response.resume();
    const error = Error('HTTP');
    error.code = 'HTTP_' + response.statusCode;
    return reject(error);
} if (Number(response.headers['content-length']) > maxBytes) {
    response.destroy();
    return reject(Error('SIZE'));
} const chunks = []; let size = 0; response.on('data', chunk => { size += chunk.length; if (size > maxBytes) {
    response.destroy(Error('SIZE'));
    return;
} chunks.push(chunk); }); response.on('error', () => reject(Error('TRANSFER'))); response.on('end', () => { try {
    const bytes = Buffer.concat(chunks);
    downloadMetadata.set(bytes, imageMetadata(bytes, response.headers['content-type'] || 'application/octet-stream'));
    resolve(bytes);
}
catch {
    reject(Error('IMAGE'));
} }); }); const deadline = setTimeout(() => request.destroy(Error('TIMEOUT')), timeoutMs); request.once('close', () => clearTimeout(deadline)); request.on('timeout', () => request.destroy(Error('TIMEOUT'))); request.on('error', () => reject(Error('DOWNLOAD'))); }); }
function secureDir(dir) { const full = path.resolve(dir); let current = path.parse(full).root; for (const segment of full.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    if (!fs.existsSync(current))
        fs.mkdirSync(current, { mode: 0o700 });
    const st = fs.lstatSync(current);
    if (st.isSymbolicLink() || !st.isDirectory())
        throw Error('Unsafe directory');
} return full; }
class Journal {
    constructor(dir, identity) { this.dir = secureDir(dir); this.lock = path.join(dir, 'running.lock'); if (fs.statSync(this.dir).mode & 0o077)
        throw Error('State directory must be private (0700)'); this.fd = fs.openSync(this.lock, 'wx', 0o600); try {
        this.file = path.join(dir, 'journal.jsonl');
        if (fs.existsSync(this.file) && (!fs.lstatSync(this.file).isFile() || fs.lstatSync(this.file).isSymbolicLink()))
            throw Error('Unsafe journal');
        this.events = fs.existsSync(this.file) ? fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map(x => JSON.parse(x)) : [];
        if (this.events.length && JSON.stringify(this.events[0].identity) !== JSON.stringify(identity))
            throw Error('Journal identity mismatch');
        if (!this.events.length)
            this.append({ type: 'header', identity });
    }
    catch (error) {
        this.close();
        throw error;
    } }
    append(event) { const record = { ...event, at: new Date().toISOString() }; const fd = fs.openSync(this.file, 'a', 0o600); try {
        const bytes = Buffer.from(JSON.stringify(record) + '\n');
        let offset = 0;
        while (offset < bytes.length)
            offset += fs.writeSync(fd, bytes, offset);
        fs.fsyncSync(fd);
    }
    finally {
        fs.closeSync(fd);
    } const directory = fs.openSync(this.dir, 'r'); try {
        fs.fsyncSync(directory);
    }
    finally {
        fs.closeSync(directory);
    } this.events.push(record); }
    close() { if (this.fd !== undefined) {
        fs.closeSync(this.fd);
        this.fd = undefined;
        fs.unlinkSync(this.lock);
    } }
}
function sameJson(a, b) { return require('util').isDeepStrictEqual(JSON.parse(a), JSON.parse(b)); }
class Migration {
    constructor({ store, journal, output, fetchImage = download, pauseMs = 500, minFreeBytes = 10 * 1024 ** 3, signal }) { const existed=fs.existsSync(output); Object.assign(this, { store, journal, output: secureDir(output), fetchImage, pauseMs, minFreeBytes, signal }); if(!existed)fs.chmodSync(this.output,0o755);else if((fs.statSync(this.output).mode&0o777)!==0o755)throw Error('Existing migration directory permissions require review'); this.files = new Map(journal.events.filter(e => e.type === 'file').map(e => [e.key, e])); }
    async copy(url) {
        const key = hash(url), previous = this.files.get(key);
        if (previous) {
            if (!/^sourcewiz-[a-f0-9]{64}\.(png|jpg|webp)$/.test(previous.name) || previous.local !== '/uploads/catalogue/migrated/' + previous.name)
                throw Error('Invalid journal path');
            const file = path.join(this.output, previous.name);
            if (fs.lstatSync(file).isSymbolicLink())
                throw Error('Unsafe file');
            const bytes = fs.readFileSync(file);
            if (hash(bytes) !== previous.sha)
                throw Error('Copy checksum changed');
            if((fs.statSync(file).mode&0o777)!==0o644)throw Error('Cached file permissions require review');
            if (imageType(bytes) !== path.extname(previous.name).slice(1))
                throw Error('Cached image type mismatch');
            return previous.local;
        }
        let bytes;
        for (let attempt = 0; attempt < 3; attempt++) {
            if (this.signal?.aborted)
                throw Error('STOPPED');
            try {
                const stat = fs.statfsSync(this.output);
                if (stat.bavail * stat.bsize < this.minFreeBytes + 25 * 1024 ** 2)
                    throw Error('SPACE');
                bytes = await this.fetchImage(url, { signal: this.signal });
                break;
            }
            catch (error) {
                if (attempt === 2 || this.signal?.aborted || ['HTTP_429', 'HTTP_503'].includes(error.code))
                    throw error;
                await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
            }
        }
        const ext = imageType(bytes), sha = hash(bytes), name = `sourcewiz-${sha}.${ext}`, file = path.join(this.output, name), temp = path.join(this.output, `.copy-${crypto.randomUUID()}.part`);
        const fd = fs.openSync(temp, 'wx', 0o600);
        try {
            fs.writeFileSync(fd, bytes);
            fs.fsyncSync(fd);
        }
        finally {
            fs.closeSync(fd);
        }
        try {
            let installed=false;
            try {
                fs.linkSync(temp, file);installed=true;
            }
            catch (error) {
                if (error.code !== 'EEXIST')
                    throw error;
                if (fs.lstatSync(file).isSymbolicLink() || hash(fs.readFileSync(file)) !== sha)
                    throw Error('Existing path mismatch');
            }
            if(installed)fs.chmodSync(file,0o644);else if((fs.statSync(file).mode&0o777)!==0o644)throw Error('Existing file permissions require review');
            const directory = fs.openSync(this.output, 'r');
            try {
                fs.fsyncSync(directory);
            }
            finally {
                fs.closeSync(directory);
            }
        }
        finally {
            fs.unlinkSync(temp);
        }
        const record = { type: 'file', key, name, sha, bytes: bytes.length, local: `/uploads/catalogue/migrated/${name}`, ...(downloadMetadata.get(bytes) || {}) };
        this.journal.append(record);
        this.files.set(key, record);
        if (this.pauseMs)
            await new Promise(r => setTimeout(r, this.pauseMs));
        return record.local;
    }
    async apply(rows) { if (this.journal.events.some(e => e.type === 'rollback'))
        throw Error('Journal was rolled back; use a new state directory'); const stats = { applied: 0, skipped: 0, failed: 0, paused: false }; let consecutiveFailures = 0; for await (const row of rows) {
        if (this.signal?.aborted)
            break;
        let intentDurable = false;
        try {
            const data = JSON.parse(row.raw_json), refs = references(data);
            if (!refs.length) {
                stats.skipped++;
                continue;
            }
            const mapping = new Map();
            for (const url of refs)
                mapping.set(url, await this.copy(url));
            if (this.signal?.aborted)
                break;
            const next = JSON.stringify(replace(data, mapping));
            this.journal.append({ type: 'intent', id: row.id, version: row.version, before: row.raw_json, after: next });
            intentDurable = true;
            const updated = await this.store.cas(row.id, row.version, row.raw_json, next);
            this.journal.append({ type: updated ? 'applied' : 'conflict', id: row.id, version: row.version });
            stats[updated ? 'applied' : 'skipped']++;
            consecutiveFailures = 0;
        }
        catch (error) {
            stats.failed++;
            consecutiveFailures++;
            this.journal.append({ type: 'row-failed', id: row.id, reason: ['HTTP_429', 'HTTP_503'].includes(error.code) ? error.code : intentDurable ? 'CAS_UNCERTAIN' : 'COPY_FAILED' });
            if (intentDurable || consecutiveFailures >= 3 || ['HTTP_429', 'HTTP_503'].includes(error.code)) {
                stats.paused = true;
                break;
            }
        }
    } return stats; }
    async rollback() { const stats = { restored: 0, skipped: 0 }; for (const intent of this.journal.events.filter(e => e.type === 'intent').reverse()) {
        const row = await this.store.get(intent.id);
        if (row && Number(row.version) === Number(intent.version) + 1 && sameJson(row.raw_json, intent.after)) {
            const ok = await this.store.cas(row.id, row.version, row.raw_json, intent.before);
            stats[ok ? 'restored' : 'skipped']++;
        }
        else
            stats.skipped++;
    } this.journal.append({ type: 'rollback', stats }); return stats; }
}
function sqlStore(db) { return { get: async (id) => { const [r] = await db.query('SELECT id,version,CAST(product_json AS CHAR) raw_json FROM catalogue_products WHERE id=? AND deleted_at IS NULL', [id]); return r[0]; }, cas: async (id, version, before, after) => { const [r] = await db.query('UPDATE catalogue_products SET product_json=?, version=version+1, updated_at=updated_at WHERE id=? AND version=? AND deleted_at IS NULL AND BINARY CAST(product_json AS CHAR)=BINARY ?', [after, id, version, before]); return r.affectedRows === 1; } }; }
module.exports = { imageMetadata, sqlStore, HOST, allowed, references, replace, publicAddress, imageType, download, secureDir, Journal, Migration, hash };
