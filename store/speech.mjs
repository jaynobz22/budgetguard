// Turns what the store owner says into a sale, an utang or an utang payment.
// "benta dalawang sardinas", "utang ni Aling Nena isang mantika at dalawang kape", "bayad ni Aling Nena 50"
import { storeKey } from './rules.mjs';

const NUMBERS = {
  isa: 1, isang: 1, dalawa: 2, dalawang: 2, tatlo: 3, tatlong: 3, apat: 4, lima: 5, limang: 5, anim: 6, pito: 7, pitong: 7,
  walo: 8, walong: 8, siyam: 9, sampu: 10, sampung: 10, labindalawa: 12, dosena: 12, kalahati: 0.5, kalahating: 0.5,
  dalawampu: 20, dalawampung: 20, tatlumpu: 30, apatnapu: 40, limampu: 50, limampung: 50, animnapu: 60, pitumpu: 70, walumpu: 80, siyamnapu: 90, sandaan: 100, isandaan: 100,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, half: 0.5,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
};
const KINDS = [
  ['payment', /^(bayad|nagbayad|binayad|hulog|naghulog|payment|paid)$/],
  ['credit', /^(utang|inutang|umutang|pautang|credit|lista|palista)$/],
  ['cash', /^(benta|nabenta|binenta|bili|bumili|binili|sold|sale|cash)$/],
];
const NAME_MARKS = new Set(['ni', 'kay', 'si', 'nina', 'for', 'by', 'from']);
const FILLERS = new Set(['ng', 'na', 'ang', 'ay', 'yung', 'po', 'piraso', 'pirasong', 'pcs', 'pc', 'piece', 'pieces', 'pesos', 'peso', 'php', 'of', 'the']);
const SEPARATORS = new Set(['at', 'tsaka', 'saka', 'tapos', 'and', 'then', 'next', 'plus', '|']);
const isNumber = t => /^\d+(\.\d+)?$/.test(t);
const kindOf = t => KINDS.find(([, re]) => re.test(t))?.[0] || null;
const title = words => words.map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');

function tokenize(input) {
  const text = String(input ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/₱/g, ' ').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[,;.!?]+(?=\s|$)/g, ' | ').replace(/[^a-z0-9ñ.| ]+/g, ' ')
    .replace(/\bisang daan\b/g, '100').replace(/\bapat na\b/g, '4').replace(/\blabing isa\b/g, '11');
  const out = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word in NUMBERS) {
      const value = NUMBERS[word], last = out[out.length - 1];
      // "twenty five" is 25, "two hundred" is 200
      if (isNumber(last ?? '') && value < 10 && Number(last) >= 20 && Number(last) % 10 === 0 && Number(last) < 100) out[out.length - 1] = String(Number(last) + value);
      else if (word === 'hundred' && isNumber(last ?? '') && Number(last) < 10) out[out.length - 1] = String(Number(last) * 100);
      else out.push(String(value));
    } else out.push(word.replace(/\.$/, ''));
  }
  return out.filter(Boolean);
}

// Finds the stock item a spoken name means. Returns null when unsure, so nothing is guessed.
export function matchItem(name, items) {
  const key = storeKey(name);
  if (!key) return null;
  const keyed = items.map(item => ({ item, key: storeKey(item.name) }));
  const exact = keyed.find(k => k.key === key || k.key === key.replace(/s$/, '') || k.key.replace(/s$/, '') === key);
  if (exact) return exact.item;
  const words = key.split(' ');
  const partial = keyed.filter(k => { const have = k.key.split(' '); return words.every(w => have.some(h => h === w || (w.length >= 4 && h.startsWith(w)))); });
  return partial.length === 1 ? partial[0].item : null;
}

// Several item names said in a row without quantities: "sardinas mantika" -> two lines.
function splitNames(words, items) {
  const lines = [];
  for (let start = 0; start < words.length;) {
    let found = null;
    for (let end = words.length; end > start && !found; end--) {
      const item = matchItem(words.slice(start, end).join(' '), items);
      if (item) found = { end, item };
    }
    if (!found) return null;
    lines.push({ name: found.item.name, qty: 1, itemId: found.item.id });
    start = found.end;
  }
  return lines;
}

function parseLines(tokens, items) {
  const lines = [];
  const add = (words, qty) => {
    if (!words.length) return;
    const name = words.join(' '), item = matchItem(name, items);
    if (!item && qty === null) { const many = splitNames(words, items); if (many) { lines.push(...many); return; } }
    lines.push({ name: item ? item.name : name, qty: qty ?? 1, itemId: item ? item.id : null });
  };
  let chunk = [];
  const flush = () => {
    const words = chunk.filter(t => !FILLERS.has(t)); chunk = [];
    if (!words.length) return;
    if (isNumber(words[0])) {
      // quantity first: "2 sardinas 1 mantika"
      let qty = null, name = [];
      for (const t of words) { if (isNumber(t)) { add(name, qty); qty = Number(t); name = []; } else name.push(t); }
      add(name, qty);
    } else {
      // name first: "sardinas 2 mantika 1"; a name with no number counts as one
      let name = [];
      for (const t of words) { if (isNumber(t)) { add(name, Number(t)); name = []; } else name.push(t); }
      add(name, null);
    }
  };
  for (const t of tokens) { if (SEPARATORS.has(t)) flush(); else chunk.push(t); }
  flush();
  return lines.filter(l => l.qty > 0);
}

export function parseStoreSpeech(input, items = [], customers = []) {
  let tokens = tokenize(input);
  while (tokens.length && (SEPARATORS.has(tokens[0]) || FILLERS.has(tokens[0]))) tokens.shift();
  const empty = { kind: null, customerName: '', customerId: null, amount: null, lines: [], more: false };
  if (!tokens.length) return empty;
  const kind = kindOf(tokens[0]);
  if (kind) tokens = tokens.slice(1);
  // One transaction per recording: anything after a second "benta / utang / bayad" is left out and flagged.
  const next = tokens.findIndex(t => kindOf(t) && !['cash', 'lista', 'credit', 'sale'].includes(t));
  const more = next !== -1;
  if (more) tokens = tokens.slice(0, next);
  while (tokens.length && SEPARATORS.has(tokens[tokens.length - 1])) tokens.pop();
  const known = name => customers.find(c => storeKey(c.name) === storeKey(name)) || null;

  if (kind === 'payment') {
    const number = tokens.find(isNumber);
    const words = tokens.filter(t => !isNumber(t) && !NAME_MARKS.has(t) && !FILLERS.has(t) && !SEPARATORS.has(t));
    const customer = known(words.join(' '));
    return { ...empty, kind, customerName: customer ? customer.name : title(words), customerId: customer ? customer.id : null, amount: number ? Number(number) : null, more };
  }
  if (kind !== 'credit') return { ...empty, kind, lines: parseLines(tokens, items), more };

  if (NAME_MARKS.has(tokens[0])) tokens = tokens.slice(1);
  let stop = tokens.findIndex(t => isNumber(t) || SEPARATORS.has(t));
  if (stop === -1) stop = tokens.length;
  const before = tokens.slice(0, stop);
  let split = before.length;
  let customer = null;
  for (let k = before.length; k >= 1 && !customer; k--) { customer = known(before.slice(0, k).join(' ')); if (customer) split = k; }
  if (!customer) for (let k = 1; k < before.length; k++) {
    const rest = before.slice(k).filter(t => !FILLERS.has(t));
    if (rest.length && (matchItem(rest.join(' '), items) || splitNames(rest, items))) { split = k; break; }
  }
  const nameWords = before.slice(0, split).filter(t => !FILLERS.has(t));
  return { ...empty, kind, customerName: customer ? customer.name : title(nameWords), customerId: customer ? customer.id : null,
    lines: parseLines(tokens.slice(split), items), more };
}
