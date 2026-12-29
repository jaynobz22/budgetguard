const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
let db,worker,rules;const env={DATABASE_URL:'test-only',PAYMENT_ADMIN_KEY:'test-only-not-a-real-key-longer-than-32-characters'};
const QR='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6au0AAAAASUVORK5CYII=';
const href=f=>JSON.stringify(pathToFileURL(path.resolve(f)).href);
async function call(url,{method='GET',token='u1',body}={}){const res=await worker.fetch(new Request('https://budgetguard.test'+url,{method,headers:{authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,{});return {status:res.status,data:await res.json()}}
async function payment(user,plan,ref){const [p]= (await db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan) VALUES ($1,$2,$3,'2026-12-21',$4,$5) RETURNING *`,[crypto.randomUUID(),user,ref,plan==='premium'?1500:150,plan])).rows;return p}
async function approve(p){return call('/api/admin/payments/'+p.id,{method:'PATCH',token:'admin',body:{status:'approved',verified:true}})}
async function earned(id){return Number((await db.query('SELECT COALESCE(SUM(amount),0) AS n FROM bg_affiliate_commissions WHERE beneficiary_id=$1',[id])).rows[0].n)}
before(async()=>{
 const {PGlite}=await import('@electric-sql/pglite');db=new PGlite();
 await db.exec(`CREATE TABLE bg_users(id SERIAL PRIMARY KEY,full_name TEXT,email TEXT UNIQUE,password_hash TEXT,plan TEXT,created_at TIMESTAMPTZ DEFAULT NOW(),is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE); CREATE TABLE bg_sessions(token TEXT PRIMARY KEY,user_id INTEGER REFERENCES bg_users(id),expires_at TIMESTAMPTZ DEFAULT NOW()+INTERVAL '7 days');`);
 await db.exec(fs.readFileSync('payments/setup.sql','utf8'));
 await db.exec(fs.readFileSync('ai/setup.sql','utf8'));
 await db.exec(fs.readFileSync('affiliates/setup.sql','utf8'));await db.exec(fs.readFileSync('affiliates/setup.sql','utf8'));
 // Parent 1 -> direct 2 -> buyer 3. Extra parent 4 must never earn a third-level commission.
 await db.exec(`INSERT INTO bg_users(full_name,email,plan,pro_until) VALUES ('Parent','parent@test.invalid','paid',NOW()+INTERVAL '1 year'),('Direct','direct@test.invalid','paid',NOW()+INTERVAL '1 year'),('Buyer','buyer@test.invalid','free',NULL),('Third level','third@test.invalid','paid',NOW()+INTERVAL '1 year'),('Never referred','zero@test.invalid','free',NULL); UPDATE bg_users SET sponsor_id=4 WHERE id=1; UPDATE bg_users SET sponsor_id=1 WHERE id=2; UPDATE bg_users SET sponsor_id=2 WHERE id=3; INSERT INTO bg_users(full_name,email,plan,is_payment_admin) VALUES ('Admin','admin@test.invalid','free',TRUE); INSERT INTO bg_sessions(token,user_id) VALUES ('u1',1),('u2',2),('buyer',3),('free',5),('admin',6);`);
 globalThis.__affiliateSql=async(chunks,...values)=>(await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 let source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon=()=>globalThis.__affiliateSql;');
 for(const f of ['payments/rules.mjs','payments/crypto.mjs','payments/international.mjs','purchases/rules.mjs','store/rules.mjs','affiliates/rules.mjs','ai/server.mjs'])source=source.replace(JSON.stringify('./'+f).replaceAll('"',"'"),href(f));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
 rules=await import(pathToFileURL(path.resolve('affiliates/rules.mjs')).href);
});
after(async()=>{await db?.close();delete globalThis.__affiliateSql});
test('every account has a unique QR code and dashboard, including Free',async()=>{
 const codes=(await db.query('SELECT referral_code FROM bg_users')).rows.map(u=>u.referral_code);assert.equal(new Set(codes).size,codes.length);codes.forEach(c=>assert.match(c,/^BG-[A-F0-9]{20}$/));
 const free=await call('/api/affiliate',{token:'free'});assert.equal(free.status,200);assert.equal(free.data.eligible,false);assert.equal(free.data.eligiblePremium,false);assert.equal((await call('/api/affiliate')).data.eligiblePremium,false);assert.equal(free.data.summary.available,0);
 assert.equal((await call('/api/affiliate',{token:'invalid'})).status,401);
});
test('QR referral attaches only at registration; existing accounts cannot change sponsor or inject an admin flag',async()=>{
 const code=(await db.query('SELECT referral_code FROM bg_users WHERE id=1')).rows[0].referral_code;
 const r=await call('/api/auth/register',{method:'POST',body:{fullName:'New shopper',email:'new@test.invalid',password:'testing-password-only',referralCode:code,sponsor_id:4,isPaymentAdmin:true}});assert.equal(r.status,200);assert.equal(r.data.user.isPaymentAdmin,false);
 assert.equal((await db.query('SELECT sponsor_id FROM bg_users WHERE id=$1',[r.data.user.id])).rows[0].sponsor_id,1);
 assert.equal((await call('/api/affiliate',{method:'PATCH',body:{sponsor_id:4}})).status,404);
});
test('approved Pro PHP150 earns exactly 10 direct and 5 second level; no third level and no repeat approval',async()=>{
 const p=await payment(3,'pro','PRO-TEST0001');assert.equal(await earned(1),0);assert.equal((await approve(p)).status,200);assert.equal(await earned(2),10);assert.equal(await earned(1),5);assert.equal(await earned(4),0);assert.equal((await approve(p)).status,409);assert.equal(await earned(2),10);
});
test('approved Premium PHP1500 earns 250 direct and 50 second level, including a renewal',async()=>{
 await db.exec(`UPDATE bg_users SET premium_until=NOW()+INTERVAL '1 year' WHERE id IN (1,2)`);
 for(const ref of ['PREM-TEST01','PREM-TEST02'])assert.equal((await approve(await payment(3,'premium',ref))).status,200);
 assert.equal(await earned(2),510);assert.equal(await earned(1),105);assert.equal(await earned(4),0);
});
test('Free direct sponsor is skipped: next qualified earns 10 and following earns 5; no held earnings after renewal',async()=>{
 await db.exec(`UPDATE bg_users SET pro_until=NOW()-INTERVAL '1 day',premium_until=NULL WHERE id=2`);
 assert.equal((await approve(await payment(3,'pro','FREE-DIRECT1'))).status,200);assert.equal(await earned(2),510);assert.equal(await earned(1),115);assert.equal(await earned(4),5);
 await db.exec(`UPDATE bg_users SET pro_until=NOW()+INTERVAL '1 year' WHERE id=2`);assert.equal(await earned(2),510);
});
test('rejected or pending payments never earn; a failed verification cannot approve',async()=>{
 const p=await payment(3,'pro','REJECT-TEST1');assert.equal(await earned(2),510);
 assert.equal((await call('/api/admin/payments/'+p.id,{method:'PATCH',token:'admin',body:{status:'approved',verified:false}})).status,400);
 assert.equal((await call('/api/admin/payments/'+p.id,{method:'PATCH',token:'admin',body:{status:'rejected',verified:true,note:'No bank transfer'}})).status,200);assert.equal(await earned(2),510);
});
test('minimum payout is 500; invalid QR, wrong amount and insufficient balance are refused',async()=>{
 const input={amount:500,recipientName:'Direct',qr:QR};assert.equal(rules.payoutInput(input).amount,500);
 for(const body of [{...input,amount:499.99},{...input,amount:500.001},{...input,qr:'https://public.test/qr'},{...input,qr:'data:image/png;base64,YmFk'},{...input,qr:'data:image/svg+xml;base64,PHN2Zz4='}])assert.throws(()=>rules.payoutInput(body));
 assert.equal((await call('/api/affiliate/payouts',{token:'u1',method:'POST',body:input})).status,409);
});
test('request reserves 500 without erasing earnings; retries and simultaneous requests cannot overdraw',async()=>{
 const input={amount:500,recipientName:'Direct',qr:QR};
 const responses=await Promise.all([call('/api/affiliate/payouts',{token:'u2',method:'POST',body:input}),call('/api/affiliate/payouts',{token:'u2',method:'POST',body:input})]);assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
 const d=(await call('/api/affiliate',{token:'u2'})).data;assert.equal(d.summary.earned,510);assert.equal(d.summary.reserved,500);assert.equal(d.summary.available,10);assert.equal(d.payouts.length,1);assert.equal('qr' in d.payouts[0],false);
});
test('only admin can see payout QR; list does not leak QR and hides zero-referral accounts',async()=>{
 const list=await call('/api/admin/affiliate-payouts',{token:'admin'});assert.equal(list.status,200);assert.equal('qr' in list.data.payouts[0],false);
 const id=list.data.payouts[0].id;assert.equal((await call('/api/admin/affiliate-payouts/'+id,{token:'u1'})).status,403);assert.equal((await call('/api/admin/affiliate-payouts/'+id,{token:'admin'})).data.payout.qr,QR);
 const affiliates=(await call('/api/admin/affiliates',{token:'admin'})).data.affiliates;assert.equal(affiliates.some(a=>a.id===5),false);assert.equal(affiliates.some(a=>a.id===2),true);assert.equal(affiliates.find(a=>a.id===1).eligiblePremium,true);
});
test('paid payout subtracts exactly requested amount and preserves history; cannot pay twice',async()=>{
 const id=(await call('/api/admin/affiliate-payouts',{token:'admin'})).data.payouts[0].id;
 const route='/api/admin/affiliate-payouts/'+id;
 assert.equal((await call(route,{token:'admin',method:'PATCH',body:{status:'paid',verified:false,reference:'BANK-TEST01'}})).status,400);
 assert.equal((await call(route,{token:'admin',method:'PATCH',body:{status:'paid',verified:true,reference:'BANK-TEST01'}})).status,200);
 assert.equal((await call(route,{token:'admin',method:'PATCH',body:{status:'paid',verified:true,reference:'BANK-TEST01'}})).status,409);
 const d=(await call('/api/affiliate',{token:'u2'})).data;assert.equal(d.summary.available,10);assert.equal(d.summary.paid,500);assert.equal(d.summary.reserved,0);assert.equal(d.payouts[0].reference,'BANK-TEST01');assert.equal(d.payouts[0].status,'paid');
});
test('database re-checks balance after the account lock even when a caller supplies an obsolete available amount',async()=>{
 // A stale requester believed PHP510 was available before the administrator paid PHP500.
 // Even bypassing the API's outer predicate cannot reserve that spent money again.
 await assert.rejects(db.query(`INSERT INTO bg_affiliate_payouts(id,user_id,amount,recipient_name,qr) VALUES ($1,2,500,'Direct',$2)`,[crypto.randomUUID(),QR]),/Insufficient available affiliate earnings/);
 assert.equal((await call('/api/affiliate',{token:'u2'})).data.summary.available,10);
});
test('rejecting a later payout releases its reservation and keeps rejection history',async()=>{
 await db.exec(`UPDATE bg_users SET premium_until=NOW()+INTERVAL '1 year' WHERE id=2`);
 for(let i=0;i<2;i++)await approve(await payment(3,'premium','LATER-PREMIUM'+i));
 assert.equal((await call('/api/affiliate/payouts',{token:'u2',method:'POST',body:{amount:500,recipientName:'Direct',qr:QR}})).status,201);
 let d=(await call('/api/affiliate',{token:'u2'})).data;assert.equal(d.summary.available,10);
 const id=d.pending.id;assert.equal((await call('/api/admin/affiliate-payouts/'+id,{token:'admin',method:'PATCH',body:{status:'rejected',note:'Wrong recipient'}})).status,200);
 d=(await call('/api/affiliate',{token:'u2'})).data;assert.equal(d.summary.available,510);assert.equal(d.summary.reserved,0);assert.equal(d.payouts.some(p=>p.review_note==='Wrong recipient'),true);
});
test('setup respects UUID user ids as well as integer ids',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const uuidDb=new PGlite();try{await uuidDb.exec(`CREATE TABLE bg_users(id UUID PRIMARY KEY,pro_until TIMESTAMPTZ,premium_until TIMESTAMPTZ);CREATE TABLE bg_payments(id TEXT PRIMARY KEY,user_id UUID REFERENCES bg_users(id),status TEXT,plan TEXT);`);await uuidDb.exec(fs.readFileSync('affiliates/setup.sql','utf8'));assert.equal((await uuidDb.query(`SELECT data_type FROM information_schema.columns WHERE table_name='bg_affiliate_payouts' AND column_name='user_id'`)).rows[0].data_type,'uuid')}finally{await uuidDb.close()}
});

async function account(label,plan,sponsor=null){return (await db.query(`INSERT INTO bg_users(full_name,email,plan,pro_until,premium_until,sponsor_id) VALUES ($1,$2,$3,CASE WHEN $3='pro' THEN NOW()+INTERVAL '1 month' ELSE NULL END,CASE WHEN $3='premium' THEN NOW()+INTERVAL '1 year' ELSE NULL END,$4) RETURNING id`,[label,crypto.randomUUID()+'@test.invalid',plan==='free'?'free':plan,sponsor])).rows[0].id}
async function credits(p){return (await db.query(`SELECT beneficiary_id,level,amount::float8 AS amount FROM bg_affiliate_commissions WHERE payment_id=$1 ORDER BY level`,[p.id])).rows}
test('Premium payments skip Pro, Free and expired sponsors across multiple physical levels',async()=>{
 const third=await account('Third qualified','premium');const second=await account('Second qualified','premium',third);
 const expired=await account('Expired','premium',second);await db.query(`UPDATE bg_users SET premium_until=NOW()-INTERVAL '1 day' WHERE id=$1`,[expired]);
 const first=await account('First qualified','premium',expired);const free=await account('Free','free',first);const pro=await account('Pro','pro',free);const buyer=await account('Buyer','free',pro);
 const p=await payment(buyer,'premium','COMP-PREMIUM');assert.equal((await approve(p)).status,200);
 assert.deepEqual(await credits(p),[{beneficiary_id:first,level:1,amount:250},{beneficiary_id:second,level:2,amount:50}]);
 assert.equal(await earned(pro),0);assert.equal(await earned(free),0);assert.equal(await earned(expired),0);assert.equal(await earned(third),0);
});
test('Premium sponsors earn Pro commissions, and multiple Free uplines are skipped',async()=>{
 const second=await account('Second Pro','pro');const free2=await account('Free middle','free',second);const first=await account('First Premium','premium',free2);const free1=await account('Free direct','free',first);const buyer=await account('Buyer','free',free1);
 const p=await payment(buyer,'pro','COMP-PRO');assert.equal((await approve(p)).status,200);
 assert.deepEqual(await credits(p),[{beneficiary_id:first,level:1,amount:10},{beneficiary_id:second,level:2,amount:5}]);
});
test('No qualified Premium sponsor yields no credits; one yields only 250, never a combined 300',async()=>{
 const pro=await account('Pro only','pro');const buyer=await account('Buyer','free',pro);const no=await payment(buyer,'premium','COMP-NONE');assert.equal((await approve(no)).status,200);assert.deepEqual(await credits(no),[]);
 const upper=await account('Only Premium','premium');await db.query('UPDATE bg_users SET sponsor_id=$1 WHERE id=$2',[upper,pro]);const one=await payment(buyer,'premium','COMP-ONE');assert.equal((await approve(one)).status,200);assert.deepEqual(await credits(one),[{beneficiary_id:upper,level:1,amount:250}]);
});
test('Legacy referral cycles cannot pay the buyer or pay a sponsor twice',async()=>{
 const a=await account('A','premium');const b=await account('B','premium',a);const buyer=await account('Buyer','premium',b);await db.query('UPDATE bg_users SET sponsor_id=$1 WHERE id=$2',[buyer,a]);
 const p=await payment(buyer,'premium','COMP-CYCLE');assert.equal((await approve(p)).status,200);assert.deepEqual(await credits(p),[{beneficiary_id:b,level:1,amount:250},{beneficiary_id:a,level:2,amount:50}]);assert.equal(await earned(buyer),0);
});
test('Registration keeps valid QR sponsor and defaults missing, invalid or unknown codes to owner email',async()=>{
 const owner=(await db.query(`INSERT INTO bg_users(full_name,email,plan) VALUES ('Julius Dabon','jdabblogger@gmail.com','free') RETURNING id`)).rows[0].id;
 const impostor=await account('Julius Dabon','premium');
 for(const code of [undefined,'invalid','BG-AAAAAAAAAAAAAAAAAAAA']){
 const r=await call('/api/auth/register',{method:'POST',body:{fullName:'Fallback shopper',email:crypto.randomUUID()+'@test.invalid',password:'testing-password-only',referralCode:code}});assert.equal(r.status,200);assert.equal((await db.query('SELECT sponsor_id FROM bg_users WHERE id=$1',[r.data.user.id])).rows[0].sponsor_id,owner);
 }
 const code=(await db.query('SELECT referral_code FROM bg_users WHERE id=$1',[impostor])).rows[0].referral_code;
 const r=await call('/api/auth/register',{method:'POST',body:{fullName:'QR shopper',email:crypto.randomUUID()+'@test.invalid',password:'testing-password-only',referralCode:code}});assert.equal(r.status,200);assert.equal((await db.query('SELECT sponsor_id FROM bg_users WHERE id=$1',[r.data.user.id])).rows[0].sponsor_id,impostor);
});
test('Default sponsor setup preserves existing sponsors, backfills only orphans, and covers future inserts',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const d=new PGlite();try{
 await d.exec(`CREATE TABLE bg_users(id TEXT PRIMARY KEY,email TEXT,sponsor_id TEXT REFERENCES bg_users(id));INSERT INTO bg_users(id,email) VALUES ('owner','jdabblogger@gmail.com'),('orphan','orphan@test.invalid'),('fake','fake@test.invalid');INSERT INTO bg_users VALUES ('referred','referred@test.invalid','fake');`);
 const setup=fs.readFileSync('affiliates/default-sponsor.sql','utf8');await d.exec(setup);await d.exec(setup);
 assert.deepEqual((await d.query('SELECT id,sponsor_id FROM bg_users ORDER BY id')).rows,[{id:'fake',sponsor_id:'owner'},{id:'orphan',sponsor_id:'owner'},{id:'owner',sponsor_id:null},{id:'referred',sponsor_id:'fake'}]);
 await d.exec(`INSERT INTO bg_users(id,email) VALUES ('new','new@test.invalid');INSERT INTO bg_users VALUES ('qr','qr@test.invalid','fake')`);
 assert.equal((await d.query("SELECT sponsor_id FROM bg_users WHERE id='new'")).rows[0].sponsor_id,'owner');assert.equal((await d.query("SELECT sponsor_id FROM bg_users WHERE id='qr'")).rows[0].sponsor_id,'fake');
 }finally{await d.close()}
});
test('Default sponsor script refuses missing owner without changing referrals',async()=>{
 const {PGlite}=await import('@electric-sql/pglite');const d=new PGlite();try{await d.exec(`CREATE TABLE bg_users(id TEXT PRIMARY KEY,email TEXT,sponsor_id TEXT);INSERT INTO bg_users VALUES ('orphan','orphan@test.invalid',NULL);`);await assert.rejects(d.exec(fs.readFileSync('affiliates/default-sponsor.sql','utf8')),/Exactly one existing owner/);await d.exec('ROLLBACK');assert.equal((await d.query('SELECT sponsor_id FROM bg_users')).rows[0].sponsor_id,null)}finally{await d.close()}
});

test('Owner earns tier 2 from a qualified direct referral’s buyer, but admin status never overrides eligibility',async()=>{
 const owner=(await db.query("SELECT id FROM bg_users WHERE email='jdabblogger@gmail.com'")).rows[0].id;
 const direct=await account('Owner direct','premium',owner);const buyer=await account('Their buyer','free',direct);
 const free=await payment(buyer,'premium','OWNER-FREE');assert.equal((await approve(free)).status,200);assert.deepEqual(await credits(free),[{beneficiary_id:direct,level:1,amount:250}]);
 await db.query(`UPDATE bg_users SET premium_until=NOW()+INTERVAL '1 year' WHERE id=$1`,[owner]);
 const premium=await payment(buyer,'premium','OWNER-PREMIUM');assert.equal((await approve(premium)).status,200);assert.deepEqual(await credits(premium),[{beneficiary_id:direct,level:1,amount:250},{beneficiary_id:owner,level:2,amount:50}]);
 const pro=await payment(buyer,'pro','OWNER-PRO');assert.equal((await approve(pro)).status,200);assert.deepEqual(await credits(pro),[{beneficiary_id:direct,level:1,amount:10},{beneficiary_id:owner,level:2,amount:5}]);
});

test('Credit Pack top-ups pay 15% direct and 5% second level to paid sponsors, skipping free-only uplines',async()=>{
 const second=await account('Second Paid','free'); await db.query(`UPDATE bg_users SET has_paid_topup=TRUE WHERE id=$1`,[second]);
 const freeMid=await account('Free Only', 'free', second);
 const direct=await account('Direct Paid','free',freeMid); await db.query(`UPDATE bg_users SET has_paid_topup=TRUE WHERE id=$1`,[direct]);
 const buyer=await account('Credit Buyer','free',direct);
 for(const [pack,amount,creditGrant,c1,c2] of [['starter',100,250,15,5],['sulit',250,750,37.5,12.5],['negosyo',500,1650,75,25],['pakyaw',1000,3500,150,50]]){
  const [p]=(await db.query(`INSERT INTO bg_payments(id,user_id,reference,paid_on,amount,plan,billing_period,credits_granted) VALUES ($1,$2,$3,'2026-12-21',$4,$5,'topup',$6) RETURNING *`,[crypto.randomUUID(),buyer,'CRED-'+pack.toUpperCase(),amount,pack,creditGrant])).rows;
  assert.equal((await approve(p)).status,200);
  assert.deepEqual(await credits(p),[{beneficiary_id:direct,level:1,amount:c1},{beneficiary_id:second,level:2,amount:c2}]);
 }
 assert.equal(await earned(freeMid),0);
});

