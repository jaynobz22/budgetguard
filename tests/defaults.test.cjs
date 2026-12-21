const {test} = require('node:test');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const load = () => import(pathToFileURL(path.resolve('src/lib/defaults.mjs')).href);
const storage = (data = {}) => ({ getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, removeItem: k => { delete data[k] }, data });
test('the old automatic store and 3000 budget are removed, the cart is kept', async () => {
  const {clearOldDefaults} = await load();
  const s = storage({ budgetguard_active_store: 'Gaisano Calinan', budgetGuard: JSON.stringify({ budget: 3000, warningBuffer: 2900, cart: [{ name: 'Asukal' }] }) });
  clearOldDefaults(s);
  assert.equal(s.getItem('budgetguard_active_store'), null);
  assert.deepEqual(JSON.parse(s.getItem('budgetGuard')), { budget: 0, warningBuffer: 0, cart: [{ name: 'Asukal' }] });
});
test('a store and budget the shopper chose are kept', async () => {
  const {clearOldDefaults} = await load();
  const s = storage({ budgetguard_active_store: 'Puregold Toril', budgetGuard: JSON.stringify({ budget: 5000, warningBuffer: 4500, cart: [] }) });
  clearOldDefaults(s);
  assert.equal(s.getItem('budgetguard_active_store'), 'Puregold Toril');
  assert.equal(JSON.parse(s.getItem('budgetGuard')).budget, 5000);
});
test('the cleanup runs only once, so a later 3000 budget is not erased', async () => {
  const {clearOldDefaults} = await load();
  const s = storage({});
  clearOldDefaults(s);
  s.setItem('budgetGuard', JSON.stringify({ budget: 3000, warningBuffer: 2900, cart: [] }));
  s.setItem('budgetguard_active_store', 'Gaisano Calinan');
  clearOldDefaults(s);
  assert.equal(JSON.parse(s.getItem('budgetGuard')).budget, 3000);
  assert.equal(s.getItem('budgetguard_active_store'), 'Gaisano Calinan');
});
