// Purchase History rules shared by the Worker and the app.
export const MAX_ITEMS = 300;
const money = n => Math.round(n * 100) / 100;
const manilaToday = now => new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
const realDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

// Totals are always recomputed from the items; a total sent by the browser is ignored.
export function purchaseInput(body, now = new Date()) {
  const id = typeof body?.id === 'string' ? body.id.toLowerCase() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new Error('This purchase could not be saved. Please try again.');
  const purchasedOn = body.purchasedOn;
  if (!realDate(purchasedOn) || purchasedOn < '2000-01-01' || purchasedOn > manilaToday(now)) throw new Error('Enter a valid purchase date, not a future date.');
  const storeName = typeof body.storeName === 'string' ? body.storeName.trim().slice(0, 80) : '';
  if (!Array.isArray(body.items) || body.items.length < 1) throw new Error('Add at least one item before saving a purchase.');
  if (body.items.length > MAX_ITEMS) throw new Error(`A purchase can hold up to ${MAX_ITEMS} items. Save it in two parts.`);
  const items = body.items.map(raw => {
    const name = typeof raw?.name === 'string' ? raw.name.trim().slice(0, 120) : '';
    const qty = Number(raw?.qty), unitPrice = Number(raw?.unitPrice);
    const unit = typeof raw?.unit === 'string' ? raw.unit.trim().slice(0, 20) : 'pcs';
    if (!name) throw new Error('Every item needs a name.');
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) throw new Error(`Check the quantity of ${name}; it must be more than zero.`);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 10000000) throw new Error(`Check the price of ${name}.`);
    return { name, qty, unit: unit || 'pcs', unitPrice: money(unitPrice), subtotal: money(qty * money(unitPrice)) };
  });
  const estimatedTotal = money(items.reduce((sum, it) => sum + it.subtotal, 0));
  const blank = body.amountPaid === undefined || body.amountPaid === null || body.amountPaid === '';
  const amountPaid = blank ? estimatedTotal : Number(body.amountPaid);
  if (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > 1000000000) throw new Error('Enter the amount you actually paid.');
  return { id, purchasedOn, storeName, items, estimatedTotal, amountPaid: money(amountPaid) };
}

// A whole year, or one month of it. `to` is exclusive.
export function periodInput(yearValue, monthValue) {
  const year = Number(yearValue);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error('Choose a valid year.');
  const pad = n => String(n).padStart(2, '0');
  if (monthValue === undefined || monthValue === null || monthValue === '') return { year, month: null, from: `${year}-01-01`, to: `${year + 1}-01-01` };
  const month = Number(monthValue);
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error('Choose a valid month.');
  return { year, month, from: `${year}-${pad(month)}-01`, to: month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01` };
}

// Spending is what was actually paid, per month and for the whole period.
export function summarize(monthRows, month = null) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const row = monthRows.find(r => Number(r.month) === i + 1);
    return { month: i + 1, total: money(Number(row?.total) || 0), count: Number(row?.count) || 0 };
  });
  const picked = month ? [months[month - 1]] : months;
  return { months, total: money(picked.reduce((s, m) => s + m.total, 0)), count: picked.reduce((s, m) => s + m.count, 0) };
}

// One row per item, for Excel or Google Sheets. Text that looks like a formula is neutralised.
export function toCsv(purchases) {
  const cell = value => {
    let text = value === null || value === undefined ? '' : String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [['Date', 'Store', 'Item', 'Quantity', 'Unit', 'Unit price', 'Item subtotal', 'Estimated total', 'Amount paid']];
  for (const p of purchases) {
    (p.items || []).forEach((it, i) => rows.push([
      p.purchased_on, p.store_name, it.name, it.qty, it.unit, Number(it.unitPrice).toFixed(2), Number(it.subtotal).toFixed(2),
      i === 0 ? Number(p.estimated_total).toFixed(2) : '', i === 0 ? Number(p.amount_paid).toFixed(2) : '',
    ]));
  }
  return '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
