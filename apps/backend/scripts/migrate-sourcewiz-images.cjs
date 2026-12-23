#!/usr/bin/env node
'use strict';
const fs = require('fs'), path = require('path');
const { HOST, allowed, references, Journal, Migration, sqlStore } = require('./lib/sourcewiz-image-migration.cjs');
function args(argv) { const result = { limit: 20 }; for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (['--apply', '--rollback', '--all'].includes(key))
        result[key.slice(2)] = true;
    else if (['--state', '--backup', '--from-ist', '--to-ist', '--limit'].includes(key)) {
        if (!argv[i + 1] || argv[i + 1].startsWith('--'))
            throw Error('Missing option value');
        result[key.slice(2)] = argv[++i];
    }
    else
        throw Error('Unknown option');
} if (result.apply && result.rollback)
    throw Error('Choose one mode'); if (!Number.isInteger(Number(result.limit)) || Number(result.limit) < 1 || Number(result.limit) > 200)
    throw Error('Pilot limit must be 1..200'); result.limit = Number(result.limit); return result; }
function date(value) { if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
    throw Error('Invalid IST date'); return new Date(Date.parse(value + 'T00:00:00+05:30')).toISOString().slice(0, 19).replace('T', ' '); }
async function main() {
    const options = args(process.argv.slice(2));
    const backend = path.resolve(__dirname, '..');
    process.chdir(backend);
    const { env } = require('../dist/config/env');
    const mysql = require('mysql2/promise');
    const db = await mysql.createConnection({ host: env.db.host, port: env.db.port, user: env.db.user, password: env.db.password, database: env.db.name, dateStrings: true });
    let journal, locked = false, progressTimer;
    const controller = new AbortController();
    const stop = () => controller.abort();
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    try {
        const conditions = ['deleted_at IS NULL'], values = [];
        if (options['from-ist']) {
            conditions.push('created_at >= ?');
            values.push(date(options['from-ist']));
        }
        if (options['to-ist']) {
            conditions.push('created_at < ?');
            values.push(date(options['to-ist']));
        }
        if (options['from-ist'] && options['to-ist'] && options['from-ist'] >= options['to-ist'])
            throw Error('Invalid date interval');
        async function* rows() { let after = '', seen = 0; while (!controller.signal.aborted) {
            const size = options.all ? 100 : Math.min(100, options.limit - seen);
            if (size <= 0)
                return;
            const [batch] = await db.query(`SELECT id,version,CAST(product_json AS CHAR) raw_json FROM catalogue_products WHERE ${conditions.join(' AND ')} AND id > ? ORDER BY id LIMIT ?`, [...values, after, size]);
            if (!batch.length)
                return;
            for (const row of batch) {
                after = row.id;
                seen++;
                yield row;
            }
        } }
        if (!options.apply && !options.rollback) {
            const urls = new Set();
            let products = 0, eligibleProducts = 0, referencesCount = 0;
            for await (const row of rows()) {
                products++;
                const refs = references(JSON.parse(row.raw_json));
                if (refs.length)
                    eligibleProducts++;
                refs.forEach(x => urls.add(x));
                referencesCount += refs.length;
            }
            console.log(JSON.stringify({ mode: 'READ-ONLY DRY RUN', host: HOST, productsScanned: products, eligibleProducts, references: referencesCount, uniqueUrls: urls.size, scope: options.all ? 'all selected rows' : 'first ' + options.limit + ' selected rows', networkRequests: 0, databaseWrites: 0, filesWritten: 0 }, null, 2));
            return;
        }
        if (!options.state || !path.isAbsolute(options.state) || (path.resolve(options.state) === path.resolve(backend, '../..') || path.resolve(options.state).startsWith(path.resolve(backend, '../..') + path.sep)))
            throw Error('State directory must be absolute and outside the application/web root');
        if (!options.backup || !path.isAbsolute(options.backup))
            throw Error('A recent full SQL backup path is required');
        const stat = fs.statSync(options.backup);
        if (!stat.isFile() || Date.now() - stat.mtimeMs > 86400000)
            throw Error('Backup must be a recent SQL dump (under 24h)');
        const fd = fs.openSync(options.backup, 'r');
        const tail = Buffer.alloc(Math.min(4096, stat.size));
        try {
            fs.readSync(fd, tail, 0, tail.length, stat.size - tail.length);
        }
        finally {
            fs.closeSync(fd);
        }
        if (!tail.includes(Buffer.from('Dump completed')))
            throw Error('SQL backup completion marker missing');
        if(!fs.statSync(path.join(backend,'uploads/catalogue')).isDirectory())throw Error('Existing catalogue upload directory required');
        const output = path.join(backend, 'uploads/catalogue/migrated');
        const [lock] = await db.query("SELECT GET_LOCK('nexus:sourcewiz:image-migration',0) ok");
        if (Number(lock[0].ok) !== 1)
            throw Error('Another migration is running');
        locked = true;
        journal = new Journal(options.state, { database: env.db.name, host: env.db.host, port: env.db.port, source: HOST, output, from: options['from-ist'] || null, to: options['to-ist'] || null });
        progressTimer = setInterval(() => console.log(JSON.stringify({ progress: true, verifiedDownloads: journal.events.filter(e => e.type === 'file').length, appliedRecords: journal.events.filter(e => e.type === 'applied').length })), 30000);
        const store = sqlStore(db);
        const migration = new Migration({ store, journal, output, signal: controller.signal });
        const stats = options.rollback ? await migration.rollback() : await migration.apply(rows());
        console.log(JSON.stringify({ mode: options.rollback ? 'ROLLBACK' : 'APPLY', ...stats, stopped: controller.signal.aborted, originalFilesDeleted: 0 }, null, 2));
        if (stats.failed)
            process.exitCode = 2;
    }
    finally {
        clearInterval(progressTimer);
        process.removeListener('SIGINT', stop);
        process.removeListener('SIGTERM', stop);
        journal?.close();
        if (locked)
            await db.query("SELECT RELEASE_LOCK('nexus:sourcewiz:image-migration')");
        await db.end();
    }
}
if (require.main === module)
    main().catch(() => { console.error('STOP: Migration failed. Inspect private state/backup and configuration; no secrets or URLs printed.'); process.exitCode = 1; });
module.exports = { args, date, main };
