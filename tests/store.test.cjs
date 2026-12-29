const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
let db, worker, rules, speech;
const env = { DATABASE_URL: 'test-only' };
const href = f => JSON.stringify(pathToFileURL(path.resolve(f)).href);
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function call(url, {method='GET', token='owner-token', body}={}) {
 const req = new Request('https://budgetguard.test'+url, {method,headers:{authorization:`Bearer ${token}`,'Content-Type':'application/json'}, ...(body?{body:JSON.stringify(body)}:{})});
 const res = await worker.fetch(req,env,{});
 return {status:res.status,data:await res.json()};
}
const store = async token => (await call('/api/store',{token})).data;
const itemOf = async (name, token) => (await store(token)).items.find(i=>i.name===name);
before(async()=> {
 const {PGlite}=await import('@electric-sql/pglite'); db=new PGlite();
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY, full_name TEXT, email TEXT UNIQUE, password_hash TEXT, plan TEXT, created_at TIMESTAMPTZ DEFAULT NOW()); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY, user_id INTEGER REFERENCES bg_users(id), expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(fs.readFileSync('ai/setup.sql','utf8'));
 await db.exec(`ALTER TABLE bg_users ADD COLUMN IF NOT EXISTS is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE;`);
 await db.exec(fs.readFileSync('store/setup.sql','utf8'));
 await db.exec(fs.readFileSync('store/setup.sql','utf8'));
 await db.exec(`INSERT INTO bg_users(full_name,email,plan,credits) VALUES ('Owner','owner@example.test','paid',50),('Owner Two','owner2@example.test','paid',50),('Credited','pro@example.test','paid',25),('Zero','free@example.test','free',0);
  INSERT INTO bg_sessions(token,user_id) VALUES ('owner-token',1),('owner2-token',2),('pro-token',3),('free-token',4);`);
 globalThis.__storeTestSql = async (chunks,...values)=> (await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 rules=await import(pathToFileURL(path.resolve('store/rules.mjs')).href);
 speech=await import(pathToFileURL(path.resolve('store/speech.mjs')).href);
 const source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon = () => globalThis.__storeTestSql;').replace("'./payments/rules.mjs'",href('payments/rules.mjs')).replace("'./payments/crypto.mjs'",href('payments/crypto.mjs')).replace("'./payments/international.mjs'",href('payments/international.mjs')).replace("'./purchases/rules.mjs'",href('purchases/rules.mjs')).replace("'./affiliates/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('affiliates/rules.mjs')).href)).replace("'./store/rules.mjs'",href('store/rules.mjs')).replace("'./ai/server.mjs'",href('ai/server.mjs'));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
});
after(async()=>{await db?.close();delete globalThis.__storeTestSql;});

test('an item bought at PHP100 sells at PHP120 cash and PHP125 on utang; both markups are on capital',()=>{
 assert.deepEqual(rules.sellPrices(100),{cashPrice:120,creditPrice:125});
 assert.deepEqual(rules.sellPrices(20),{cashPrice:24,creditPrice:25});
 assert.deepEqual(rules.sellPrices(100,30,10),{cashPrice:130,creditPrice:140});
 assert.throws(()=>rules.sellPrices(100,-1,5));
});
test('the owner can dictate a sale, an utang with the borrower name, or a payment',()=>{
 const items=[{id:'a',name:'Sardinas'},{id:'b',name:'Mantika'}], people=[{id:'x',name:'Aling Nena'}];
 const sale=speech.parseStoreSpeech('benta dalawang sardinas',items,people);
 assert.equal(sale.kind,'cash'); assert.deepEqual(sale.lines,[{name:'Sardinas',qty:2,itemId:'a'}]);
 const utang=speech.parseStoreSpeech('Utang ni Aling Nena dalawang sardinas at isang mantika',items,people);
 assert.equal(utang.kind,'credit'); assert.equal(utang.customerName,'Aling Nena'); assert.equal(utang.customerId,'x');
 assert.deepEqual(utang.lines.map(l=>[l.itemId,l.qty]),[['a',2],['b',1]]);
 const fresh=speech.parseStoreSpeech('utang ni pedro mantika',items,people);
 assert.equal(fresh.customerName,'Pedro'); assert.deepEqual(fresh.lines.map(l=>[l.itemId,l.qty]),[['b',1]]);
 const pay=speech.parseStoreSpeech('bayad ni aling nena 50',items,people);
 assert.equal(pay.kind,'payment'); assert.equal(pay.customerId,'x'); assert.equal(pay.amount,50);
 // An item that is not in stock is never guessed.
 assert.equal(speech.parseStoreSpeech('benta tatlong itlog',items,people).lines[0].itemId,null);
 assert.equal(speech.parseStoreSpeech('benta 1 sardinas tapos utang ni jun 1 mantika',items,people).more,true);
});
test('My Store is unlocked for any user with credits and read-only at 0 credits; requires sign-in',async()=>{
 assert.equal((await call('/api/store',{token:'bad'})).status,401);
 assert.equal((await call('/api/store',{token:'free-token'})).status,200);
 assert.equal((await call('/api/store/stock',{token:'free-token',method:'POST',body:{id:uuid(1),items:[{name:'Sabon',qty:1,unitPrice:10}]}})).status,403);
 assert.equal((await call('/api/store',{token:'pro-token'})).status,200);
 assert.equal((await call('/api/store/stock',{token:'pro-token',method:'POST',body:{id:uuid(1),items:[{name:'Sabon',qty:1,unitPrice:10}]}})).status,201);
 assert.equal((await call('/api/store')).status,200);
});
test('stock from a shopping trip gets its selling prices; buying again adds to the stock and a retry does not double it',async()=>{
 const body={id:uuid(10),items:[{name:'Sardinas',qty:10,unit:'pcs',unitPrice:20},{name:'Mantika',qty:5,unit:'pcs',unitPrice:100},{name:' sardinas ',qty:2,unitPrice:20}]};
 assert.equal((await call('/api/store/stock',{method:'POST',body})).status,201);
 assert.equal((await call('/api/store/stock',{method:'POST',body})).status,200);
 let s=await itemOf('Sardinas'); assert.equal(s.stock,12); assert.equal(s.cashPrice,24); assert.equal(s.creditPrice,25);
 const m=await itemOf('Mantika'); assert.equal(m.cashPrice,120); assert.equal(m.creditPrice,125);
 assert.equal((await call('/api/store/stock',{method:'POST',body:{id:uuid(11),items:[{name:'SARDINAS',qty:3,unitPrice:22}]}})).status,201);
 s=await itemOf('Sardinas'); assert.equal(s.stock,15); assert.equal(s.cost,22); assert.equal(s.cashPrice,26.4);
 for (const bad of [{items:[]},{items:[{name:'',qty:1,unitPrice:1}]},{items:[{name:'X',qty:0,unitPrice:1}]},{items:[{name:'X',qty:1,unitPrice:-1}]},{id:'x'}])
  assert.equal((await call('/api/store/stock',{method:'POST',body:{id:uuid(12),items:[{name:'X',qty:1,unitPrice:1}],...bad}})).status,400);
 assert.equal((await store('owner2-token')).items.length,0);
});
test('a cash sale reduces stock and counts sales and profit for the day; prices come from stock, not the browser',async()=>{
 const m=await itemOf('Mantika');
 const body={id:uuid(20),kind:'cash',lines:[{itemId:m.id,qty:2,unitPrice:1,total:1},{itemId:m.id,qty:1}]};
 const r=await call('/api/store/sales',{method:'POST',body});
 assert.equal(r.status,201); assert.equal(r.data.total,360); assert.equal(r.data.profit,60);
 assert.equal((await call('/api/store/sales',{method:'POST',body})).status,200);
 const s=await store(); assert.equal(s.items.find(i=>i.id===m.id).stock,2);
 assert.equal(s.summary.todaySales,360); assert.equal(s.summary.todayProfit,60); assert.equal(s.summary.todayCash,360); assert.equal(s.sales.length,1);
});
test('an utang needs a name, uses the utang price, reduces stock and is listed under that person',async()=>{
 const m=await itemOf('Mantika');
 assert.equal((await call('/api/store/sales',{method:'POST',body:{id:uuid(30),kind:'credit',lines:[{itemId:m.id,qty:1}]}})).status,400);
 const r=await call('/api/store/sales',{method:'POST',body:{id:uuid(31),kind:'credit',customerName:'Aling Nena',lines:[{itemId:m.id,qty:1}]}});
 assert.equal(r.status,201); assert.equal(r.data.total,125); assert.equal(r.data.profit,25);
 await call('/api/store/sales',{method:'POST',body:{id:uuid(32),kind:'credit',customerName:' aling  nena ',lines:[{itemId:(await itemOf('Sardinas')).id,qty:2}]}});
 const s=await store(); assert.equal(s.customers.length,1); assert.equal(s.customers[0].name,'Aling Nena');
 assert.equal(s.customers[0].balance,125+2*27.5); assert.equal(s.items.find(i=>i.id===m.id).stock,1);
 assert.equal(s.summary.todayCredit,180); assert.equal(s.summary.todaySales,540);
});
test('payments lower the utang but can never be more than what is owed; another owner cannot touch it',async()=>{
 const c=(await store()).customers[0];
 assert.equal((await call(`/api/store/customers/${c.id}/payments`,{method:'POST',body:{id:uuid(40),amount:181}})).status,400);
 assert.equal((await call(`/api/store/customers/${c.id}/payments`,{method:'POST',body:{id:uuid(40),amount:0}})).status,400);
 assert.equal((await call(`/api/store/customers/${c.id}/payments`,{token:'owner2-token',method:'POST',body:{id:uuid(41),amount:50}})).status,400);
 assert.equal((await call(`/api/store/customers/${c.id}/payments`,{method:'POST',body:{id:uuid(42),amount:50}})).status,201);
 assert.equal((await call(`/api/store/customers/${c.id}/payments`,{method:'POST',body:{id:uuid(42),amount:50}})).status,200);
 const s=await store(); assert.equal(s.customers[0].balance,130); assert.equal(s.summary.todayCollected,50);
 const ledger=(await call(`/api/store/customers/${c.id}`)).data.entries;
 assert.equal(ledger.filter(e=>e.type==='credit').length,2); assert.equal(ledger.filter(e=>e.type==='payment').length,1);
 assert.equal((await call(`/api/store/customers/${c.id}`,{token:'owner2-token'})).data.entries.length,0);
});
test('undoing a wrong entry returns the stock; an utang already paid for stays',async()=>{
 const m=await itemOf('Mantika');
 assert.equal((await call(`/api/store/sales/${uuid(20)}-0`,{token:'owner2-token',method:'DELETE'})).status,404);
 assert.equal((await call(`/api/store/sales/${uuid(20)}-0`,{method:'DELETE'})).status,200);
 let s=await store(); assert.equal(s.items.find(i=>i.id===m.id).stock,4); assert.equal(s.summary.todayCash,0);
 // Nena owes 180 and paid 50. Removing the 125 line leaves 55, still more than she paid.
 assert.equal((await call(`/api/store/sales/${uuid(31)}-0`,{method:'DELETE'})).status,200);
 s=await store(); assert.equal(s.customers[0].balance,5); assert.equal(s.items.find(i=>i.id===m.id).stock,5);
 // Removing the last 55 line would leave less utang than the 50 she already paid.
 assert.equal((await call(`/api/store/sales/${uuid(32)}-0`,{method:'DELETE'})).status,409);
 assert.equal((await store()).customers[0].balance,5);
});
test('selling more than the recorded stock leaves stock at zero, and a removed item stops the whole sale',async()=>{
 const m=await itemOf('Mantika'), sd=await itemOf('Sardinas');
 assert.equal((await call('/api/store/sales',{method:'POST',body:{id:uuid(50),kind:'cash',lines:[{itemId:sd.id,qty:1},{itemId:uuid(999),qty:1}]}})).status,409);
 assert.equal((await itemOf('Sardinas')).stock,sd.stock);
 assert.equal((await call('/api/store/sales',{method:'POST',body:{id:uuid(51),kind:'cash',lines:[{itemId:m.id,qty:10}]}})).status,201);
 assert.equal((await itemOf('Mantika')).stock,0); assert.equal(rules.stockState(await itemOf('Mantika')),'out');
});
test('the owner can correct an item; another owner cannot',async()=>{
 const m=await itemOf('Mantika');
 const patch={name:'Mantika 1L',unit:'pcs',cost:100,cashPrice:122,creditPrice:128,stock:6,lowAt:2};
 assert.equal((await call(`/api/store/items/${m.id}`,{token:'owner2-token',method:'PATCH',body:patch})).status,404);
 assert.equal((await call(`/api/store/items/${m.id}`,{method:'PATCH',body:{...patch,stock:-1}})).status,400);
 assert.equal((await call(`/api/store/items/${m.id}`,{method:'PATCH',body:{...patch,name:'sardinas'}})).status,409);
 assert.equal((await call(`/api/store/items/${m.id}`,{method:'PATCH',body:patch})).status,200);
 const now=await itemOf('Mantika 1L'); assert.equal(now.cashPrice,122); assert.equal(now.stock,6); assert.equal(rules.stockState(now),'ok');
 assert.equal(rules.stockState({stock:2,lowAt:2}),'low');
 assert.equal((await call(`/api/store/items/${m.id}`,{token:'owner2-token',method:'DELETE'})).status,404);
});
