const {test} = require('node:test')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
const load = () => import(pathToFileURL(path.resolve('src/lib/reseller.mjs')).href)
test('reseller mode is off with default 20% cash and 5% extra credit', async () => {
  const r = await load(); assert.deepEqual(r.DEFAULT_RESELLER,{enabled:false,cashMarkup:20,creditExtra:5})
})
test('PHP100 gallon is PHP120 cash and PHP125 credit, not compounded PHP126', async () => {
  const r = await load(); assert.deepEqual(r.resaleItem({unitPrice:100,qty:1}),{capital:100,cashUnit:120,creditUnit:125,cashSales:120,creditSales:125,cashProfit:20,creditProfit:25})
})
test('editable rates change both selling prices using original capital', async () => {
  const r = await load(); const a = r.resaleItem({unitPrice:100,qty:2},30,10)
  assert.equal(a.cashUnit,130); assert.equal(a.creditUnit,140); assert.equal(a.cashProfit,60); assert.equal(a.creditProfit,80)
  const zero = r.resaleItem({unitPrice:100,qty:1},0,0); assert.equal(zero.cashProfit,0); assert.equal(zero.creditUnit,100)
})
test('whole PHP5000 capital projects PHP6000 cash or PHP6250 credit', async () => {
  const r = await load(); assert.deepEqual(r.resaleSummary([{unitPrice:100,qty:20},{unitPrice:150,qty:20}]),{capital:5000,cashSales:6000,creditSales:6250,cashProfit:1000,creditProfit:1250,invalidItems:0})
})
test('quantity edits and deletion recompute projected totals', async () => {
  const r = await load(); assert.equal(r.resaleSummary([{unitPrice:100,qty:3}]).creditProfit,75)
  assert.equal(r.resaleSummary([{unitPrice:100,qty:2}]).creditProfit,50)
  assert.equal(r.resaleSummary([]).capital,0)
})
test('rounded unit prices times quantity agree with sales and profit', async () => {
  const r = await load(); const a=r.resaleItem({unitPrice:19.99,qty:3})
  assert.equal(a.cashUnit,23.99);assert.equal(a.cashSales,71.97);assert.equal(a.cashProfit,12)
  assert.equal(a.creditUnit,24.99);assert.equal(a.creditSales,74.97);assert.equal(a.creditProfit,15)
})
test('invalid rate drafts are rejected instead of computing bad prices', async () => {
  const r = await load();for(const value of ['', ' ', -1, Infinity, NaN, 'abc', 1001, null, true]) {assert.equal(r.validRate(value),false);assert.throws(()=>r.resaleItem({unitPrice:100,qty:1},value,5))}
  assert.equal(r.validRate('12.5'),true)
})
test('invalid item capital and quantity are excluded with visible count', async () => {
  const r = await load(); const s=r.resaleSummary([{unitPrice:-10,qty:1},{unitPrice:100,qty:0},{unitPrice:100,qty:1}]);assert.equal(s.invalidItems,2);assert.equal(s.cashProfit,20)
})
