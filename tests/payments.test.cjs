const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
let db, worker, rules;
const key = 'test-only-owner-key-not-a-real-secret-12345';
const env = { DATABASE_URL: 'test-only', PAYMENT_ADMIN_KEY:key };
async function call(url, {method='GET', token='shopper-token', body, environment=env}={}) {
 const req = new Request('https://budgetguard.test'+url, {method,headers:{authorization:`Bearer ${token}`,'Content-Type':'application/json'}, ...(body?{body:JSON.stringify(body)}:{})});
 const res = await worker.fetch(req,environment,{});
 return {status:res.status,data:await res.json()};
}
before(async()=> {
 const {PGlite}=await import('@electric-sql/pglite'); db=new PGlite();
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY, full_name TEXT, email TEXT UNIQUE, password_hash TEXT, plan TEXT, created_at TIMESTAMPTZ DEFAULT NOW()); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES bg_users(id), expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
 await db.exec(`ALTER TABLE bg_users ADD COLUMN pro_until TIMESTAMPTZ; CREATE TABLE bg_payments (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES bg_users(id), reference VARCHAR(80) NOT NULL UNIQUE, paid_on DATE NOT NULL, amount NUMERIC(10,2) NOT NULL DEFAULT 150 CHECK (amount = 150), status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), review_note VARCHAR(300) NOT NULL DEFAULT '', pro_until TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`);
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(fs.readFileSync('ai/setup.sql','utf8'));
 await db.exec(fs.readFileSync('affiliates/setup.sql','utf8'));
 await db.exec(`ALTER TABLE bg_users ADD COLUMN is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE;`);
 await db.exec(`INSERT INTO bg_users(full_name,email,plan) VALUES ('Shopper','shopper@example.test','paid'),('Other','other@example.test','free'); INSERT INTO bg_users(full_name,email,plan) VALUES ('Store owner','store@example.test','free'); INSERT INTO bg_sessions(token,user_id) VALUES ('shopper-token',1),('other-token',2),('store-token',3);`);
 globalThis.__paymentTestSql = async (chunks,...values)=> (await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 rules=await import(pathToFileURL(path.resolve('payments/rules.mjs')).href);
 const source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon = () => globalThis.__paymentTestSql;').replace("'./payments/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('payments/rules.mjs')).href)).replace("'./purchases/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('purchases/rules.mjs')).href)).replace("'./affiliates/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('affiliates/rules.mjs')).href)).replace("'./store/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('store/rules.mjs')).href)).replace("'./ai/server.mjs'",JSON.stringify(pathToFileURL(path.resolve('ai/server.mjs')).href));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
});
after(async()=>{await db?.close();delete globalThis.__paymentTestSql;});
test('Pro is PHP150/month and expired or legacy paid flags do not grant access',()=>{
 assert.equal(rules.PRO_PRICE,150);
 assert.equal(rules.publicUser({plan:'paid'}).plan,'free');
 assert.equal(rules.publicUser({pro_until:'2026-01-01'},Date.parse('2026-01-01')).plan,'free');
 assert.equal(rules.publicUser({pro_until:'2026-02-01'},Date.parse('2026-01-01')).plan,'pro');
});
test('Premium is PHP1500/year; Free has scan and manual entry only, Pro adds voice and history, Premium adds reseller pricing',()=>{
 assert.equal(rules.PREMIUM_PRICE,1500);assert.equal(rules.PLANS.premium.period,'year');assert.equal(rules.PLANS.pro.period,'month');
 const now=Date.parse('2026-01-01');
 assert.equal(rules.publicUser({premium_until:'2026-06-01'},now).plan,'premium');
 assert.equal(rules.publicUser({premium_until:'2026-06-01',pro_until:'2026-09-01'},now).plan,'premium');
 assert.equal(rules.publicUser({premium_until:'2025-12-31',pro_until:'2026-02-01'},now).plan,'pro');
 assert.equal(rules.publicUser({premium_until:'2025-12-31'},now).plan,'free');
 const allowed=plan=>['voice','history','reseller'].filter(f=>rules.canUse(plan,f));
 assert.deepEqual(allowed('free'),[]);
 assert.deepEqual(allowed('pro'),['voice','history']);
 assert.deepEqual(allowed('premium'),['voice','history','reseller']);
 assert.deepEqual(allowed('paid'),[]);assert.equal(rules.canUse('premium','unknown'),false);
});
test('the server sets the amount from the chosen plan and rejects unknown plans',()=>{
 const now=new Date('2026-12-21T09:45:00Z');
 assert.equal(rules.paymentInput({plan:'pro',reference:'ABC-123',paidOn:'2026-12-21',amount:1},now).amount,150);
 assert.equal(rules.paymentInput({plan:'premium',reference:'ABC-123',paidOn:'2026-12-21',amount:1},now).amount,1500);
 for (const plan of ['free','gold','',null,1]) assert.throws(()=>rules.paymentInput({plan,reference:'ABC-123',paidOn:'2026-12-21'},now));
});
test('payment reference and real, non-future payment date are validated',()=>{
 assert.deepEqual(rules.paymentInput({reference:' abc-123 ',paidOn:'2026-12-21'},new Date('2026-12-21T09:45:00Z')),{plan:'pro',billingPeriod:'month',amount:150,reference:'ABC-123',paidOn:'2026-12-21'});
 for (const input of [{reference:'x',paidOn:'2026-12-21'},{reference:'ABC123',paidOn:'2026-02-30'},{reference:'ABC123',paidOn:'2027-01-01'},null]) assert.throws(()=>rules.paymentInput(input,new Date('2026-12-21T09:45:00Z')));
});
test('clients cannot self-upgrade and new registrations start Free with an AI-only trial',async()=>{
 assert.equal((await call('/api/auth/plan',{method:'PATCH',body:{plan:'paid'}})).status,403);
 const result=await call('/api/auth/register',{method:'POST',body:{fullName:'New user',email:'new@example.test',password:'test-password-only',plan:'paid'}});
 assert.equal(result.status,200); assert.equal(result.data.user.plan,'smart_ai_trial'); assert.equal(result.data.user.basePlan,'free');
 assert.equal(result.data.user.canStore,undefined); assert.equal(result.data.user.trialUsesRemaining,25);
 const me=(await call('/api/auth/me',{token:result.data.token})).data.user; assert.equal(me.plan,'smart_ai_trial'); assert.equal(me.basePlan,'free');
});
test('payment records require sign-in, owner requests require secret, readiness fails closed',async()=>{
 assert.equal((await call('/api/subscription',{token:'bad'})).status,401);
 assert.equal((await call('/api/admin/payments',{token:'shopper-token'})).status,403);
 assert.equal((await call('/api/subscription',{environment:{DATABASE_URL:'test'}})).status,503);
});
test('request amount is server-set and records are private; duplicate/pending references cannot repeat',async()=>{
 const result=await call('/api/subscription',{method:'POST',body:{reference:'BANK-123',paidOn:'2026-12-21',amount:1,status:'approved',user_id:2}});
 assert.equal(result.status,201);assert.equal(result.data.payment.status,'pending');
 const own=await call('/api/subscription');assert.equal(Number(own.data.payments[0].amount),150);assert.equal(own.data.user.plan,'free');
 assert.equal((await call('/api/subscription',{token:'other-token'})).data.payments.length,0);
 assert.equal((await call('/api/subscription',{method:'POST',body:{reference:'DIFFERENT-123',paidOn:'2026-12-21'}})).status,409);
 assert.equal((await call('/api/subscription',{method:'POST',token:'other-token',body:{reference:'bank-123',paidOn:'2026-12-21'}})).status,409);
});
test('only confirmed owner approval grants one calendar month, including month-end clamp; repeats do not grant again',async()=>{
 const p=(await call('/api/admin/payments',{token:key})).data.payments[0];
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved'}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{token:'other-token',method:'PATCH',body:{status:'approved',verified:true}})).status,403);
 await db.query(`UPDATE bg_users SET pro_until='2099-01-31T10:00:00Z' WHERE id=1`);
 const approval=await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}});
 assert.equal(approval.status,200,JSON.stringify(approval));assert.equal(new Date(approval.data.payment.pro_until).toISOString(),'2099-02-28T10:00:00.000Z');
 assert.equal((await call('/api/auth/me')).data.user.plan,'pro');
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 assert.equal(new Date((await call('/api/auth/me')).data.user.proUntil).toISOString(),'2099-02-28T10:00:00.000Z');
});
test('rejection requires a reason and never grants paid access',async()=>{
 const p=(await call('/api/subscription',{token:'other-token',method:'POST',body:{reference:'OTHER-456',paidOn:'2026-12-21'}})).data.payment;
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true,note:'Reference not found in bank history'}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'other-token'})).data.user.plan,'free');
});
test('a Premium request records PHP1500 and approval grants one year of Premium, extended on renewal',async()=>{
 const req=await call('/api/subscription',{token:'store-token',method:'POST',body:{plan:'premium',reference:'YEAR-0001',paidOn:'2026-12-21',amount:150}});
 assert.equal(req.status,201,JSON.stringify(req));
 const own=await call('/api/subscription',{token:'store-token'});
 assert.equal(Number(own.data.payments[0].amount),1500);assert.equal(own.data.payments[0].plan,'premium');assert.equal(own.data.user.plan,'free');
 await db.query(`UPDATE bg_users SET premium_until='2099-03-15T10:00:00Z' WHERE id=3`);
 const approval=await call('/api/admin/payments/'+req.data.payment.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}});
 assert.equal(approval.status,200,JSON.stringify(approval));
 const me=(await call('/api/auth/me',{token:'store-token'})).data.user;
 assert.equal(me.plan,'premium');assert.equal(new Date(me.premiumUntil).toISOString(),'2100-03-15T10:00:00.000Z');assert.equal(me.proUntil,null);
 assert.equal((await call('/api/admin/payments/'+req.data.payment.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 assert.equal(new Date((await call('/api/auth/me',{token:'store-token'})).data.user.premiumUntil).toISOString(),'2100-03-15T10:00:00.000Z');
});
test('a Pro month paid while Premium is active starts after Premium ends and does not shorten it',async()=>{
 const req=await call('/api/subscription',{token:'store-token',method:'POST',body:{plan:'pro',reference:'MONTH-0002',paidOn:'2026-12-21'}});
 assert.equal(req.status,201);
 assert.equal((await call('/api/admin/payments/'+req.data.payment.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,200);
 const me=(await call('/api/auth/me',{token:'store-token'})).data.user;
 assert.equal(me.plan,'premium');assert.equal(new Date(me.premiumUntil).toISOString(),'2100-03-15T10:00:00.000Z');assert.equal(new Date(me.proUntil).toISOString(),'2100-04-15T10:00:00.000Z');
});
test('the database refuses a payment whose amount does not match its plan',async()=>{
 await assert.rejects(db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ('x',2,'CHEAP-0001','2026-12-21',150,'premium')`));
 await assert.rejects(db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ('y',2,'ODD-00001','2026-12-21',1500,'gold')`));
});

test('only the explicitly granted owner account can administer by session; names and submitted admin flags grant nothing',async()=>{
 await db.exec(`INSERT INTO bg_users(full_name,email,plan) VALUES ('Julius Dabon','jdabblogger@gmail.com','free'); INSERT INTO bg_sessions(token,user_id) SELECT 'owner-session',id FROM bg_users WHERE email='jdabblogger@gmail.com';`);
 assert.equal((await call('/api/admin/payments',{token:'owner-session'})).status,403);
 await db.exec(fs.readFileSync('payments/admin-setup.sql','utf8'));
 await db.exec(fs.readFileSync('payments/admin-setup.sql','utf8'));
 assert.equal((await call('/api/auth/me',{token:'owner-session'})).data.user.isPaymentAdmin,true);
 assert.equal((await call('/api/admin/payments',{token:'owner-session'})).status,200);
 const fake=await call('/api/auth/register',{method:'POST',body:{fullName:'Julius Dabon',email:'impostor@example.test',password:'test-password-only',is_payment_admin:true,isPaymentAdmin:true}});
 assert.equal(fake.data.user.isPaymentAdmin,false);
 assert.equal((await call('/api/admin/payments',{token:fake.data.token})).status,403);
 assert.equal((await call('/api/admin/payments',{token:'invalid'})).status,401);
 const req=await call('/api/subscription',{token:'other-token',method:'POST',body:{plan:'pro',reference:'OWNER-NEW123',paidOn:'2026-12-21'}});
 assert.equal(req.status,201);
 const url='/api/admin/payments/'+req.data.payment.id;
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:false}})).status,400);
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:true}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'other-token'})).data.user.plan,'pro');
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 await db.exec(`UPDATE bg_users SET is_payment_admin=FALSE WHERE email='jdabblogger@gmail.com'`);
 assert.equal((await call('/api/admin/payments',{token:'owner-session'})).status,403);
});
