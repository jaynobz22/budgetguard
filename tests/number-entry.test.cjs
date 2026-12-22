const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = () => import('../src/lib/number-entry.mjs')
const storage = initial => {
  let saved = initial
  return { getItem: () => saved, setItem: (_, value) => { saved = value } }
}
test('cleared quantity retains fallback one at submission, replacement two and real twelve remain valid', async () => {
  const { manualQuantity } = await load()
  assert.equal(manualQuantity(''), 1)
  assert.equal(manualQuantity('2'), 2)
  assert.equal(manualQuantity('12'), 12)
  assert.equal(manualQuantity('0'), 1)
  assert.equal(manualQuantity('-1'), 1)
})
test('budget/warning numeric commits allow zero and decimal amounts without nonfinite totals', async () => {
  const { nonNegativeAmount } = await load()
  assert.equal(nonNegativeAmount(''), 0)
  assert.equal(nonNegativeAmount('0'), 0)
  assert.equal(nonNegativeAmount('500.25'), 500.25)
  assert.equal(nonNegativeAmount('450.75'), 450.75)
  assert.equal(nonNegativeAmount('-1'), 0)
  assert.equal(nonNegativeAmount('Infinity'), 0)
})
test('two items at PHP200 total PHP400 with PHP100 left from PHP500, even with legacy tax enabled', async () => {
  const { shelfTotal, manualQuantity } = await load()
  const saved = { taxEnabled: true, taxRate: 12, budget: 500, cart: [{ subtotal: manualQuantity('2') * 200 }] }
  assert.equal(shelfTotal(saved.cart), 400)
  assert.equal(saved.budget - shelfTotal(saved.cart), 100)
})
test('mixed shelf prices PHP112 and PHP100 cost PHP212 without adding VAT', async () => {
  const { shelfTotal } = await load()
  assert.equal(shelfTotal([{ subtotal: 112 }, { subtotal: 100 }]), 212)
})
test('settings save the new selection and retain shopping data; cart edits retain settings', async () => {
  const { mergeShoppingState } = await load()
  const s = storage(JSON.stringify({ language: 'taglish', currency: 'PHP', budget: 500, cart: [{ subtotal: 400 }] }))
  const selected = mergeShoppingState(s, { language: 'english' })
  assert.equal(selected.language, 'english')
  assert.equal(selected.budget, 500)
  assert.deepEqual(selected.cart, [{ subtotal: 400 }])
  const shopping = mergeShoppingState(s, { budget: 600, warningBuffer: 500, cart: [{ subtotal: 200 }] })
  assert.equal(shopping.language, 'english')
  assert.equal(shopping.currency, 'PHP')
  assert.deepEqual(shopping.cart, [{ subtotal: 200 }])
})
test('malformed storage can be replaced without stopping number entry', async () => {
  const { mergeShoppingState } = await load()
  assert.deepEqual(mergeShoppingState(storage('{broken'), { budget: 500 }), { budget: 500 })
})
