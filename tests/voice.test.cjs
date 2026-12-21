const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const load=()=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/utils/parseSpeech.js','utf8')).toString('base64'))
test('one speech accepts three Taglish items and preserves kilo quantity',async()=>{
 const {parseSpeechBatch:p}=await load();const b=p('mantika dalawa 90 tapos asukal isang kilo 60 tsaka kape lima 15');
 assert.deepEqual(b.actions.map(a=>[a.item,a.qty,a.unitPrice,a.unit]),[['mantika',2,90,'pcs'],['asukal',1,60,'kg'],['kape',5,15,'pcs']]);assert.equal(b.pending,'')
})
test('new item names after quantity and price split without joiners',async()=>{
 const {parseSpeechBatch:p}=await load();assert.deepEqual(p('soap 2 35 biscuits 3 20').actions.map(a=>a.item),['soap','biscuits'])
})
test('price-quantity mode and English compound tens',async()=>{
 const {parseSpeechBatch:p}=await load();assert.deepEqual(p('biscuits thirty five two then soap ninety nine three','priceQty').actions.map(a=>[a.qty,a.unitPrice]),[[2,35],[3,99]])
})
test('partial item does not invent a price and completes in next result',async()=>{
 const {parseSpeechBatch:p}=await load();let b=p('rice one kilo');assert.equal(b.actions.length,0);b=p(b.pending+' 60');assert.equal(b.actions[0].unitPrice,60);assert.equal(b.actions[0].unit,'kg')
})
test('undo does not discard other items and separate equal items remain valid',async()=>{
 const {parseSpeechBatch:p}=await load();assert.deepEqual(p('soap 2 35 tapos bura tapos soap 2 35').actions.map(a=>a.action),['add','undo','add'])
})
test('invalid and incomplete speech not added',async()=>{
 const {parseSpeechBatch:p}=await load();for(const s of ['hello','soap 2','soap -2 35','soap 2 -35','2 35']) assert.equal(p(s).actions.length,0,s)
})
