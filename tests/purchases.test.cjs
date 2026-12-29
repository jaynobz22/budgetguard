const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
let db, worker, rules;
const env = { DATABASE_URL: 'test-only' };
const href = f => JSON.stringify(pathToFileURL(path.resolve(f)).href);
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function call(url, {method='GET', token='pro-token', body}={}) {
 const req = new Request('https://budgetguard.test'+url, {method,headers:{authorization:`Bearer ${token}`,'Content-Type':'application/json'}, ...(body?{body:JSON.stringify(body)}:{})});
 const res = await worker.fetch(req,env,{});
 return {status:res.status,data:await res.json()};
}
const purchase = (n, purchasedOn, extra={}) => ({id:uuid(n), purchasedOn, storeName:'Gaisano Calinan', items:[{name:'Mantika',qty:2,unit:'pcs',unitPrice:90},{name:'Asukal',qty:1,unit:'kg',unitPrice:60}], ...extra});
before(async()=> {
 const {PGlite}=await import('@electric-sql/pglite'); db=new PGlite();
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY, full_name TEXT, email TEXT UNIQUE, password_hash TEXT, plan TEXT, created_at TIMESTAMPTZ DEFAULT NOW()); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES bg_users(id), expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(fs.readFileSync('ai/setup.sql','utf8'));
 await db.exec(fs.readFileSync('purchases/setup.sql','utf8'));
 await db.exec(`INSERT INTO bg_users(full_name,email,plan,credits) VALUES ('Pro','pro@example.test','paid',10),('Pro Two','pro2@example.test','paid',10),('Free','free@example.test','free',0); INSERT INTO bg_sessions(token,user_id) VALUES ('pro-token',1),('pro2-token',2),('free-token',3);`);
 globalThis.__purchaseTestSql = async (chunks,...values)=> (await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 rules=await import(pathToFileURL(path.resolve('purchases/rules.mjs')).href);
 const source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon = () => globalThis.__purchaseTestSql;').replace("'./payments/rules.mjs'",href('payments/rules.mjs')).replace("'./payments/crypto.mjs'",href('payments/crypto.mjs')).replace("'./payments/international.mjs'",href('payments/international.mjs')).replace("'./purchases/rules.mjs'",href('purchases/rules.mjs')).replace("'./affiliates/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('affiliates/rules.mjs')).href)).replace("'./store/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('store/rules.mjs')).href)).replace("'./ai/server.mjs'",href('ai/server.mjs'));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
});
after(async()=>{await db?.close();delete globalThis.__purchaseTestSql;});
const now = new Date('2026-12-21T11:00:00Z');
test('a purchase needs real items and a real, non-future date; the total comes from the items',()=>{
 const ok=rules.purchaseInput({...purchase(1,'2026-12-21'),estimatedTotal:1},now);
 assert.equal(ok.estimatedTotal,240); assert.equal(ok.amountPaid,240);
 assert.equal(rules.purchaseInput(purchase(1,'2026-12-21',{amountPaid:'235.50'}),now).amountPaid,235.5);
 for (const bad of [{items:[]},{purchasedOn:'2026-12-22'},{purchasedOn:'2026-02-30'},{id:'x'},{amountPaid:-1},{items:[{name:'Sabon',qty:0,unitPrice:10}]},{items:[{name:'',qty:1,unitPrice:10}]},{items:[{name:'Sabon',qty:1,unitPrice:-5}]}])
  assert.throws(()=>rules.purchaseInput({...purchase(1,'2026-12-21'),...bad},now));
});
test('a month runs from its first day to the first day of the next month; a year covers twelve months',()=>{
 assert.deepEqual(rules.periodInput('2026','12'),{year:2026,month:12,from:'2026-12-01',to:'2027-01-01'});
 assert.deepEqual(rules.periodInput('2026',null),{year:2026,month:null,from:'2026-01-01',to:'2027-01-01'});
 assert.throws(()=>rules.periodInput('2026','13')); assert.throws(()=>rules.periodInput('abc'));
});
test('Purchase History is read-only at 0 credits; saving without AI deducts 1 credit, saving after AI deducts 0 credits',async()=>{
 assert.equal((await call('/api/purchases?year=2026',{token:'bad'})).status,401);
 assert.equal((await call('/api/purchases?year=2026',{token:'free-token'})).status,200);
 assert.equal((await call('/api/purchases',{token:'free-token',method:'POST',body:purchase(90,'2026-12-01')})).status,403);
 assert.equal((await call('/api/purchases/'+uuid(90),{token:'free-token',method:'DELETE'})).status,403);
 // Simulate an AI cart action in the current session for user 3 (free-token, 0 credits remaining): saving must cost 0 credits and succeed!
 await db.query(`INSERT INTO bg_ai_actions(id,user_id,request_id,kind,status,destination,usage_date,credits_charged,completed_at) VALUES ('ai-free-sess',3,'req-free-sess','voice','completed','cart',CURRENT_DATE,1,NOW())`);
 const savedWithAi = await call('/api/purchases',{token:'free-token',method:'POST',body:purchase(91,'2026-12-01')});
 assert.equal(savedWithAi.status,201);
 assert.equal(savedWithAi.data.creditsCharged,0);
 assert.equal(savedWithAi.data.aiUsedInSession,true);
 // Next save without a new AI action requires 1 credit and is refused at 0 credits.
 assert.equal((await call('/api/purchases',{token:'free-token',method:'POST',body:purchase(92,'2026-12-01')})).status,403);
});
test('monthly and yearly totals add up what was actually paid, from saved purchases only',async()=>{
 assert.equal((await call('/api/purchases',{method:'POST',body:purchase(1,'2026-11-05')})).status,201);
 assert.equal((await call('/api/purchases',{method:'POST',body:purchase(2,'2026-12-01',{amountPaid:250.25,estimatedTotal:9999})})).status,201);
 assert.equal((await call('/api/purchases',{method:'POST',body:purchase(3,'2026-12-20')})).status,201);
 assert.equal((await call('/api/purchases',{method:'POST',body:purchase(4,'2025-12-31',{amountPaid:1000})})).status,201);
 const dec=(await call('/api/purchases?year=2026&month=12')).data;
 assert.equal(dec.total,490.25); assert.equal(dec.count,2); assert.equal(dec.purchases.length,2);
 assert.equal(dec.purchases[0].purchased_on,'2026-12-20'); assert.equal(dec.purchases[1].estimated_total,240); assert.equal(dec.purchases[1].items[0].name,'Mantika');
 const year=(await call('/api/purchases?year=2026')).data;
 assert.equal(year.total,730.25); assert.equal(year.count,3); assert.equal(year.months[10].total,240); assert.equal(year.months[0].count,0);
 assert.equal((await call('/api/purchases?year=2025')).data.total,1000);
 assert.equal((await call('/api/purchases?year=2026&month=13')).status,400);
});
test('saving the same purchase again does not record it twice',async()=>{
 assert.equal((await call('/api/purchases',{method:'POST',body:purchase(3,'2026-12-20')})).status,200);
 assert.equal((await call('/api/purchases?year=2026&month=12')).data.count,2);
});
test('records are private: another account cannot see, overwrite or delete them',async()=>{
 const other=(await call('/api/purchases?year=2026',{token:'pro2-token'})).data;
 assert.equal(other.total,0); assert.equal(other.purchases.length,0);
 assert.equal((await call('/api/purchases',{token:'pro2-token',method:'POST',body:purchase(3,'2026-12-20',{amountPaid:1})})).status,409);
 assert.equal((await call('/api/purchases/'+uuid(3),{token:'pro2-token',method:'DELETE'})).status,404);
 assert.equal((await call('/api/purchases?year=2026&month=12')).data.total,490.25);
});
test('deleting a record removes it from the totals; 0 credits keeps records readable (read-only) and unlocks on top-up',async()=>{
 assert.equal((await call('/api/purchases/'+uuid(3),{method:'DELETE'})).status,200);
 assert.equal((await call('/api/purchases?year=2026&month=12')).data.total,250.25);
 await db.query(`UPDATE bg_users SET credits=0 WHERE id=1`);
 assert.equal((await call('/api/purchases?year=2026')).status,200);
 assert.equal((await call('/api/purchases?year=2026')).data.total,490.25);
 assert.equal((await call('/api/purchases/'+uuid(2),{method:'DELETE'})).status,403);
 await db.query(`UPDATE bg_users SET credits=10 WHERE id=1`);
 assert.equal((await call('/api/purchases?year=2026')).data.total,490.25);
});
test('the CSV has one row per item and neutralises text that looks like a formula',()=>{
 const csv=rules.toCsv([{purchased_on:'2026-12-01',store_name:'=HYPERLINK("x")',estimated_total:240,amount_paid:250.25,items:[{name:'Mantika, 1L',qty:2,unit:'pcs',unitPrice:90,subtotal:180},{name:'Asukal',qty:1,unit:'kg',unitPrice:60,subtotal:60}]}]);
 const lines=csv.trim().split('\r\n'); assert.equal(lines.length,3);
 assert.ok(lines[1].includes(`"'=HYPERLINK(""x"")"`)); assert.ok(lines[1].includes('"Mantika, 1L",2,pcs,90.00,180.00,240.00,250.25')); assert.ok(lines[2].endsWith('Asukal,1,kg,60.00,60.00,,'));
});
test('unlimited_credits accounts save and delete Purchase History without deducting credits',async()=>{
 await db.exec(`INSERT INTO bg_users(full_name,email,plan,credits,unlimited_credits) VALUES ('Unli','unli@example.test','free',0,TRUE);
   INSERT INTO bg_sessions(token,user_id) SELECT 'unli-token',id FROM bg_users WHERE email='unli@example.test';`);
 const saved=await call('/api/purchases',{token:'unli-token',method:'POST',body:purchase(95,'2026-12-21')});
 assert.equal(saved.status,201);
 assert.equal(saved.data.creditsCharged,0);
 assert.equal((await call('/api/purchases/'+uuid(95),{token:'unli-token',method:'DELETE'})).status,200);
});
