const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const targets = ['jdabblogger@gmail.com', 'alma.o.arguelles@gmail.com', 'lyncanale91@gmail.com'];
// The one-time Neon script is not always kept in the repository; skip instead of failing without it.
const hasScript = fs.existsSync('smart-ai-setup.sql');
const sql = hasScript ? fs.readFileSync('smart-ai-setup.sql', 'utf8') : '';
async function fixture(emails = targets, unique = true) {
 const { PGlite } = await import('@electric-sql/pglite');
 const db = new PGlite();
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY,email TEXT ${unique ? 'UNIQUE' : ''},plan TEXT,premium_until TIMESTAMPTZ);`);
 for (const email of emails) await db.query("INSERT INTO bg_users(email,plan,premium_until) VALUES ($1,'paid',NOW()+INTERVAL '10 years')", [email]);
 await db.query("INSERT INTO bg_users(email,plan) VALUES ('other@test.invalid','free')");
 return db;
}
test('only the three confirmed accounts receive SMART AI; longer Premium and real revenue stay unchanged', { skip: !hasScript }, async () => {
 const db = await fixture();
 try {
  await db.exec(sql);
  const rows = (await db.query('SELECT email,plan,smart_ai_until>=premium_until AS preserved,smart_ai_until>NOW()+INTERVAL \'364 days\' AS active FROM bg_users ORDER BY email')).rows;
  for (const email of targets) {
   const row = rows.find(r => r.email === email);
   assert.equal(row.plan,'paid'); assert.equal(row.active,true); assert.equal(row.preserved,true);
  }
  assert.equal(rows.find(r => r.email === 'other@test.invalid').active,null);
  assert.equal(rows.find(r => r.email === 'other@test.invalid').plan,'free');
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_payments')).rows[0].n,0);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_affiliate_commissions')).rows[0].n,0);
  const original = (await db.query('SELECT email,smart_ai_until,premium_until FROM bg_users ORDER BY email')).rows;
  await db.exec(sql);
  assert.deepEqual((await db.query('SELECT email,smart_ai_until,premium_until FROM bg_users ORDER BY email')).rows,original);
 } finally { await db.close(); }
});
test('a missing confirmed account aborts all setup and upgrades', { skip: !hasScript }, async () => {
 const db = await fixture(targets.slice(0,2));
 try {
  await assert.rejects(db.exec(sql),/Expected exactly one BudgetGuard account/);
  await db.exec('ROLLBACK');
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name='bg_users' AND column_name='smart_ai_until'")).rows[0].n,0);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_name='bg_ai_actions'")).rows[0].n,0);
 } finally { await db.close(); }
});
test('duplicate email matches abort instead of upgrading the wrong accounts', { skip: !hasScript }, async () => {
 const db = await fixture([...targets, ' ALMA.O.ARGUELLES@GMAIL.COM '], false);
 try {
  await assert.rejects(db.exec(sql),/found 2/);
  await db.exec('ROLLBACK');
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name='bg_users' AND column_name='smart_ai_until'")).rows[0].n,0);
 } finally { await db.close(); }
});
test('an expiring Premium account receives at least a full year of SMART AI', { skip: !hasScript }, async () => {
 const db = await fixture();
 try {
  await db.exec("UPDATE bg_users SET premium_until=NOW()+INTERVAL '3 days'");
  await db.exec(sql);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM bg_users WHERE smart_ai_until>NOW()+INTERVAL '364 days'")).rows[0].n,3);
 } finally { await db.close(); }
});
