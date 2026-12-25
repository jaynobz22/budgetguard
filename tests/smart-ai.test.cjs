const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let db, worker, rules, aiRules;
const href = f => JSON.stringify(pathToFileURL(path.resolve(f)).href);
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const env = { DATABASE_URL: 'test-only', PAYMENT_ADMIN_KEY: 'test-only-owner-key-not-a-real-secret-12345', GEMINI_API_KEY: 'test-only-gemini-key-not-a-real-secret', __geminiSleep: async () => {} };
async function call(url, { method = 'GET', token = 'trial', body, environment = env } = {}) {
  const request = new Request('https://budgetguard.test' + url, { method, headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const response = await worker.fetch(request, environment, {});
  return { status: response.status, data: await response.json() };
}
function mock(value, status = 200) {
  env.__geminiFetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }), { status, headers: { 'Content-Type': 'application/json' } });
}
const scan = (n, destination = 'cart') => ({ requestId: uuid(n), destination, mimeType: 'image/jpeg', imageBase64: 'aGVsbG8=', cashMarkup: 20, creditExtra: 5 });
const clearScan = { item_name: 'Lucky Me Pancit Canton', price: 18.5, quantity: 2, clear: true, confidence: 0.98 };
const voice = (n, mode = 'cart') => ({ requestId: uuid(n), mode, transcript: 'dagdag dalawang canton labing walo singkuwenta' });
const cartVoice = { action: 'cart_add', confidence: 0.98, message: 'Added', customer_name: '', amount: 0, items: [{ name: 'Pancit Canton', qty: 2, unit_price: 18.5 }] };

before(async () => {
  const { PGlite } = await import('@electric-sql/pglite'); db = new PGlite();
  await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY,full_name TEXT,email TEXT UNIQUE,password_hash TEXT,plan TEXT,created_at TIMESTAMPTZ DEFAULT NOW(),is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES bg_users(id),expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
  for (const file of ['payments/setup.sql', 'ai/setup.sql', 'affiliates/setup.sql', 'store/setup.sql']) await db.exec(fs.readFileSync(file, 'utf8'));
  await db.exec(`INSERT INTO bg_users(full_name,email,plan,smart_ai_trial_started_at,smart_ai_trial_expires_at) VALUES ('Trial','trial@test.invalid','free',NOW(),NOW()+INTERVAL '3 days');
    INSERT INTO bg_users(full_name,email,plan,smart_ai_until) VALUES ('Smart','smart@test.invalid','paid',NOW()+INTERVAL '200 days');
    INSERT INTO bg_users(full_name,email,plan) VALUES ('Free','free@test.invalid','free');
    INSERT INTO bg_users(full_name,email,plan,pro_until) VALUES ('Pro','pro@test.invalid','paid',NOW()+INTERVAL '20 days');
    INSERT INTO bg_users(full_name,email,plan,premium_until) VALUES ('Premium','premium@test.invalid','paid',NOW()+INTERVAL '20 days');
    INSERT INTO bg_users(full_name,email,plan,is_payment_admin) VALUES ('Admin','admin@test.invalid','free',TRUE);
    INSERT INTO bg_sessions(token,user_id) VALUES ('trial',1),('smart',2),('free',3),('pro',4),('premium',5),('admin',6);`);
  globalThis.__smartAiSql = async (chunks, ...values) => (await db.query(chunks.reduce((s, c, i) => s + c + (i < values.length ? '$' + (i + 1) : ''), ''), values)).rows;
  let source = fs.readFileSync('worker.js', 'utf8').replace("import { neon } from '@neondatabase/serverless';", 'const neon=()=>globalThis.__smartAiSql;');
  for (const file of ['payments/rules.mjs', 'purchases/rules.mjs', 'store/rules.mjs', 'affiliates/rules.mjs', 'ai/server.mjs']) source = source.replace(`'./${file}'`, href(file));
  worker = (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
  rules = await import(pathToFileURL(path.resolve('payments/rules.mjs')).href);
  aiRules = await import(pathToFileURL(path.resolve('ai/rules.mjs')).href);
});
after(async () => { await db?.close(); delete globalThis.__smartAiSql; });

test('SMART AI is one-time PHP2990 for one year, top-tier, with no monthly product', () => {
  assert.equal(rules.SMART_AI_PRICE, 2990); assert.equal(rules.PLANS.smart_ai.period, 'year');
  assert.equal(rules.PLANS.smart_ai_monthly, undefined);
  assert.equal(rules.paymentInput({ plan: 'smart_ai', reference: 'SMART-001', paidOn: '2026-12-23' }, new Date('2026-12-23T08:00:00Z')).amount, 2990);
  assert.throws(() => rules.paymentInput({ plan: 'smart_ai_monthly', reference: 'SMART-001', paidOn: '2026-12-23' }, new Date('2026-12-23T08:00:00Z')));
  for (const feature of ['voice', 'history', 'reseller', 'store', 'ai_camera', 'ai_voice']) assert.equal(rules.canUse('smart_ai', feature), true);
  assert.equal(rules.canUse('smart_ai_trial', 'store'), false); assert.equal(rules.canUse('smart_ai_trial', 'voice'), false);
});
test('trial starts at sign-up, expires after 72 hours or 25 uses, and never removes a paid base plan', async () => {
  const now = Date.parse('2026-12-23T00:00:00Z');
  const trial = rules.publicUser({ smart_ai_trial_expires_at: '2026-12-26T00:00:00Z', trial_ai_uses: 24 }, now);
  assert.equal(trial.plan, 'smart_ai_trial'); assert.equal(trial.trialUsesRemaining, 1);
  assert.equal(rules.publicUser({ smart_ai_trial_expires_at: '2026-12-26T00:00:00Z', trial_ai_uses: 25 }, now).plan, 'free');
  assert.equal(rules.publicUser({ smart_ai_trial_expires_at: '2026-12-22T00:00:00Z' }, now).plan, 'free');
  const pro = rules.publicUser({ pro_until: '2027-01-01', smart_ai_trial_expires_at: '2026-12-26T00:00:00Z' }, now);
  assert.equal(pro.plan, 'pro'); assert.equal(pro.aiTrial, true); assert.equal(rules.canUse(pro.plan, 'history'), true);
  const registered = await call('/api/auth/register', { method: 'POST', body: { fullName: 'Brand New', email: 'brand-new@test.invalid', password: 'test-password-only' } });
  assert.equal(registered.data.user.plan, 'smart_ai_trial');
  const hours = (Date.parse(registered.data.user.trialEndsAt) - Date.parse(registered.data.user.trialStartedAt)) / 3600000;
  assert.equal(hours, 72);
});
test('Free, Pro and Premium without trial cannot call AI; a trial scan saves once and replay does not duplicate', async () => {
  for (const token of ['free', 'pro', 'premium']) assert.equal((await call('/api/ai/scan', { token, method: 'POST', body: scan(100) })).status, 403);
  mock(clearScan);
  const first = await call('/api/ai/scan', { method: 'POST', body: scan(1) });
  assert.equal(first.status, 200, JSON.stringify(first)); assert.equal(first.data.saved, true); assert.equal(first.data.item.qty, 2);
  const replay = await call('/api/ai/scan', { method: 'POST', body: scan(1) });
  assert.equal(replay.data.replay, true);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_cart_items WHERE user_id=1')).rows[0].n, 1);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM bg_ai_actions WHERE user_id=1 AND status='completed'")).rows[0].n, 1);
  const cart = await call('/api/cart'); assert.equal(cart.data.items[0].name, 'Lucky Me Pancit Canton'); assert.equal(cart.data.items[0].subtotal, 37);
});
test('an unclear scan consumes the completed AI action but never saves a guessed item', async () => {
  mock({ item_name: '', price: 0, quantity: 0, clear: false, confidence: 0.2 });
  const result = await call('/api/ai/scan', { method: 'POST', body: scan(2) });
  assert.equal(result.data.saved, false);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_cart_items WHERE user_id=1')).rows[0].n, 1);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM bg_ai_actions WHERE user_id=1 AND status='completed'")).rows[0].n, 2);
});
test('natural Taglish voice adds cart items and returns the same result on retry', async () => {
  mock(cartVoice);
  const first = await call('/api/ai/voice', { method: 'POST', body: voice(3) });
  assert.equal(first.status, 200, JSON.stringify(first)); assert.equal(first.data.items.length, 1);
  const again = await call('/api/ai/voice', { method: 'POST', body: voice(3) }); assert.equal(again.data.replay, true);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_cart_items WHERE user_id=1')).rows[0].n, 2);
});
test('SMART AI store voice uses existing stock and server prices, never an AI-invented sale price', async () => {
  await db.exec(`INSERT INTO bg_store_items(id,user_id,name,name_key,unit,cost,cash_price,credit_price,stock) VALUES ('${uuid(50)}',2,'Sardinas','sardinas','pcs',10,12,12.5,20);`);
  mock({ action: 'cash_sale', confidence: 0.99, message: 'Sale saved', customer_name: '', amount: 0, items: [{ name: 'sardinas', qty: 2, unit_price: 999 }] });
  const result = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(4, 'store'), transcript: 'benta dalawang sardinas' } });
  assert.equal(result.status, 200, JSON.stringify(result)); assert.equal(result.data.saved, true);
  const sale = (await db.query('SELECT qty::float8 AS qty,unit_price::float8 AS price FROM bg_store_sales WHERE user_id=2')).rows[0];
  assert.equal(sale.qty, 2); assert.equal(sale.price, 12);
  assert.equal(Number((await db.query('SELECT stock FROM bg_store_items WHERE id=$1', [uuid(50)])).rows[0].stock), 18);
});
test('ambiguous store items and wrong-mode actions make no changes', async () => {
  mock({ action: 'cash_sale', confidence: 0.99, message: '', customer_name: '', amount: 0, items: [{ name: 'unknown item', qty: 1, unit_price: 0 }] });
  const result = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(5, 'store'), transcript: 'benta unknown item' } });
  assert.equal(result.status, 422); assert.equal(result.data.saved, false);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_store_sales WHERE user_id=2')).rows[0].n, 1);
  mock({ action: 'cash_sale', confidence: 0.99, message: '', customer_name: '', amount: 0, items: [{ name: 'Sardinas', qty: 1, unit_price: 0 }] });
  const wrong = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: voice(6, 'cart') });
  assert.equal(wrong.data.saved, false);
});
test('SMART AI camera can add store stock with the current editable markup', async () => {
  mock(clearScan);
  const result = await call('/api/ai/scan', { token: 'smart', method: 'POST', body: { ...scan(7, 'store'), cashMarkup: 30, creditExtra: 10 } });
  assert.equal(result.status, 200, JSON.stringify(result));
  const item = (await db.query("SELECT cash_price::float8 AS cash,credit_price::float8 AS credit,stock::float8 AS stock FROM bg_store_items WHERE user_id=2 AND name='Lucky Me Pancit Canton'")).rows[0];
  assert.equal(item.cash, 24.05); assert.equal(item.credit, 25.9); assert.equal(item.stock, 2);
});
test('25 trial actions are enforced atomically and the 26th is refused', async () => {
  await db.query(`DELETE FROM bg_ai_actions WHERE user_id=1`);
  await db.query(`INSERT INTO bg_ai_actions(id,user_id,request_id,kind,status,usage_date,estimated_cost,completed_at)
    SELECT id,1,id,'scan','completed',CURRENT_DATE,0.015,NOW() FROM (SELECT '00000000-0000-4000-8000-'||LPAD((1000+n)::text,12,'0') AS id FROM generate_series(1,24) n) x`);
  mock(clearScan);
  const responses = await Promise.all([call('/api/ai/scan', { method: 'POST', body: scan(2001) }), call('/api/ai/scan', { method: 'POST', body: scan(2002) })]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 403]);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM bg_ai_actions WHERE user_id=1 AND status IN ('reserved','completed')")).rows[0].n, 25);
});
test('100 paid actions per Manila day are enforced; a new day does not reuse the old count', async () => {
  await db.query(`DELETE FROM bg_ai_actions WHERE user_id=2`);
  await db.query(`INSERT INTO bg_ai_actions(id,user_id,request_id,kind,status,usage_date,estimated_cost,completed_at)
    SELECT id,2,id,'scan','completed',(NOW() AT TIME ZONE 'Asia/Manila')::date,0.015,NOW() FROM (SELECT '00000000-0000-4000-8000-'||LPAD((3000+n)::text,12,'0') AS id FROM generate_series(1,99) n) x`);
  await db.query(`INSERT INTO bg_ai_actions(id,user_id,request_id,kind,status,usage_date,estimated_cost,completed_at) VALUES ('${uuid(3999)}',2,'${uuid(3999)}','scan','completed',(NOW() AT TIME ZONE 'Asia/Manila')::date-1,0.015,NOW())`);
  mock(clearScan);
  assert.equal((await call('/api/ai/scan', { token: 'smart', method: 'POST', body: scan(4000) })).status, 200);
  assert.equal((await call('/api/ai/scan', { token: 'smart', method: 'POST', body: scan(4001) })).status, 403);
});
test('yearly SMART AI approval extends one year and creates exactly PHP350/PHP100 pass-up commissions', async () => {
  await db.exec(`INSERT INTO bg_users(full_name,email,plan,smart_ai_until) VALUES ('Second','second@test.invalid','paid',NOW()+INTERVAL '1 year'),('Direct','direct@test.invalid','paid',NOW()+INTERVAL '1 year');
    INSERT INTO bg_users(full_name,email,plan,smart_ai_trial_started_at,smart_ai_trial_expires_at) VALUES ('Buyer','buyer@test.invalid','free',NOW(),NOW()+INTERVAL '3 days');
    UPDATE bg_users SET sponsor_id=(SELECT id FROM bg_users WHERE email='second@test.invalid') WHERE email='direct@test.invalid';
    UPDATE bg_users SET sponsor_id=(SELECT id FROM bg_users WHERE email='direct@test.invalid') WHERE email='buyer@test.invalid';
    INSERT INTO bg_sessions(token,user_id) SELECT 'buyer',id FROM bg_users WHERE email='buyer@test.invalid';`);
  const buyerId = (await db.query(`SELECT id FROM bg_users WHERE email='buyer@test.invalid'`)).rows[0].id;
  const directId = (await db.query(`SELECT id FROM bg_users WHERE email='direct@test.invalid'`)).rows[0].id;
  const secondId = (await db.query(`SELECT id FROM bg_users WHERE email='second@test.invalid'`)).rows[0].id;
  const request = await call('/api/subscription', { token: 'buyer', method: 'POST', body: { plan: 'smart_ai', reference: 'SMART-YEAR1', paidOn: '2026-12-23', amount: 1 } });
  assert.equal(request.status, 201, JSON.stringify(request)); assert.equal(Number(request.data.payment.amount), 2990); assert.equal(request.data.payment.billing_period, 'year');
  await db.query(`UPDATE bg_users SET smart_ai_until='2099-01-01T00:00:00Z' WHERE id=$1`, [buyerId]);
  const approved = await call('/api/admin/payments/' + request.data.payment.id, { token: 'admin', method: 'PATCH', body: { status: 'approved', verified: true } });
  assert.equal(approved.status, 200, JSON.stringify(approved));
  const me = (await call('/api/auth/me', { token: 'buyer' })).data.user;
  assert.equal(me.plan, 'smart_ai'); assert.equal(new Date(me.smartAiUntil).toISOString(), '2100-01-01T00:00:00.000Z');
  const commissions = (await db.query('SELECT beneficiary_id,level,amount::float8 AS amount FROM bg_affiliate_commissions WHERE payment_id=$1 ORDER BY level', [request.data.payment.id])).rows;
  assert.deepEqual(commissions, [{ beneficiary_id: directId, level: 1, amount: 350 }, { beneficiary_id: secondId, level: 2, amount: 100 }]);
});
test('admin totals include approved revenue and completed AI actions at exactly PHP0.015 each', async () => {
  const [before] = (await db.query("SELECT COALESCE((SELECT SUM(amount) FROM bg_payments WHERE status='approved'),0)::float8 AS revenue,(SELECT COUNT(*)::int FROM bg_ai_actions WHERE status='completed') AS actions")).rows;
  const result = await call('/api/admin/payments', { token: 'admin' }); assert.equal(result.status, 200);
  assert.deepEqual(result.data.summary, aiRules.adminTotals(before.revenue, before.actions));
  assert.equal(result.data.summary.estimatedAiCost, Math.round(result.data.summary.aiActions * 0.015 * 100) / 100);
});
test('Gemini retries once after two seconds on rate limit, then uses the fallback model', async () => {
  const { callGemini } = await import(pathToFileURL(path.resolve('ai/gemini.mjs')).href);
  const urls = [], waits = []; let n = 0;
  const fetchImpl = async url => { urls.push(url); n++; if (n < 3) return new Response('{}', { status: 429 }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] }), { status: 200 }); };
  const result = await callGemini({ GEMINI_API_KEY: 'test-only-gemini-key-not-a-real-secret' }, 'voice', { mode: 'cart', transcript: 'test' }, { fetchImpl, sleepImpl: async ms => waits.push(ms) });
  assert.equal(result.model, 'gemini-3.1-flash-lite'); assert.deepEqual(waits, [2000]);
  assert.match(urls[0], /gemini-3\.5-flash-lite/); assert.match(urls[1], /gemini-3\.5-flash-lite/); assert.match(urls[2], /gemini-3\.1-flash-lite/);
});
test('SMART AI voice parses shopping_settings confirmation preview and gates reseller to Premium/SMART AI', async () => {
  await db.query(`DELETE FROM bg_ai_actions WHERE user_id IN (1, 2)`);
  mock({ action: 'shopping_settings', confidence: 0.96, message: 'Budget set', customer_name: '', amount: 0, items: [], budget: 3000, store_name: 'Gaisano Calinan', warning_buffer: 2500 });
  const res = await call('/api/ai/voice', { token: 'trial', method: 'POST', body: { ...voice(500, 'cart'), transcript: 'budget ko 3000 sa Gaisano Calinan warning 2500' } });
  assert.equal(res.status, 200);
  assert.equal(res.data.saved, false);
  assert.equal(res.data.needsConfirmation, true);
  assert.equal(res.data.action, 'shopping_settings');
  assert.deepEqual(res.data.settings, { budget: 3000, warningBuffer: 2500, storeName: 'Gaisano Calinan' });
  const replay = await call('/api/ai/voice', { token: 'trial', method: 'POST', body: { ...voice(500, 'cart'), transcript: 'budget ko 3000 sa Gaisano Calinan warning 2500' } });
  assert.equal(replay.data.replay, true);
  assert.equal(replay.data.needsConfirmation, true);

  mock({ action: 'shopping_settings', confidence: 0.95, message: 'Reseller on', customer_name: '', amount: 0, items: [], reseller_enabled: true, cash_markup: 25, credit_extra: 5 });
  const blocked = await call('/api/ai/voice', { token: 'trial', method: 'POST', body: { ...voice(501, 'cart'), transcript: 'i-on ang reseller mode 25 percent cash' } });
  assert.equal(blocked.status, 200);
  assert.equal(blocked.data.saved, false);
  assert.equal(blocked.data.needsConfirmation, undefined);
  assert.equal(blocked.data.upgrade, 'premium');

  const allowed = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(502, 'cart'), transcript: 'i-on ang reseller mode 25 percent cash 5 percent utang' } });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.data.needsConfirmation, true);
  assert.deepEqual(allowed.data.settings, { resellerEnabled: true, cashMarkup: 25, creditExtra: 5 });

  const wrongMode = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(503, 'store'), transcript: 'budget ko 3000' } });
  assert.equal(wrongMode.data.saved, false);
  assert.equal(wrongMode.data.needsConfirmation, undefined);
});
test('SMART AI voice prepares store_stock_add preview without writing to stock until confirmed', async () => {
  mock({ action: 'store_stock_add', confidence: 0.97, message: 'Add stock', customer_name: '', amount: 0, items: [{ name: 'Sardinas', qty: 12, unit_price: 22, unit: 'pcs' }] });
  const preview = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(504, 'store'), transcript: 'dagdag stock 12 sardinas puhunan 22', cashMarkup: 25, creditExtra: 5 } });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.saved, false);
  assert.equal(preview.data.needsConfirmation, true);
  assert.equal(preview.data.action, 'store_stock_add');
  assert.equal(preview.data.items[0].cashPrice, 27.5);
  assert.equal(preview.data.items[0].creditPrice, 28.6);
  assert.equal(preview.data.items[0].existingStock, 18);
  assert.equal(Number((await db.query('SELECT stock FROM bg_store_items WHERE id=$1', [uuid(50)])).rows[0].stock), 18);

  const confirmed = await call('/api/store/stock', { token: 'smart', method: 'POST', body: { id: preview.data.requestId, items: preview.data.items, cashMarkup: preview.data.cashMarkup, creditExtra: preview.data.creditExtra } });
  assert.equal(confirmed.status, 201);
  assert.equal(Number((await db.query('SELECT stock FROM bg_store_items WHERE id=$1', [uuid(50)])).rows[0].stock), 30);
});
test('SMART AI voice prepares store_item_edit preview for prices and low-stock alert without saving early', async () => {
  mock({ action: 'store_item_edit', confidence: 0.95, message: 'Edit sardinas', customer_name: '', amount: 0, items: [], target_name: 'sardinas', cash_price: 28, credit_price: 30, low_at: 3 });
  const preview = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(505, 'store'), transcript: 'presyo ng sardinas cash 28 utang 30 alert 3' } });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.saved, false);
  assert.equal(preview.data.needsConfirmation, true);
  assert.equal(preview.data.action, 'store_item_edit');
  assert.equal(preview.data.after.cashPrice, 28);
  assert.equal(preview.data.after.creditPrice, 30);
  assert.equal(preview.data.after.lowAt, 3);
  assert.equal(Number((await db.query('SELECT cash_price FROM bg_store_items WHERE id=$1', [uuid(50)])).rows[0].cash_price), 27.5);

  const confirmed = await call(`/api/store/items/${preview.data.itemId}`, { token: 'smart', method: 'PATCH', body: preview.data.after });
  assert.equal(confirmed.status, 200);
  const updated = (await db.query('SELECT cash_price::float8 AS cash, credit_price::float8 AS credit, low_at::float8 AS low FROM bg_store_items WHERE id=$1', [uuid(50)])).rows[0];
  assert.deepEqual(updated, { cash: 28, credit: 30, low: 3 });

  mock({ action: 'store_item_edit', confidence: 0.95, message: 'Edit unknown', customer_name: '', amount: 0, items: [], target_name: 'hindi mahanap', cash_price: 20 });
  const missing = await call('/api/ai/voice', { token: 'smart', method: 'POST', body: { ...voice(506, 'store'), transcript: 'presyo ng hindi mahanap 20' } });
  assert.equal(missing.status, 422);
  assert.equal(missing.data.saved, false);
});
