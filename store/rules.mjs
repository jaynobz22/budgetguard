// My Store (Premium): stock, sales and utang rules shared by the Worker and the app.
import { resaleItem, validRate } from '../src/lib/reseller.mjs';

export const MAX_LINES = 300;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const money = n => Math.round((n + Number.EPSILON) * 100) / 100;
const qty3 = n => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const manilaDate = (now = new Date()) => new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
// Names are compared without case, accents, punctuation or extra spaces.
export const storeKey = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
const uuid = (value, message) => {
  const id = typeof value === 'string' ? value.toLowerCase() : '';
  if (!UUID.test(id)) throw new Error(message);
  return id;
};
const amount = (value, label, { min = 0, max = 10000000, zero = true } = {}) => {
  const blank = value === '' || value === null || value === undefined || typeof value === 'boolean';
  const n = blank ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (!zero && n === 0)) throw new Error(`Check the ${label}.`);
  return n;
};
const cleanName = (value, max) => String(typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim().slice(0, max);

// Cash price is capital + markup; the utang price adds the extra on capital too (100 -> 120 / 125).
export function sellPrices(cost, cashMarkup = 20, creditExtra = 5) {
  if (!validRate(cashMarkup) || !validRate(creditExtra)) throw new Error('Markups must be between 0 and 1000%.');
  const row = resaleItem({ unitPrice: cost, qty: 1 }, Number(cashMarkup), Number(creditExtra));
  if (!row) throw new Error('Check the capital price.');
  return { cashPrice: row.cashUnit, creditPrice: row.creditUnit };
}

// Stock bought for the store. The same item bought twice in one batch is added together.
export function stockInput(body) {
  const batchId = uuid(body?.id, 'This stock could not be saved. Please try again.');
  if (!Array.isArray(body.items) || !body.items.length) throw new Error('Add at least one item to your store stock.');
  if (body.items.length > MAX_LINES) throw new Error(`Add up to ${MAX_LINES} items at a time.`);
  const byKey = new Map();
  for (const raw of body.items) {
    const name = cleanName(raw?.name, 120), key = storeKey(name);
    if (!key) throw new Error('Every item needs a name.');
    const qty = amount(raw?.qty, `quantity of ${name}`, { max: 1000000, zero: false });
    const cost = money(amount(raw?.unitPrice, `capital price of ${name}`));
    const unit = cleanName(raw?.unit, 20) || 'pcs';
    const prices = sellPrices(cost, body.cashMarkup ?? 20, body.creditExtra ?? 5);
    const seen = byKey.get(key);
    if (seen) Object.assign(seen, { qty: qty3(seen.qty + qty), cost, unit, cash: prices.cashPrice, credit: prices.creditPrice });
    else byKey.set(key, { id: crypto.randomUUID(), name, key, unit, qty: qty3(qty), cost, cash: prices.cashPrice, credit: prices.creditPrice });
  }
  return { batchId, items: [...byKey.values()] };
}

// Owner edits of one stock item. Selling prices may not be below zero; stock may not be negative.
export function itemPatch(body) {
  const name = cleanName(body?.name, 120);
  if (!storeKey(name)) throw new Error('The item needs a name.');
  return {
    name, key: storeKey(name), unit: cleanName(body.unit, 20) || 'pcs',
    cost: money(amount(body.cost, 'capital price')),
    cashPrice: money(amount(body.cashPrice, 'cash selling price')),
    creditPrice: money(amount(body.creditPrice, 'utang price')),
    stock: qty3(amount(body.stock, 'stock quantity', { max: 100000000 })),
    lowAt: qty3(amount(body.lowAt, 'low-stock alert', { max: 100000000 })),
  };
}

// One cash sale or one utang. Prices are never taken from the browser: the server reads them from stock.
export function saleInput(body) {
  const id = uuid(body?.id, 'This sale could not be saved. Please try again.');
  const kind = body.kind;
  if (kind !== 'cash' && kind !== 'credit') throw new Error('Choose Cash sale or Utang.');
  const customerName = kind === 'credit' ? cleanName(body.customerName, 80) : '';
  const customerKey = storeKey(customerName);
  if (kind === 'credit' && !customerKey) throw new Error('Enter the name of the person taking the items on utang.');
  if (!Array.isArray(body.lines) || !body.lines.length) throw new Error('Add at least one item.');
  if (body.lines.length > MAX_LINES) throw new Error(`Record up to ${MAX_LINES} items at a time.`);
  const byItem = new Map();
  for (const raw of body.lines) {
    const itemId = uuid(raw?.itemId, 'Choose each item from your store stock.');
    const qty = amount(raw?.qty, 'quantity sold', { max: 1000000, zero: false });
    byItem.set(itemId, qty3((byItem.get(itemId) || 0) + qty));
  }
  const lines = [...byItem].map(([item_id, qty], i) => ({ sale_id: `${id}-${i}`, item_id, qty }));
  return { id, kind, customerName, customerKey, lines };
}

export function utangPaymentInput(body) {
  return { id: uuid(body?.id, 'This payment could not be saved. Please try again.'), amount: money(amount(body.amount, 'payment amount', { max: 100000000, zero: false })) };
}

// What a sale line will come to, for the on-screen preview. The server recomputes it when saving.
export function lineTotal(item, qty, kind) {
  const price = kind === 'credit' ? Number(item.creditPrice) : Number(item.cashPrice);
  const total = money(price * qty);
  return { price, total, profit: money(total - money(Number(item.cost) * qty)) };
}
export const stockState = item => Number(item.stock) <= 0 ? 'out' : Number(item.stock) <= Number(item.lowAt) ? 'low' : 'ok';

export function statementText(customer, entries, today = manilaDate()) {
  const peso = n => `P${(Number(n) || 0).toFixed(2)}`;
  const lines = entries.filter(e => e.type === 'credit').slice(0, 30).map(e => `${e.date} - ${e.qty} ${e.itemName}: ${peso(e.amount)}`);
  const paid = entries.filter(e => e.type === 'payment').reduce((s, e) => s + Number(e.amount), 0);
  return [`Hello ${customer.name}, ito po ang listahan ng utang ninyo sa tindahan as of ${today}:`, ...lines,
    ...(paid ? [`Nabayaran na: ${peso(paid)}`] : []), `Balance: ${peso(customer.balance)}`, 'Maraming salamat po!'].join('\n');
}
