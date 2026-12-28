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
test('Pay-As-You-Go Credit Packs unlock all features when credits > 0 and keep Manual + Read-Only views free at 0',()=>{
 assert.deepEqual(Object.keys(rules.CREDIT_PACKS),['starter','sulit','negosyo','pakyaw']);
 assert.equal(rules.CREDIT_PACKS.starter.paypalPrice,120);
 assert.equal(rules.CREDIT_PACKS.starter.price,100); assert.equal(rules.CREDIT_PACKS.starter.credits,250);
 assert.equal(rules.CREDIT_PACKS.sulit.price,250); assert.equal(rules.CREDIT_PACKS.sulit.credits,750);
 assert.equal(rules.CREDIT_PACKS.negosyo.price,500); assert.equal(rules.CREDIT_PACKS.negosyo.credits,1650);
 assert.equal(rules.CREDIT_PACKS.pakyaw.price,1000); assert.equal(rules.CREDIT_PACKS.pakyaw.credits,3500);
 assert.equal(rules.publicUser({plan:'paid',credits:0}).plan,'free');
 assert.equal(rules.publicUser({credits:25,has_paid_topup:false}).plan,'free_taste');
 assert.equal(rules.publicUser({credits:250,has_paid_topup:true}).plan,'credits');
 const freeUser = rules.publicUser({credits:0});
 assert.equal(rules.canUse(freeUser,'manual'),true);
 assert.equal(rules.canUse(freeUser,'history_view'),true);
 assert.equal(rules.canUse(freeUser,'store_view'),true);
 assert.equal(rules.canUse(freeUser,'voice'),false);
 assert.equal(rules.canUse(freeUser,'store'),false);
 const credited = rules.publicUser({credits:25,has_paid_topup:false});
 for (const f of ['manual','voice','history','reseller','store','ai_camera','ai_voice']) assert.equal(rules.canUse(credited,f),true);
});
test('the server sets the amount and credits from the chosen pack and rejects unknown packs',()=>{
 const now=new Date('2026-12-21T09:45:00Z');
 assert.deepEqual(rules.paymentInput({plan:'starter',reference:'ABC-123',paidOn:'2026-12-21',amount:1},now),{plan:'starter',pack:'starter',billingPeriod:'topup',amount:100,creditsGranted:250,reference:'ABC-123',paidOn:'2026-12-21'});
 assert.deepEqual(rules.paymentInput({pack:'negosyo',reference:'ABC-124',paidOn:'2026-12-21',amount:1},now),{plan:'negosyo',pack:'negosyo',billingPeriod:'topup',amount:500,creditsGranted:1650,reference:'ABC-124',paidOn:'2026-12-21'});
 for (const plan of ['free','gold','pro','premium','',null,1]) assert.throws(()=>rules.paymentInput({plan,reference:'ABC-123',paidOn:'2026-12-21'},now));
});
test('PayPal checkout supports every credit pack with the PHP20 fee and matching credits',()=>{
 const now=new Date('2026-12-21T09:45:00Z');
 for (const [pack,amount,credits] of [['starter',120,250],['sulit',270,750],['negosyo',520,1650],['pakyaw',1020,3500]]) {
  const payment=rules.paypalPaymentInput({pack,orderId:`ORDER-${pack}`},now);
  assert.equal(payment.pack,pack);
  assert.equal(payment.amount,amount);
  assert.equal(payment.creditsGranted,credits);
 }
 assert.throws(()=>rules.paypalPaymentInput({pack:'not-a-pack',orderId:'ORDER-INVALID'}));
});
test('PayPal order creation charges the selected pack price plus its processing fee',async()=>{
 const originalFetch=globalThis.fetch, orders=[];
 globalThis.fetch=async(url,options={})=>{
  if(String(url).endsWith('/v1/oauth2/token')){
   assert.equal(options.headers.Authorization,`Basic ${btoa('test-client:test-secret')}`);
   return {ok:true,status:200,json:async()=>({access_token:'test-access-token'})};
  }
  if(String(url).endsWith('/v2/checkout/orders')){
   orders.push(JSON.parse(options.body));
   return {ok:true,status:201,json:async()=>({id:`PAYPAL-${orders.length}`,status:'CREATED'})};
  }
  throw new Error(`Unexpected PayPal request: ${url}`);
 };
 try {
  for(const pack of ['starter','sulit','negosyo','pakyaw']){
   const result=await call('/api/paypal/create-order',{method:'POST',body:{pack},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret'}});
   assert.equal(result.status,200);
  }
 } finally { globalThis.fetch=originalFetch; }
 assert.deepEqual(orders.map(order=>Number(order.purchase_units[0].amount.value)),[120,270,520,1020]);
 assert.deepEqual(orders.map(order=>order.purchase_units[0].custom_id),['1:starter','1:sulit','1:negosyo','1:pakyaw']);
});
test('PayPal credential failures identify live app mismatch without exposing secrets',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({error:'invalid_client'}),{status:401});
 let result;
 try {
  result=await call('/api/paypal/create-order',{method:'POST',body:{pack:'starter'},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret',PAYPAL_ENV:'live'}});
 } finally { globalThis.fetch=originalFetch; }
 assert.equal(result.status,502);
 assert.match(result.data.error,/live API credentials/);
 assert.match(result.data.error,/same PayPal app/);
 assert.doesNotMatch(result.data.error,/test-secret/);
});
test('PayPal capture rejects an order for a different pack before capturing it',async()=>{
 const originalFetch=globalThis.fetch, requests=[];
 globalThis.fetch=async(url)=>{
  const target=String(url);
  if(target.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({access_token:'test-access-token'}),{status:200});
  if(target.endsWith('/v2/checkout/orders/ORDER-STARTER')){
   requests.push('verify-order');
   return new Response(JSON.stringify({purchase_units:[{custom_id:'1:starter',amount:{currency_code:'PHP',value:'120.00'}}]}),{status:200});
  }
  requests.push('unexpected-capture');
  throw new Error(`Unexpected PayPal request: ${target}`);
 };
 let result;
 try {
  result=await call('/api/paypal/capture-order',{method:'POST',body:{pack:'pakyaw',orderId:'ORDER-STARTER'},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret'}});
 } finally { globalThis.fetch=originalFetch; }
 assert.equal(result.status,400);
 assert.deepEqual(requests,['verify-order']);
});
test('payment reference and real, non-future payment date are validated',()=>{
 assert.deepEqual(rules.paymentInput({pack:'pakyaw',reference:' abc-123 ',paidOn:'2026-12-21'},new Date('2026-12-21T09:45:00Z')),{plan:'pakyaw',pack:'pakyaw',billingPeriod:'topup',amount:1000,creditsGranted:3500,reference:'ABC-123',paidOn:'2026-12-21'});
 for (const input of [{pack:'starter',reference:'x',paidOn:'2026-12-21'},{pack:'starter',reference:'ABC123',paidOn:'2026-02-30'},{pack:'starter',reference:'ABC123',paidOn:'2027-01-01'},null]) assert.throws(()=>rules.paymentInput(input,new Date('2026-12-21T09:45:00Z')));
});
test('clients cannot self-upgrade and new registrations start with 25 non-expiring Free Taste credits',async()=>{
 assert.equal((await call('/api/auth/plan',{method:'PATCH',body:{plan:'paid'}})).status,403);
 const result=await call('/api/auth/register',{method:'POST',body:{fullName:'New user',email:'new@example.test',password:'test-password-only',plan:'paid'}});
 assert.equal(result.status,200); assert.equal(result.data.user.plan,'free_taste'); assert.equal(result.data.user.credits,25); assert.equal(result.data.user.trialEndsAt,null);
 const me=(await call('/api/auth/me',{token:result.data.token})).data.user; assert.equal(me.plan,'free_taste'); assert.equal(me.credits,25);
});
test('payment records require sign-in, owner requests require secret, readiness fails closed',async()=>{
 assert.equal((await call('/api/subscription',{token:'bad'})).status,401);
 assert.equal((await call('/api/admin/payments',{token:'shopper-token'})).status,403);
 assert.equal((await call('/api/subscription',{environment:{DATABASE_URL:'test'}})).status,503);
});
test('request amount is server-set and records are private; duplicate/pending references cannot repeat',async()=>{
 const result=await call('/api/subscription',{method:'POST',body:{pack:'starter',reference:'BANK-123',paidOn:'2026-12-21',amount:1,status:'approved',user_id:2}});
 assert.equal(result.status,201);assert.equal(result.data.payment.status,'pending');
 const own=await call('/api/subscription');assert.equal(Number(own.data.payments[0].amount),100);assert.equal(Number(own.data.payments[0].credits_granted),250);
 assert.equal((await call('/api/subscription',{token:'other-token'})).data.payments.length,0);
 assert.equal((await call('/api/subscription',{method:'POST',body:{pack:'starter',reference:'DIFFERENT-123',paidOn:'2026-12-21'}})).status,409);
 assert.equal((await call('/api/subscription',{method:'POST',token:'other-token',body:{pack:'starter',reference:'bank-123',paidOn:'2026-12-21'}})).status,409);
});
test('only confirmed owner approval grants credit packs atomically; repeats do not grant again',async()=>{
 const p=(await call('/api/admin/payments',{token:key})).data.payments[0];
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved'}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{token:'other-token',method:'PATCH',body:{status:'approved',verified:true}})).status,403);
 const approval=await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}});
 assert.equal(approval.status,200,JSON.stringify(approval));
 assert.equal((await call('/api/auth/me')).data.user.credits,250);
 assert.equal((await call('/api/auth/me')).data.user.plan,'credits');
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 assert.equal((await call('/api/auth/me')).data.user.credits,250);
});
test('rejection requires a reason and never grants credits',async()=>{
 const p=(await call('/api/subscription',{token:'other-token',method:'POST',body:{pack:'sulit',reference:'OTHER-456',paidOn:'2026-12-21'}})).data.payment;
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{token:key,method:'PATCH',body:{status:'rejected',verified:true,note:'Reference not found in bank history'}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'other-token'})).data.user.credits,0);
});
test('Negosyo (1650) and Pakyaw (3500) packs accumulate credits accurately',async()=>{
 const req=await call('/api/subscription',{token:'store-token',method:'POST',body:{pack:'negosyo',reference:'NEGO-0001',paidOn:'2026-12-21',amount:1}});
 assert.equal(req.status,201,JSON.stringify(req));
 assert.equal(Number(req.data.payment.amount),500);
 const approval=await call('/api/admin/payments/'+req.data.payment.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}});
 assert.equal(approval.status,200,JSON.stringify(approval));
 assert.equal((await call('/api/auth/me',{token:'store-token'})).data.user.credits,1650);
 const req2=await call('/api/subscription',{token:'store-token',method:'POST',body:{pack:'pakyaw',reference:'PAKY-0002',paidOn:'2026-12-21'}});
 assert.equal(req2.status,201);
 assert.equal((await call('/api/admin/payments/'+req2.data.payment.id,{token:key,method:'PATCH',body:{status:'approved',verified:true}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'store-token'})).data.user.credits,5150);
});
test('the database refuses a payment whose amount does not match its pack',async()=>{
 await assert.rejects(db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan,billing_period,credits_granted) VALUES ('x',2,'CHEAP-0001','2026-12-21',100,'negosyo','topup',1650)`));
 await assert.rejects(db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan,billing_period,credits_granted) VALUES ('y',2,'ODD-00001','2026-12-21',500,'gold','topup',500)`));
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
 const req=await call('/api/subscription',{token:'other-token',method:'POST',body:{pack:'sulit',reference:'OWNER-NEW123',paidOn:'2026-12-21'}});
 assert.equal(req.status,201);
 const url='/api/admin/payments/'+req.data.payment.id;
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:false}})).status,400);
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:true}})).status,200);
 assert.equal((await call('/api/auth/me',{token:'other-token'})).data.user.credits,750);
 assert.equal((await call(url,{token:'owner-session',method:'PATCH',body:{status:'approved',verified:true}})).status,409);
 await db.exec(`UPDATE bg_users SET is_payment_admin=FALSE WHERE email='jdabblogger@gmail.com'`);

test('payments/credits-setup.sql migrates legacy accounts idempotently without losing data or double-granting',async()=>{
 const {PGlite}=await import('@electric-sql/pglite'); const mdb=new PGlite();
 try{
  await mdb.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY,full_name TEXT,email TEXT UNIQUE,plan TEXT,pro_until TIMESTAMPTZ,premium_until TIMESTAMPTZ,smart_ai_until TIMESTAMPTZ,smart_ai_trial_started_at TIMESTAMPTZ,smart_ai_trial_expires_at TIMESTAMPTZ,sponsor_id INTEGER,referral_code TEXT);
    CREATE TABLE bg_payments(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES bg_users(id),reference VARCHAR(80) NOT NULL UNIQUE,paid_on DATE NOT NULL,amount NUMERIC(10,2) NOT NULL DEFAULT 150,status TEXT NOT NULL DEFAULT 'pending',review_note VARCHAR(300) NOT NULL DEFAULT '',pro_until TIMESTAMPTZ,plan TEXT NOT NULL DEFAULT 'pro',billing_period TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE bg_ai_actions(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,request_id TEXT NOT NULL,kind TEXT NOT NULL,status TEXT NOT NULL,destination TEXT NOT NULL DEFAULT 'cart',usage_date DATE NOT NULL);
    CREATE TABLE bg_purchases(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,purchased_on DATE NOT NULL);
    CREATE TABLE bg_affiliate_commissions(id TEXT PRIMARY KEY,payment_id TEXT NOT NULL,beneficiary_id INTEGER NOT NULL,buyer_id INTEGER NOT NULL,level INTEGER NOT NULL,plan TEXT NOT NULL,amount NUMERIC(12,2) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(payment_id,level));
    INSERT INTO bg_users(full_name,email,plan) VALUES ('Free User','free@legacy.test','free');
    INSERT INTO bg_users(full_name,email,plan,pro_until) VALUES ('Pro User','pro@legacy.test','paid',NOW()+INTERVAL '10 days');
    INSERT INTO bg_ai_actions(id,user_id,request_id,kind,status,usage_date) VALUES ('a1',1,'r1','voice','completed',CURRENT_DATE);`);
  const sql=fs.readFileSync('payments/credits-setup.sql','utf8');
  await mdb.exec(sql);
  await mdb.exec(sql);
  const rows=(await mdb.query('SELECT email,credits,has_paid_topup,credits_migrated FROM bg_users ORDER BY id')).rows;
  assert.deepEqual(rows,[
    {email:'free@legacy.test',credits:24,has_paid_topup:false,credits_migrated:true},
    {email:'pro@legacy.test',credits:250,has_paid_topup:false,credits_migrated:true}
  ]);
 } finally { await mdb.close(); }
});

 assert.equal((await call('/api/admin/payments',{token:'owner-session'})).status,403);
});

test('unlimited_credits accounts unlock all features regardless of numeric credits while new sign-ups remain finite',()=>{
 const unli=rules.publicUser({credits:0,unlimited_credits:true,has_paid_topup:false});
 assert.equal(unli.plan,'unlimited');
 assert.equal(unli.unlimitedCredits,true);
 assert.equal(unli.hasCredits,true);
 assert.equal(unli.aiTrial,false);
 for (const f of ['manual','voice','history','reseller','store','ai_camera','ai_voice']) assert.equal(rules.canUse(unli,f),true);
});
