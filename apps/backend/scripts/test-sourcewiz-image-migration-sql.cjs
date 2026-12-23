// LOCAL ONLY: writes exclusively to one connection-local TEMPORARY table.
const assert = require('node:assert/strict'), mysql = require('mysql2/promise');
const { env } = require('../dist/config/env');
const { sqlStore } = require('./lib/sourcewiz-image-migration.cjs');
(async () => { assert.ok(['localhost', '127.0.0.1', '::1'].includes(env.db.host)); assert.notEqual(env.nodeEnv, 'production'); const db = await mysql.createConnection({ host: env.db.host, port: env.db.port, user: env.db.user, password: env.db.password, database: env.db.name, dateStrings: true }); try {
    await db.query('CREATE TEMPORARY TABLE migration_sql_fixture (id CHAR(36) PRIMARY KEY, product_json JSON, version INT, updated_at DATETIME, deleted_at DATETIME)');
    await db.query("INSERT INTO migration_sql_fixture VALUES ('fixture',?,1,'2026-01-01',NULL)", [JSON.stringify({ sku: '001', image: 'https://directus-g-p.sourcerer.tech/a', privateCost: 123 })]);
    const store = sqlStore({ query: (sql, params) => db.query(sql.replace(/\bcatalogue_products\b/g, 'migration_sql_fixture'), params) });
    const first = await store.get('fixture');
    assert.equal(await store.cas('fixture', first.version, first.raw_json, JSON.stringify({ ...JSON.parse(first.raw_json), image: '/uploads/catalogue/migrated/test.png' })), true);
    assert.equal(await store.cas('fixture', first.version, first.raw_json, first.raw_json), false);
    const next = await store.get('fixture');
    assert.equal(next.version, 2);
    assert.equal(JSON.parse(next.raw_json).sku, '001');
    assert.equal(JSON.parse(next.raw_json).privateCost, 123);
    assert.equal(await store.cas('fixture', 2, first.raw_json, first.raw_json), false);
    await db.query("UPDATE migration_sql_fixture SET deleted_at=NOW() WHERE id='fixture'");
    assert.equal(await store.cas('fixture', 2, next.raw_json, first.raw_json), false);
    const [r] = await db.query('SELECT updated_at FROM migration_sql_fixture');
    assert.equal(r[0].updated_at, '2026-01-01 00:00:00');
    console.log('PASS: real MySQL JSON CAS, stale-version/raw-JSON/deleted-row rejection, version increment and original date/metadata preservation. Temporary table only.');
}
finally {
    await db.end();
} })().catch(e => { console.error(e.code || e.message); process.exitCode = 1; });
