const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
let db, worker, rules, aiRules;
const href = f => JSON.stringify(pathToFileURL(path.resolve(f)).href);
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const env = { DATABASE_URL: 'test-only', PAYMENT_ADMIN_KEY: 'test-only-owner-key-not-a-real-secret-12345', GEMINI_API_KEY: 'test-only-gemini-key-not-a-real-secret', __geminiSleep: async () => {} };
async function call(url, { method = 'GET', token = 'trial', body, headers = {}, environment = env } = {}) {
  const requestHeaders = { 'Content-Type': 'application/json', ...headers };
  if (token) requestHeaders.authorization = `Bearer ${token}`;
  const request = new Request('https://budgetguard.test' + url, { method, headers: requestHeaders, ...(body ? { body: JSON.stringify(body) } : {}) });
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
  await db.exec(`INSERT INTO bg_users(full_name,email,plan,credits,has_paid_topup) VALUES ('Trial','trial@test.invalid','free',25,FALSE);
    INSERT INTO bg_users(full_name,email,plan,credits,has_paid_topup) VALUES ('Smart','smart@test.invalid','paid',500,TRUE);
    INSERT INTO bg_users(full_name,email,plan,credits,has_paid_topup) VALUES ('Free','free@test.invalid','free',0,FALSE);
    INSERT INTO bg_users(full_name,email,plan,credits,has_paid_topup) VALUES ('Pro','pro@test.invalid','free',10,FALSE);
    INSERT INTO bg_users(full_name,email,plan,credits,has_paid_topup) VALUES ('Premium','premium@test.invalid','free',10,FALSE);
    INSERT INTO bg_users(full_name,email,plan,is_payment_admin) VALUES ('Admin','admin@test.invalid','free',TRUE);
    INSERT INTO bg_sessions(token,user_id) VALUES ('trial',1),('smart',2),('free',3),('pro',4),('premium',5),('admin',6);`);
  globalThis.__smartAiSql = async (chunks, ...values) => (await db.query(chunks.reduce((s, c, i) => s + c + (i < values.length ? '$' + (i + 1) : ''), ''), values)).rows;
  let source = fs.readFileSync('worker.js', 'utf8').replace("import { neon } from '@neondatabase/serverless';", 'const neon=()=>globalThis.__smartAiSql;');
  for (const file of ['payments/rules.mjs', 'payments/crypto.mjs', 'payments/international.mjs', 'purchases/rules.mjs', 'store/rules.mjs', 'affiliates/rules.mjs', 'ai/server.mjs']) source = source.replace(`'./${file}'`, href(file));
  worker = (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default;
  rules = await import(pathToFileURL(path.resolve('payments/rules.mjs')).href);
  aiRules = await import(pathToFileURL(path.resolve('ai/rules.mjs')).href);
});
after(async () => { await db?.close(); delete globalThis.__smartAiSql; });

test('Credit packs are Pay-As-You-Go with no expiration and unlock all features when credits > 0', () => {
  assert.equal(rules.CREDIT_PACKS.pakyaw.price, 1000); assert.equal(rules.CREDIT_PACKS.pakyaw.credits, 3500);
  assert.equal(rules.CREDIT_PACKS.negosyo.badge, 'Most Popular'); assert.equal(rules.CREDIT_PACKS.pakyaw.badge, 'Best Value');
  assert.equal(rules.paymentInput({ pack: 'negosyo', reference: 'NEGO-001', paidOn: '2026-12-23' }, new Date('2026-12-23T08:00:00Z')).creditsGranted, 1650);
  for (const feature of ['voice', 'history', 'reseller', 'store', 'ai_camera', 'ai_voice']) assert.equal(rules.canUse('free_taste', feature), true);
  assert.equal(rules.canUse('free', 'manual'), true); assert.equal(rules.canUse('free', 'voice'), false);
});
test('new sign-up grants 25 non-expiring free trial credits and unlocks all features', async () => {
  const user25 = rules.publicUser({ credits: 25, has_paid_topup: false });
  assert.equal(user25.plan, 'free_taste'); assert.equal(user25.credits, 25); assert.equal(user25.trialEndsAt, null);
  const zero = rules.publicUser({ credits: 0, has_paid_topup: false });
  assert.equal(zero.plan, 'free'); assert.equal(zero.hasCredits, false);
  const registered = await call('/api/auth/register', { method: 'POST', body: { fullName: 'Brand New', email: 'brand-new@test.invalid', password: 'test-password-only' } });
  assert.equal(registered.data.user.plan, 'free_taste');
  assert.equal(registered.data.user.credits, 25);
  assert.equal(registered.data.user.trialEndsAt, null);
});
test('public voice parsing accepts signup audio in natural order, returns an email ticket, and charges one credit', async () => {
  mock({ fullName: 'Maria Dela Cruz', email: 'maria@example.com', registerIntent: true, confidence: 0.99 });
  const parsed = await call('/api/auth/voice-parse', {
    method: 'POST', token: '', headers: { 'cf-connecting-ip': '198.51.100.40' },
    body: { stage: 'details', audioMime: 'audio/webm', audioBase64: 'YXVkaW8=' },
  });
  assert.equal(parsed.status, 200, JSON.stringify(parsed));
  assert.deepEqual(parsed.data, {
    fullName: 'Maria Dela Cruz', email: 'maria@example.com', registerIntent: true,
    voiceTicket: parsed.data.voiceTicket,
  });
  assert.equal(typeof parsed.data.voiceTicket, 'string');

  const mismatch = await call('/api/auth/register', {
    method: 'POST', token: '',
    body: { fullName: 'Maria Dela Cruz', email: 'other@example.com', password: 'test-password-only', voiceTicket: parsed.data.voiceTicket },
  });
  assert.equal(mismatch.status, 400);

  const registered = await call('/api/auth/register', {
    method: 'POST', token: '',
    body: { fullName: 'Maria Dela Cruz', email: 'maria@example.com', password: 'test-password-only', voiceTicket: parsed.data.voiceTicket },
  });
  assert.equal(registered.status, 200, JSON.stringify(registered));
  assert.equal(registered.data.user.credits, 24);
});
test('natural voice login requests let Gemini select the email without returning credentials', async () => {
  mock({ intent: 'login', email: 'maria@example.com', confidence: 0.99 });
  const parsed = await call('/api/auth/voice-parse', {
    method: 'POST', token: '', headers: { 'cf-connecting-ip': '198.51.100.43' },
    body: { stage: 'login', transcript: 'i-login mo ako sa account na maria at example dot com' },
  });
  assert.equal(parsed.status, 200, JSON.stringify(parsed));
  assert.deepEqual(parsed.data, { intent: 'login', email: 'maria@example.com' });

  mock({ intent: 'other', email: '', confidence: 0.2 });
  const unrelated = await call('/api/auth/voice-parse', {
    method: 'POST', token: '', headers: { 'cf-connecting-ip': '198.51.100.44' },
    body: { stage: 'login', transcript: 'what is the weather today' },
  });
  assert.equal(unrelated.status, 422);
});
test('public voice parsing enforces its per-IP attempt limit and validates Gemini confidence', async () => {
  mock({ fullName: 'Maria Dela Cruz', email: '', registerIntent: false, confidence: 0.99 });
  const ip = '198.51.100.41';
  for (let attempt = 0; attempt < 8; attempt++) {
    const accepted = await call('/api/auth/voice-parse', {
      method: 'POST', token: '', headers: { 'cf-connecting-ip': ip },
      body: { stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==' },
    });
    assert.equal(accepted.status, 200, JSON.stringify(accepted));
  }
  const limited = await call('/api/auth/voice-parse', {
    method: 'POST', token: '', headers: { 'cf-connecting-ip': ip },
    body: { stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==' },
  });
  assert.equal(limited.status, 429);

  const invalid = await call('/api/auth/voice-parse', {
    method: 'POST', token: '', headers: { 'cf-connecting-ip': '198.51.100.42' },
    body: { stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==' },
    environment: { ...env, __geminiFetch: async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ fullName: 'Maria Dela Cruz', email: '', registerIntent: false, confidence: 0.2 }) }] } }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }) },
  });
  assert.equal(invalid.status, 422);
});
test('0-credit accounts cannot call AI; scan deducts 2 credits, voice deducts 1 credit, and replay does not double-charge', async () => {
  assert.equal((await call('/api/ai/scan', { token: 'free', method: 'POST', body: scan(100) })).status, 403);
  mock(clearScan);
  const first = await call('/api/ai/scan', { method: 'POST', body: scan(1) });
  assert.equal(first.status, 200, JSON.stringify(first)); assert.equal(first.data.saved, true); assert.equal(first.data.item.qty, 2);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 23);
  const replay = await call('/api/ai/scan', { method: 'POST', body: scan(1) });
  assert.equal(replay.data.replay, true);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 23);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_cart_items WHERE user_id=1')).rows[0].n, 1);
  const cart = await call('/api/cart'); assert.equal(cart.data.items[0].name, 'Lucky Me Pancit Canton'); assert.equal(cart.data.items[0].subtotal, 37);
});
test('an unclear scan consumes 2 credits but never saves a guessed item; Gemini failure refunds credits', async () => {
  mock({ item_name: '', price: 0, quantity: 0, clear: false, confidence: 0.2 });
  const result = await call('/api/ai/scan', { method: 'POST', body: scan(2) });
  assert.equal(result.data.saved, false);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 21);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM bg_cart_items WHERE user_id=1')).rows[0].n, 1);
  mock({}, 500);
  const failed = await call('/api/ai/scan', { method: 'POST', body: scan(202) });
  assert.equal(failed.status, 503);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 21);
});
test('natural Taglish voice deducts 1 credit per batch, adds items, and returns the same result on retry', async () => {
  mock(cartVoice);
  const first = await call('/api/ai/voice', { method: 'POST', body: voice(3) });
  assert.equal(first.status, 200, JSON.stringify(first)); assert.equal(first.data.items.length, 1);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 20);
  const again = await call('/api/ai/voice', { method: 'POST', body: voice(3) }); assert.equal(again.data.replay, true);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 20);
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
test('concurrent AI scan requests cannot overdraw remaining credits below zero', async () => {
  await db.query(`UPDATE bg_users SET credits=2 WHERE id=1`);
  mock(clearScan);
  const responses = await Promise.all([call('/api/ai/scan', { method: 'POST', body: scan(2001) }), call('/api/ai/scan', { method: 'POST', body: scan(2002) })]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 403]);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 0);
});
test('AI store scan succeeds even when spending the user’s final 2 credits', async () => {
  await db.query(`UPDATE bg_users SET credits=2 WHERE id=1`);
  mock(clearScan);
  const res = await call('/api/ai/scan', { method: 'POST', body: { ...scan(2003, 'store'), cashMarkup: 20, creditExtra: 5 } });
  assert.equal(res.status, 200, JSON.stringify(res));
  assert.equal(res.data.saved, true);
  assert.equal((await call('/api/auth/me', { token: 'trial' })).data.user.credits, 0);
});
test('Credit pack approval grants credits and creates 15% Level 1 / 5% Level 2 affiliate commissions', async () => {
  await db.exec(`INSERT INTO bg_users(full_name,email,plan,has_paid_topup) VALUES ('Second','second@test.invalid','paid',TRUE),('Direct','direct@test.invalid','paid',TRUE);
    INSERT INTO bg_users(full_name,email,plan,credits) VALUES ('Buyer','buyer@test.invalid','free',25);
    UPDATE bg_users SET sponsor_id=(SELECT id FROM bg_users WHERE email='second@test.invalid') WHERE email='direct@test.invalid';
    UPDATE bg_users SET sponsor_id=(SELECT id FROM bg_users WHERE email='direct@test.invalid') WHERE email='buyer@test.invalid';
    INSERT INTO bg_sessions(token,user_id) SELECT 'buyer',id FROM bg_users WHERE email='buyer@test.invalid';`);
  const directId = (await db.query(`SELECT id FROM bg_users WHERE email='direct@test.invalid'`)).rows[0].id;
  const secondId = (await db.query(`SELECT id FROM bg_users WHERE email='second@test.invalid'`)).rows[0].id;
  const request = await call('/api/subscription', { token: 'buyer', method: 'POST', body: { pack: 'negosyo', reference: 'NEGO-YEAR1', paidOn: '2026-12-23', amount: 1 } });
  assert.equal(request.status, 201, JSON.stringify(request)); assert.equal(Number(request.data.payment.amount), 500); assert.equal(request.data.payment.billing_period, 'topup');
  const approved = await call('/api/admin/payments/' + request.data.payment.id, { token: 'admin', method: 'PATCH', body: { status: 'approved', verified: true } });
  assert.equal(approved.status, 200, JSON.stringify(approved));
  const me = (await call('/api/auth/me', { token: 'buyer' })).data.user;
  assert.equal(me.plan, 'credits'); assert.equal(me.credits, 1675);
  const commissions = (await db.query('SELECT beneficiary_id,level,amount::float8 AS amount FROM bg_affiliate_commissions WHERE payment_id=$1 ORDER BY level', [request.data.payment.id])).rows;
  assert.deepEqual(commissions, [{ beneficiary_id: directId, level: 1, amount: 75 }, { beneficiary_id: secondId, level: 2, amount: 25 }]);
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
test('Gemini receives signup microphone audio directly instead of a browser transcript', async () => {
  const { callGemini } = await import(pathToFileURL(path.resolve('ai/gemini.mjs')).href);
  let sent;
  await callGemini({ GEMINI_API_KEY: env.GEMINI_API_KEY }, 'auth', {
    stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==',
  }, {
    fetchImpl: async (_url, options) => {
      sent = JSON.parse(options.body);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{}' }] } }] }), { status: 200 });
    },
  });
  const parts = sent.contents[0].parts;
  assert.deepEqual(parts[1], { inlineData: { mimeType: 'audio/webm', data: 'YQ==' } });
  assert.equal(parts.some(part => part.text?.includes('Transcript:')), false);
});
test('SMART AI voice parses shopping_settings confirmation preview including reseller markup for any credited user', async () => {
  await db.query(`UPDATE bg_users SET credits=25 WHERE id=1`);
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
  const unlocked = await call('/api/ai/voice', { token: 'trial', method: 'POST', body: { ...voice(501, 'cart'), transcript: 'i-on ang reseller mode 25 percent cash 5 percent utang' } });
  assert.equal(unlocked.status, 200);
  assert.equal(unlocked.data.needsConfirmation, true);
  assert.deepEqual(unlocked.data.settings, { resellerEnabled: true, cashMarkup: 25, creditExtra: 5 });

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
test('unlimited_credits accounts can run AI scan and voice without deducting credits', async () => {
  await db.exec(`INSERT INTO bg_users(full_name,email,plan,credits,unlimited_credits) VALUES ('Unli','unli@test.invalid','free',5,TRUE);
    INSERT INTO bg_sessions(token,user_id) SELECT 'unli',id FROM bg_users WHERE email='unli@test.invalid';`);
  mock(clearScan);
  const s = await call('/api/ai/scan', { token: 'unli', method: 'POST', body: scan(600) });
  assert.equal(s.status, 200, JSON.stringify(s));
  assert.equal(s.data.saved, true);
  mock(cartVoice);
  const v = await call('/api/ai/voice', { token: 'unli', method: 'POST', body: voice(601) });
  assert.equal(v.status, 200, JSON.stringify(v));
  assert.equal(v.data.saved, true);
  const me = (await call('/api/auth/me', { token: 'unli' })).data.user;
  assert.equal(me.plan, 'unlimited');
  assert.equal(me.unlimitedCredits, true);
  assert.equal(me.credits, 5);
});
