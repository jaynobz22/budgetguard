import { storeKey } from '../store/rules.mjs';
import { matchItem } from '../store/speech.mjs';
import { SMART_AI_PRICE, TRIAL_AI_LIMIT, DAILY_AI_LIMIT } from '../payments/rules.mjs';

export { SMART_AI_PRICE, TRIAL_AI_LIMIT, DAILY_AI_LIMIT };
export const ESTIMATED_AI_COST = 0.015;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/webp']);
const AUDIO_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg']);
const clean = (value, max) => String(typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim().slice(0, max);
const finite = (value, min, max) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error('AI returned an invalid number. Nothing was saved.');
  return n;
};
const id = value => {
  if (!UUID.test(String(value || ''))) throw new Error('Missing request ID. Please try again.');
  return String(value).toLowerCase();
};
const base64 = (value, max) => {
  const text = String(value || '');
  if (!text || text.length > max || !/^[A-Za-z0-9+/=]+$/.test(text)) throw new Error('The media file is empty or too large.');
  return text;
};

export function scanInput(body) {
  if (!['cart', 'store'].includes(body?.destination)) throw new Error('Choose Grocery Cart or My Store.');
  const mimeType = String(body?.mimeType || '').toLowerCase();
  if (!IMAGE_TYPES.has(mimeType)) throw new Error('Use a JPEG or WebP camera image.');
  return { requestId: id(body?.requestId), destination: body.destination, mimeType, imageBase64: base64(body?.imageBase64, 900000),
    cashMarkup: finite(body?.cashMarkup ?? 20, 0, 1000), creditExtra: finite(body?.creditExtra ?? 5, 0, 1000) };
}

export function voiceInput(body) {
  if (!['cart', 'store'].includes(body?.mode)) throw new Error('Choose Shopping or My Store.');
  const transcript = clean(body?.transcript, 2000);
  const audioMime = String(body?.audioMime || '').toLowerCase().split(';')[0];
  const audioBase64 = body?.audioBase64 ? base64(body.audioBase64, 2000000) : '';
  if (audioBase64 && !AUDIO_TYPES.has(audioMime)) throw new Error('This audio format is not supported.');
  if (!audioBase64 && transcript.length < 2) throw new Error('Say a command first.');
  return {
    requestId: id(body?.requestId), mode: body.mode, transcript, audioBase64, audioMime,
    cashMarkup: finite(body?.cashMarkup ?? 20, 0, 1000),
    creditExtra: finite(body?.creditExtra ?? 5, 0, 1000),
  };
}

export function cartItemInput(body) {
  const name = clean(body?.name, 120);
  if (!storeKey(name)) throw new Error('Every item needs a name.');
  return {
    id: id(body?.id), name,
    qty: finite(body?.qty, 0.001, 1000000),
    unitPrice: Math.round(finite(body?.unitPrice, 0, 10000000) * 100) / 100,
    unit: clean(body?.unit, 20) || 'pcs',
  };
}

export function cartInput(body) {
  if (!Array.isArray(body?.items) || body.items.length > 300) throw new Error('The cart must contain 0–300 items.');
  return { items: body.items.map(cartItemInput) };
}

export function modelJson(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts) ? parts.map(p => p?.text || '').join('').trim() : '';
  if (!text) throw new Error('AI returned no readable answer.');
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(unfenced); } catch { throw new Error('AI returned an unreadable answer.'); }
}

export function scanResult(payload) {
  const raw = modelJson(payload);
  const confidence = finite(raw?.confidence, 0, 1);
  if (raw?.clear !== true || confidence < 0.75) return { saved: false, message: 'Hold the item and its price tag steady together, then try again.' };
  const itemName = clean(raw?.item_name, 120);
  if (!storeKey(itemName)) return { saved: false, message: 'The item name was not clear. Nothing was saved.' };
  const price = finite(raw?.price, 0, 10000000);
  const quantity = finite(raw?.quantity, 0.001, 1000000);
  return { saved: true, itemName, price: Math.round(price * 100) / 100, quantity, confidence };
}

const present = value => value !== undefined && value !== null && value !== '';

export function voiceResult(payload) {
  const raw = modelJson(payload);
  const confidence = finite(raw?.confidence, 0, 1);
  const action = String(raw?.action || '');
  if (action === 'clarification' || confidence < 0.8) return { saved: false, action: 'clarification', message: clean(raw?.message, 300) || 'Please repeat with the item, quantity and other details.' };
  if (!['cart_add', 'shopping_settings', 'cash_sale', 'credit_sale', 'utang_payment', 'store_stock_add', 'store_item_edit'].includes(action)) throw new Error('AI requested an unsupported action. Nothing was saved.');
  const result = { saved: true, action, confidence, message: clean(raw?.message, 300) };

  if (action === 'shopping_settings') {
    const settings = {};
    if (present(raw?.budget)) settings.budget = Math.round(finite(raw.budget, 0, 100000000) * 100) / 100;
    if (present(raw?.warning_buffer)) settings.warningBuffer = Math.round(finite(raw.warning_buffer, 0, 100000000) * 100) / 100;
    if (typeof raw?.store_name === 'string' && clean(raw.store_name, 80)) settings.storeName = clean(raw.store_name, 80);
    if (typeof raw?.reseller_enabled === 'boolean') settings.resellerEnabled = raw.reseller_enabled;
    if (present(raw?.cash_markup)) settings.cashMarkup = Math.round(finite(raw.cash_markup, 0, 1000) * 100) / 100;
    if (present(raw?.credit_extra)) settings.creditExtra = Math.round(finite(raw.credit_extra, 0, 1000) * 100) / 100;
    if (!Object.keys(settings).length) return { saved: false, action: 'clarification', message: result.message || 'Sabihin ang budget, tindahan, warning buffer, o reseller markup.' };
    result.settings = settings;
    return result;
  }

  if (action === 'store_item_edit') {
    const targetName = clean(raw?.target_name, 120);
    if (!storeKey(targetName)) throw new Error('The item name to edit was not clear. Nothing was saved.');
    const patch = {};
    if (typeof raw?.new_name === 'string' && storeKey(raw.new_name)) patch.name = clean(raw.new_name, 120);
    if (typeof raw?.unit === 'string' && clean(raw.unit, 20)) patch.unit = clean(raw.unit, 20);
    if (present(raw?.cost)) patch.cost = Math.round(finite(raw.cost, 0, 10000000) * 100) / 100;
    if (present(raw?.cash_price)) patch.cashPrice = Math.round(finite(raw.cash_price, 0, 10000000) * 100) / 100;
    if (present(raw?.credit_price)) patch.creditPrice = Math.round(finite(raw.credit_price, 0, 10000000) * 100) / 100;
    if (present(raw?.stock)) patch.stock = Math.round(finite(raw.stock, 0, 100000000) * 1000) / 1000;
    if (present(raw?.low_at)) patch.lowAt = Math.round(finite(raw.low_at, 0, 100000000) * 1000) / 1000;
    if (!Object.keys(patch).length) return { saved: false, action: 'clarification', message: result.message || 'Sabihin kung aling presyo, stock, o alert ang babaguhin.' };
    result.targetName = targetName;
    result.patch = patch;
    return result;
  }

  if (action === 'utang_payment') {
    result.customerName = clean(raw?.customer_name, 80);
    result.amount = Math.round(finite(raw?.amount, 0.01, 100000000) * 100) / 100;
    if (!storeKey(result.customerName)) throw new Error('The customer name was not clear. Nothing was saved.');
    return result;
  }
  if (!Array.isArray(raw?.items) || raw.items.length < 1 || raw.items.length > 50) throw new Error('The spoken items were not clear. Nothing was saved.');
  result.items = raw.items.map(item => {
    const name = clean(item?.name, 120);
    if (!storeKey(name)) throw new Error('An item name was not clear. Nothing was saved.');
    const line = { name, qty: finite(item?.qty, 0.001, 1000000) };
    if (action === 'cart_add' || action === 'store_stock_add') line.unitPrice = Math.round(finite(item?.unit_price, 0, 10000000) * 100) / 100;
    if (action === 'store_stock_add') line.unit = clean(item?.unit, 20) || 'pcs';
    return line;
  });
  if (action === 'credit_sale') {
    result.customerName = clean(raw?.customer_name, 80);
    if (!storeKey(result.customerName)) throw new Error('The customer name was not clear. Nothing was saved.');
  }
  return result;
}

export function stockLines(lines, items) {
  return lines.map(line => {
    const item = matchItem(line.name, items);
    if (!item) throw new Error(`Choose an exact stock item for “${line.name}”. Nothing was saved.`);
    return { itemId: item.id, qty: line.qty };
  });
}

export function exactCustomer(name, customers) {
  const matches = customers.filter(c => storeKey(c.name) === storeKey(name));
  if (matches.length !== 1) throw new Error(`No unique utang customer named “${name}” was found. Nothing was saved.`);
  return matches[0];
}

export function adminTotals(revenue, actions) {
  const approvedRevenue = Math.round(Number(revenue || 0) * 100) / 100;
  const aiActions = Math.max(0, Number.parseInt(actions, 10) || 0);
  const estimatedAiCost = Math.round(aiActions * ESTIMATED_AI_COST * 100) / 100;
  return { approvedRevenue, aiActions, estimatedAiCost, estimatedNet: Math.round((approvedRevenue - estimatedAiCost) * 100) / 100 };
}
