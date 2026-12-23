const test = require('node:test')
const assert = require('node:assert/strict')
test('new entries appear before older entries without changing totals or IDs', async () => {
  const { prependCartItem } = await import('../src/lib/cart-order.mjs')
  const older = [{id:'old', name:'Rice', subtotal:100}]
  const latest = {id:'new', name:'Soap', subtotal:25}
  const cart = prependCartItem(older, latest)
  assert.deepEqual(cart.map(i => i.id), ['new','old'])
  assert.equal(cart.reduce((sum,i) => sum+i.subtotal,0),125)
  assert.deepEqual(older.map(i => i.id),['old'])
})
test('voice undo removes the newest item, including after a batch of entries', async () => {
  const { prependCartItem, undoNewestItem } = await import('../src/lib/cart-order.mjs')
  let cart = [{id:'old'}]
  for (const id of ['first','second']) cart = prependCartItem(cart,{id})
  assert.deepEqual(undoNewestItem(cart).map(i => i.id),['first','old'])
  assert.deepEqual(undoNewestItem([]),[])
})
