const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
let db, worker, rules, cryptoRules, international;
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
 await db.exec(fs.readFileSync('payments/crypto-setup.sql','utf8'));
 await db.exec(fs.readFileSync('payments/crypto-setup.sql','utf8'));
 await db.exec(`ALTER TABLE bg_users ADD COLUMN is_payment_admin BOOLEAN NOT NULL DEFAULT FALSE;`);
 await db.exec(`INSERT INTO bg_users(full_name,email,plan) VALUES ('Shopper','shopper@example.test','paid'),('Other','other@example.test','free'); INSERT INTO bg_users(full_name,email,plan) VALUES ('Store owner','store@example.test','free'); INSERT INTO bg_sessions(token,user_id) VALUES ('shopper-token',1),('other-token',2),('store-token',3);`);
 globalThis.__paymentTestSql = async (chunks,...values)=> (await db.query(chunks.reduce((s,c,i)=>s+c+(i<values.length?'$'+(i+1):''),''),values)).rows;
 rules=await import(pathToFileURL(path.resolve('payments/rules.mjs')).href);
 cryptoRules=await import(pathToFileURL(path.resolve('payments/crypto.mjs')).href);
 international=await import(pathToFileURL(path.resolve('payments/international.mjs')).href);
 const source=fs.readFileSync('worker.js','utf8').replace("import { neon } from '@neondatabase/serverless';",'const neon = () => globalThis.__paymentTestSql;').replace("'./payments/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('payments/rules.mjs')).href)).replace("'./payments/crypto.mjs'",JSON.stringify(pathToFileURL(path.resolve('payments/crypto.mjs')).href)).replace("'./purchases/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('purchases/rules.mjs')).href)).replace("'./affiliates/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('affiliates/rules.mjs')).href)).replace("'./store/rules.mjs'",JSON.stringify(pathToFileURL(path.resolve('store/rules.mjs')).href)).replace("'./ai/server.mjs'",JSON.stringify(pathToFileURL(path.resolve('ai/server.mjs')).href));
 const sourceWithInternational=source.replace("'./payments/international.mjs'",JSON.stringify(pathToFileURL(path.resolve('payments/international.mjs')).href));
 worker=(await import('data:text/javascript;base64,'+Buffer.from(sourceWithInternational).toString('base64'))).default;
});
after(async()=>{await db?.close();delete globalThis.__paymentTestSql;});
test('Pay-As-You-Go Credit Packs unlock all features when credits > 0 and keep Manual + Read-Only views free at 0',()=>{
 assert.deepEqual(Object.keys(rules.CREDIT_PACKS),['starter','sulit','negosyo','pakyaw']);
 assert.deepEqual(Object.values(rules.CREDIT_PACKS).map(pack=>pack.paypalPrice),[119.05,274.33,533.13,1050.72]);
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
test('PayPal checkout separates pack value from the exact domestic PHP charge',()=>{
 const now=new Date('2026-12-21T09:45:00Z');
 for (const [pack,amount,chargedAmount,credits] of [['starter',100,119.05,250],['sulit',250,274.33,750],['negosyo',500,533.13,1650],['pakyaw',1000,1050.72,3500]]) {
  const payment=rules.paypalPaymentInput({pack,orderId:`ORDER-${pack}`},now);
  assert.equal(payment.pack,pack);
  assert.equal(payment.amount,amount);
  assert.equal(payment.chargedAmount,chargedAmount);
  assert.equal(payment.currency,'PHP');
  assert.equal(payment.creditsGranted,credits);
 }
 assert.throws(()=>rules.paypalPaymentInput({pack:'not-a-pack',orderId:'ORDER-INVALID'}));
});
test('international PayPal fees are grossed up at 4.40% plus a USD 0.30 fixed fee',()=>{
 const charge=international.internationalPaypalUsdPrice(500,58);
 assert.equal(charge,9.34);
 const net=charge*(1-0.044)-0.30;
 assert.ok(net*58>=500);
 assert.ok(((charge-0.01)*(1-0.044)-0.30)*58<500);
 assert.equal(international.checkoutCountry('RU'),false);
 assert.equal(international.checkoutCountry('US'),true);
 for(const [country,currency] of [['IN','INR'],['ID','IDR'],['TH','THB'],['JP','JPY'],['CN','CNY'],['VN','VND']]){
  assert.equal(international.paymentCountry(country).currency,currency);
  assert.equal(international.checkoutCountry(country),true);
 }
});
test('international pricing endpoint returns USD PayPal charges and local estimates; Russia is blocked',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  assert.equal(String(url),'https://open.er-api.com/v6/latest/USD');
  return new Response(JSON.stringify({
   result:'success',base_code:'USD',rates:{PHP:58,EUR:0.92,INR:83.1,IDR:15500,THB:35.2,JPY:149.2,CNY:7.1,VND:24500},
   time_last_update_unix:Math.floor(Date.now()/1000),
  }),{status:200});
 };
 let result;
 const countries=[['IN','INR'],['ID','IDR'],['TH','THB'],['JP','JPY'],['CN','CNY'],['VN','VND']];
 const countryPrices=[];
 try {
  result=await call('/api/paypal/pricing?country=ES');
  for(const [country] of countries){
   countryPrices.push(await call(`/api/paypal/pricing?country=${country}`));
  }
 } finally { globalThis.fetch=originalFetch; }
 assert.equal(result.status,200);
 assert.equal(result.data.chargeCurrency,'USD');
 assert.equal(result.data.currency,'EUR');
 assert.equal(result.data.prices.negosyo.amount,9.34);
 assert.equal(result.data.prices.negosyo.localEstimate,9.34*0.92);
 for(const [index,[country,currency]] of countries.entries()){
  const pricing=countryPrices[index];
  assert.equal(pricing.status,200);
  assert.equal(pricing.data.currency,currency);
  assert.equal(pricing.data.prices.negosyo.amount,9.34);
 }
 assert.equal((await call('/api/paypal/pricing?country=RU')).status,403);
});
test('PayPal order creation uses the exact domestic PHP charge for each pack',async()=>{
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
 assert.deepEqual(orders.map(order=>Number(order.purchase_units[0].amount.value)),[119.05,274.33,533.13,1050.72]);
 assert.deepEqual(orders.map(order=>order.purchase_units[0].custom_id),['1:starter','1:sulit','1:negosyo','1:pakyaw']);
});
test('international PayPal orders are created in USD; Russia checkout is rejected',async()=>{
 const originalFetch=globalThis.fetch, orders=[];
 globalThis.fetch=async(url,options={})=>{
  const target=String(url);
  if(target==='https://open.er-api.com/v6/latest/USD') return new Response(JSON.stringify({
   result:'success',base_code:'USD',rates:{PHP:58},
   time_last_update_unix:Math.floor(Date.now()/1000),
  }),{status:200});
  if(target.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({access_token:'test-access-token'}),{status:200});
  if(target.endsWith('/v2/checkout/orders')){
   orders.push(JSON.parse(options.body));
   return new Response(JSON.stringify({id:'PAYPAL-USD',status:'CREATED'}),{status:201});
  }
  throw new Error(`Unexpected PayPal request: ${target}`);
 };
 let result, blocked;
 try {
  result=await call('/api/paypal/create-order',{method:'POST',body:{pack:'negosyo',country:'US'},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret'}});
  blocked=await call('/api/paypal/create-order',{method:'POST',body:{pack:'negosyo',country:'RU'},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret'}});
 } finally { globalThis.fetch=originalFetch; }
 assert.equal(result.status,200);
 assert.equal(result.data.currency,'USD');
 assert.equal(orders[0].purchase_units[0].amount.currency_code,'USD');
 assert.equal(Number(orders[0].purchase_units[0].amount.value),9.34);
 assert.equal(orders[0].purchase_units[0].custom_id,'1:negosyo:US:9.34');
 assert.equal(blocked.status,403);
});
test('international PayPal capture verifies the exact USD order and records its currency',async()=>{
 const originalFetch=globalThis.fetch, requests=[];
 globalThis.fetch=async(url,options={})=>{
  const target=String(url);
  if(target.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({access_token:'test-access-token'}),{status:200});
  if(target.endsWith('/v2/checkout/orders/ORDER-US')){
   requests.push('verify');
   return new Response(JSON.stringify({purchase_units:[{
    custom_id:'1:negosyo:US:9.34',
    amount:{currency_code:'USD',value:'9.34'},
   }]}),{status:200});
  }
  if(target.endsWith('/v2/checkout/orders/ORDER-US/capture')){
   requests.push('capture');
   return new Response(JSON.stringify({
    status:'COMPLETED',
    purchase_units:[{payments:{captures:[{amount:{currency_code:'USD',value:'9.34'}}]}}],
   }),{status:201});
  }
  throw new Error(`Unexpected PayPal request: ${target}`);
 };
 let result;
 try {
  result=await call('/api/paypal/capture-order',{method:'POST',body:{pack:'negosyo',country:'US',orderId:'ORDER-US'},environment:{...env,PAYPAL_CLIENT_ID:'test-client',PAYPAL_CLIENT_SECRET:'test-secret'}});
 } finally { globalThis.fetch=originalFetch; }
 assert.equal(result.status,200);
 assert.deepEqual(requests,['verify','capture']);
 const [{amount,charged_amount,currency}]=(await db.query("SELECT amount,charged_amount,currency FROM bg_payments WHERE reference='ORDER-US'")).rows;
 assert.equal(Number(amount),500);
 assert.equal(Number(charged_amount),9.34);
 assert.equal(currency,'USD');
 await db.query("DELETE FROM bg_payments WHERE reference='ORDER-US'");
 await db.query("UPDATE bg_users SET credits=0,has_paid_topup=FALSE,plan='free' WHERE id=1");
});
test('Russia is blocked from the QR and crypto checkout endpoints',async()=>{
 const qr=await call('/api/subscription',{method:'POST',body:{country:'RU',pack:'starter',reference:'RU-QR-123',paidOn:'2026-12-21'}});
 const crypto=await call('/api/crypto/quote',{method:'POST',body:{country:'RU',pack:'negosyo',network:'trc20'}});
 assert.equal(qr.status,403);
 assert.equal(crypto.status,403);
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
test('crypto helpers quote the PHP pack amount and accept only confirmed USDT transfers to the configured wallet',()=>{
 assert.equal(cryptoRules.cryptoQuoteAmount(100,60),1.67);
 assert.equal(cryptoRules.cryptoQuoteAmount(250,60),4.17);
 assert.equal(cryptoRules.cryptoQuoteAmount(500,60),8.34);
 assert.equal(cryptoRules.cryptoQuoteAmount(1000,60),16.67);
 assert.equal(cryptoRules.normalizeCryptoHash('trc20','A'.repeat(64)),'a'.repeat(64));
 assert.equal(cryptoRules.normalizeCryptoHash('solana','0'.repeat(88)),'');
 const signature='5'.repeat(88), address=cryptoRules.CRYPTO_NETWORKS.solana.address;
 const tx={
  result:{
   blockTime:Date.now()/1000|0,
   transaction:{signatures:[signature]},
   meta:{err:null,preTokenBalances:[],postTokenBalances:[{
    owner:address,mint:cryptoRules.CRYPTO_NETWORKS.solana.token,
    uiTokenAmount:{amount:'10000000',decimals:6},
   }]},
  },
 };
 assert.equal(cryptoRules.inspectSolanaUsdtTransaction(tx,signature,address).receivedMicroUsdt,10000000n);
 tx.result.meta.postTokenBalances[0].mint='not-usdt';
 assert.equal(cryptoRules.inspectSolanaUsdtTransaction(tx,signature,address),null);
 assert.equal(cryptoRules.receivedAmountCoversPack(8_340_000n,60,500),true);
 assert.equal(cryptoRules.receivedAmountCoversPack(8_330_000n,60,500),false);
 assert.equal(cryptoRules.receivedAmountCoversPack(4_170_000n,60,250),true);
 assert.equal(cryptoRules.receivedAmountCoversPack(1_660_000n,60,100),false);
});
test('crypto quotes all credit packs and records a latest USD/PHP 15-minute quote',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  assert.equal(String(url),'https://open.er-api.com/v6/latest/USD');
  return new Response(JSON.stringify({
   result:'success',base_code:'USD',rates:{PHP:60},
   time_last_update_unix:Math.floor(Date.now()/1000),
  }),{status:200});
 };
 try {
  const starter=await call('/api/crypto/quote',{method:'POST',body:{pack:'starter',network:'trc20',country:'US'}});
  assert.equal(starter.status,200);
  assert.equal(starter.data.amountUsdt,1.67);
  assert.equal(starter.data.minimumReceivedPhp,100);
  const sulit=await call('/api/crypto/quote',{method:'POST',body:{pack:'sulit',network:'solana',country:'US'}});
  assert.equal(sulit.status,200);
  assert.equal(sulit.data.amountUsdt,4.17);
  assert.equal(sulit.data.minimumReceivedPhp,250);
  const quote=await call('/api/crypto/quote',{method:'POST',body:{pack:'negosyo',network:'trc20',country:'US'}});
  assert.equal(quote.status,200);
  assert.equal(quote.data.amountUsdt,8.34);
  assert.equal(quote.data.address,cryptoRules.CRYPTO_NETWORKS.trc20.address);
  assert.equal(Date.parse(quote.data.expiresAt)-Date.parse(quote.data.createdAt),15*60*1000);
  const pakyaw=await call('/api/crypto/quote',{method:'POST',body:{pack:'pakyaw',network:'solana',country:'US'}});
  assert.equal(pakyaw.status,200);
  assert.equal(pakyaw.data.amountUsdt,16.67);
  const rows=await db.query('SELECT pack, network, amount_usdt, php_per_usdt FROM bg_crypto_quotes WHERE id=$1',[quote.data.quoteId]);
  assert.deepEqual(rows.rows[0],{pack:'negosyo',network:'trc20',amount_usdt:'8.34',php_per_usdt:'60.00000000'});
 } finally { globalThis.fetch=originalFetch; }
});
test('crypto quote refuses a stale USD/PHP rate',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({
  result:'success',base_code:'USD',rates:{PHP:60},
  time_last_update_unix:Math.floor(Date.now()/1000)-37*60*60,
 }),{status:200});
 try {
  const quote=await call('/api/crypto/quote',{method:'POST',body:{pack:'negosyo',network:'trc20',country:'US'}});
  assert.equal(quote.status,502);
  assert.match(quote.data.error,/latest USD\/PHP rate is unavailable/);
 } finally { globalThis.fetch=originalFetch; }
});
test('crypto transaction verification queues a payment for approval once and rejects a short payment',async()=>{
 const originalFetch=globalThis.fetch;
 let transferValue='10000000';
 globalThis.fetch=async url=>{
  const target=String(url);
  if(target==='https://open.er-api.com/v6/latest/USD') {
   return new Response(JSON.stringify({
    result:'success',base_code:'USD',rates:{PHP:60},
    time_last_update_unix:Math.floor(Date.now()/1000),
   }),{status:200});
  }
  if(target.includes('api.trongrid.io')) {
   const transactionId=target.split('/transactions/')[1].split('/')[0];
   const quoteRows=await db.query('SELECT created_at FROM bg_crypto_quotes WHERE status=$1 ORDER BY created_at DESC LIMIT 1',['pending']);
   const blockTimestamp=Date.parse(quoteRows.rows[0].created_at)+1000;
   return new Response(JSON.stringify({data:[{
    event_name:'Transfer',
    contract_address:cryptoRules.CRYPTO_NETWORKS.trc20.token,
    transaction_id:transactionId,
    block_timestamp:blockTimestamp,
    result:{to:cryptoRules.CRYPTO_NETWORKS.trc20.address,value:transferValue},
   }]}),{status:200});
  }
  throw new Error(`Unexpected crypto request: ${target}`);
 };
 try {
  const quote=await call('/api/crypto/quote',{method:'POST',body:{pack:'negosyo',network:'trc20'}});
  assert.equal(quote.status,200);
  const hash='b'.repeat(64);
  const verified=await call('/api/crypto/verify',{method:'POST',body:{quoteId:quote.data.quoteId,txHash:hash,country:'US'}});
  assert.equal(verified.status,200);
  assert.equal(verified.data.status,'pending');
  assert.equal(verified.data.creditsGranted,1650);
  const [{credits:beforeApproval}]=(await db.query('SELECT credits FROM bg_users WHERE id=1')).rows;
  assert.equal(beforeApproval,0);
  const duplicate=await call('/api/crypto/verify',{method:'POST',body:{quoteId:quote.data.quoteId,txHash:hash}});
  assert.equal(duplicate.status,404);
  const approved=await call(`/api/admin/payments/${verified.data.paymentId}`,{method:'PATCH',token:key,body:{status:'approved',verified:true,note:'On-chain transfer confirmed'}});
  assert.equal(approved.status,200);
  const [{credits}]=(await db.query('SELECT credits FROM bg_users WHERE id=1')).rows;
  assert.equal(credits,1650);

  const starterQuote=await call('/api/crypto/quote',{method:'POST',body:{pack:'starter',network:'trc20'}});
  assert.equal(starterQuote.status,200);
  assert.equal(starterQuote.data.amountUsdt,1.67);
  transferValue='1670000';
  const starterHash='d'.repeat(64);
  const starterPayment=await call('/api/crypto/verify',{method:'POST',body:{quoteId:starterQuote.data.quoteId,txHash:starterHash}});
  assert.equal(starterPayment.status,200);
  assert.equal(starterPayment.data.creditsGranted,250);
  const starterApproved=await call(`/api/admin/payments/${starterPayment.data.paymentId}`,{method:'PATCH',token:key,body:{status:'approved',verified:true,note:'On-chain transfer confirmed'}});
  assert.equal(starterApproved.status,200);
  const [{credits:creditsAfterStarter}]=(await db.query('SELECT credits FROM bg_users WHERE id=1')).rows;
  assert.equal(creditsAfterStarter,1900);

  transferValue='10000000';
  const replayQuote=await call('/api/crypto/quote',{method:'POST',body:{pack:'negosyo',network:'trc20'}});
  const replay=await call('/api/crypto/verify',{method:'POST',body:{quoteId:replayQuote.data.quoteId,txHash:hash}});
  assert.equal(replay.status,409);
  const shortQuote=await call('/api/crypto/quote',{method:'POST',body:{pack:'negosyo',network:'trc20'}});
  const secondHash='c'.repeat(64);
  transferValue='8000000';
  const short=await call('/api/crypto/verify',{method:'POST',body:{quoteId:shortQuote.data.quoteId,txHash:secondHash}});
  assert.equal(short.status,400);
  const [{count}]=(await db.query("SELECT COUNT(*)::int AS count FROM bg_payments WHERE reference LIKE 'crypto-%'")).rows;
  assert.equal(count,2);
 } finally {
  globalThis.fetch=originalFetch;
  await db.query('DELETE FROM bg_crypto_quotes WHERE user_id=1');
  await db.query("DELETE FROM bg_payments WHERE reference LIKE 'crypto-%'");
  await db.query("UPDATE bg_users SET credits=0,has_paid_topup=FALSE,plan='free' WHERE id=1");
 }
});
test('crypto verification validates Solana mint, recipient and finalized transaction before owner approval',async()=>{
 const originalFetch=globalThis.fetch;
 let owner=cryptoRules.CRYPTO_NETWORKS.solana.address, mint='not-usdt';
 globalThis.fetch=async (url,options={})=>{
  if(String(url)==='https://open.er-api.com/v6/latest/USD') {
   return new Response(JSON.stringify({
    result:'success',base_code:'USD',rates:{PHP:60},
    time_last_update_unix:Math.floor(Date.now()/1000),
   }),{status:200});
  }
  if(String(url)==='https://api.mainnet-beta.solana.com') {
   const request=JSON.parse(options.body || '{}');
   return new Response(JSON.stringify({
    jsonrpc:'2.0',id:1,result:{
     blockTime:Math.floor(Date.now()/1000),
     transaction:{signatures:[request.params[0]]},
     meta:{err:null,preTokenBalances:[],postTokenBalances:[{
      owner,mint,
      uiTokenAmount:{amount:'17000000',decimals:6},
     }]},
    },
   }),{status:200});
  }
  throw new Error(`Unexpected crypto request: ${url}`);
 };
 try {
  const quote=await call('/api/crypto/quote',{method:'POST',body:{pack:'pakyaw',network:'solana'}});
  assert.equal(quote.status,200);
  const signature='5'.repeat(88);
  const invalid=await call('/api/crypto/verify',{method:'POST',body:{quoteId:quote.data.quoteId,txHash:signature}});
  assert.equal(invalid.status,409);
  owner='not-the-redotpay-wallet';
  const wrongOwner=await call('/api/crypto/verify',{method:'POST',body:{quoteId:quote.data.quoteId,txHash:signature}});
  assert.equal(wrongOwner.status,409);
  owner=cryptoRules.CRYPTO_NETWORKS.solana.address;
  mint=cryptoRules.CRYPTO_NETWORKS.solana.token;
  const verified=await call('/api/crypto/verify',{method:'POST',body:{quoteId:quote.data.quoteId,txHash:signature}});
  assert.equal(verified.status,200);
  assert.equal(verified.data.creditsGranted,3500);
  const [{credits:beforeApproval}]=(await db.query('SELECT credits FROM bg_users WHERE id=1')).rows;
  assert.equal(beforeApproval,0);
  const approved=await call(`/api/admin/payments/${verified.data.paymentId}`,{method:'PATCH',token:key,body:{status:'approved',verified:true,note:'On-chain transfer confirmed'}});
  assert.equal(approved.status,200);
  const [{credits}]=(await db.query('SELECT credits FROM bg_users WHERE id=1')).rows;
  assert.equal(credits,3500);
 } finally {
  globalThis.fetch=originalFetch;
  await db.query('DELETE FROM bg_crypto_quotes WHERE user_id=1');
  await db.query("DELETE FROM bg_payments WHERE reference LIKE 'crypto-%'");
  await db.query("UPDATE bg_users SET credits=0,has_paid_topup=FALSE,plan='free' WHERE id=1");
 }
});
test('PayPal capture rejects an order for a different pack before capturing it',async()=>{
 const originalFetch=globalThis.fetch, requests=[];
 globalThis.fetch=async(url)=>{
  const target=String(url);
  if(target.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({access_token:'test-access-token'}),{status:200});
  if(target.endsWith('/v2/checkout/orders/ORDER-STARTER')){
   requests.push('verify-order');
   return new Response(JSON.stringify({purchase_units:[{custom_id:'1:starter',amount:{currency_code:'PHP',value:'119.05'}}]}),{status:200});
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
