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
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY, full_name TEXT, email TEXT UNIQUE, password_hash TEXT, plan TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES bg_users(id), expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(`INSERT INTO bg_users(full_name,email,plan) VALUES ('Shopper','shopper@example.test','paid'),('Other','other@example.test','free'); INSERT INTO bg_sessions(token,user_id) VALUES ('shopper-token',1),('other-token',2);`);
 globalThis.__paymentTestSql = async (chunks,...values)=> (await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 rules=await import(pathToFileURL(path.resolve('payments/rules.mjs')).href);
 const source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon = () => globalThis.__paymentTestSql;').replace("'./payments/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('payments/rules.mjs')).href)).replace("'./purchases/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('purchases/rules.mjs')).href));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
});
after(async()=>{await db?.close();delete globalThis.__paymentTestSql;});
test('Pro is PHP150/month and expired or legacy paid flags do not grant access',()=>{
 assert.equal(rules.PRO_PRICE,150);
 assert.equal(rules.publicUser({plan:'paid'}).plan,'free');
 assert.equal(rules.publicUser({pro_until:'2026-01-01'},Date.parse('2026-01-01')).plan,'free');
 assert.equal(rules.publicUser({pro_until:'2026-02-01'},Date.parse('2026-01-01')).plan,'paid');
});
test('payment reference and real, non-future payment date are validated',()=>{
 assert.deepEqual(rules.paymentInput({reference:' abc-123 ',paidOn:'2026-12-21'},new Date('2026-12-21T09:45:00Z')),{reference:'ABC-123',paidOn:'2026-12-21'});
 for (const input of [{reference:'x',paidOn:'2026-12-21'},{reference:'ABC123',paidOn:'2026-02-30'},{reference:'ABC123',paidOn:'2027-01-01'},null]) assert.throws(()=>rules.paymentInput(input,new Date('2026-12-21T09:45:00Z')));
});
test('clients cannot self-upgrade and new registrations always start Free',async()=>{
 assert.equal((await call('/api/auth/plan',{method:'PATCH',body:{plan:'paid'}})).status,403);
 const result=await call('/api/auth/register',{method:'POST',body:{fullName:'New user',email:'new@example.test',password:'test-password-only',plan:'paid'}});
 assert.equal(result.status,200); assert.equal(result.data.user.plan,'free');
 assert.equal((await call('/api/auth/me')).data.user.plan,'free');
});
test('payment records require sign-in, owner requests require secret, readiness fails closed',async()=>{
 assert.equal((await call('/api/subscription',{token:'bad'})).status,401);
 assert.equal((await call('/api/admin/payments',{token:'shopper-token'})).status,401);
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
 assert.equal((await call('/api/admin/payments/'+p.id,{token:'other-token',method:'PATCH',body:{status:'approved',verified:true}})).status,401);
 await db.query(`UPDATE bg_users SET pro_until='2099-01-31T10:00:00Z' WHERE id=1`);
 const approval=await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}});
 assert.equal(approval.status,200,JSON.stringify(approval));assert.equal(new Date(approval.data.payment.pro_until).toISOString(),'2099-02-28T10:00:00.000Z');
 assert.equal((await call('/api/auth/me')).data.user.plan,'paid');
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 assert.equal(new Date((await call('/api/auth/me')).data.user.proUntil).toISOString(),'2099-02-28T10:00:00.000Z');
});
test('rejection requires a reason and never grants paid access',async()=>{
 const p=(await call('/api/subscription',{token:'other-token',method:'POST',body:{reference:'OTHER-456',paidOn:'2026-12-21'}})).data.payment;
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true,note:'Reference not found in bank history'}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'other-token'})).data.user.plan,'free');
});
