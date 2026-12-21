// Speech parser for Taglish and English spoken input.
// Supports: <item> <qty> <unitPrice> with optional weight unit (kg/lb).
// Two order modes: 'qtyPrice' (Item · Qty · Price) or 'priceQty' (Item · Price · Qty).
// When a unit keyword is attached to a number, that number is treated as qty
// and the other number as unitPrice, regardless of mode.

const TAGALOG_COUNTS = {
  isa: 1, isang: 1,
  dalawa: 2, dalawang: 2,
  tatlo: 3, tatlong: 3,
  apat: 4,
  lima: 5, limang: 5,
  anim: 6,
  pito: 7,
  walo: 8,
  siyam: 9,
  sampu: 10, sampung: 10,
  dosena: 12,
  kalahati: 0.5,
};

const ENGLISH_COUNTS = {
  one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12,
  half: 0.5,
  dozen: 12,
};

const UNIT_KEYWORDS = new Set([
  'kilo', 'kilos', 'kg', 'pound', 'pounds', 'lb', 'lbs',
  'piraso', 'pcs', 'pc', 'pack', 'packs', 'tali',
]);

const FILLER_WORDS = [
  'ang', 'ng', 'at', 'na', 'ay', 'nga', 'ngayon', 'kay', 'sa',
];

export function parseSpeech(input, orderMode = 'qtyPrice') {
  if (!input || typeof input !== 'string') return null;
  let text = input.toLowerCase().trim();
  if (!text) return null;
  if (/\b(undo|bura)\b/.test(text)) return { action: 'undo' };

  // Remove neutral filler words (keep unit keywords for later detection)
  for (const w of FILLER_WORDS) {
    text = text.replace(new RegExp(`\\b${w}\\b`, 'g'), ' ');
  }
  text = text.replace(/\s+/g, ' ').trim();

  // Convert number words to digits (Tagalog + English)
  let converted = text;
  const counts = { ...TAGALOG_COUNTS, ...ENGLISH_COUNTS };
  for (const [word, val] of Object.entries(counts)) {
    const re = new RegExp(`\\b${word}\\b`, 'g');
    if (re.test(converted)) {
      converted = converted.replace(re, String(val));
    }
  }

  // Convert unit keywords to canonical tokens 'kg','lb','pcs'
  for (const kw of UNIT_KEYWORDS) {
    const re = new RegExp(`\\b${kw}\\b`, 'g');
    if (re.test(converted)) {
      let replacement;
      if (/^(kilos?|kg)$/.test(kw)) replacement = 'kg';
      else if (/^(pounds?|lbs?)$/.test(kw)) replacement = 'lb';
      else replacement = 'pcs';
      converted = converted.replace(re, replacement);
    }
  }

  // Tokenize
  const tokens = converted.split(/\s+/).filter(Boolean);
  const numbers = [];
  const unitTokens = [];
  for (const tok of tokens) {
    if (/^-?\d+(\.\d+)?$/.test(tok)) {
      numbers.push(parseFloat(tok));
    } else if (tok === 'kg' || tok === 'lb' || tok === 'pcs') {
      unitTokens.push(tok);
    }
  }

  // Determine item: tokens before the first number
  let firstNumIdx = tokens.findIndex((t) => /^-?\d+(\.\d+)?$/.test(t));
  if (firstNumIdx === -1) firstNumIdx = tokens.length;
  let itemTokens = [];
  for (let i = 0; i < firstNumIdx; i++) {
    if (tokens[i] !== 'kg' && tokens[i] !== 'lb' && tokens[i] !== 'pcs') {
      itemTokens.push(tokens[i]);
    }
  }
  const item = itemTokens.join(' ').trim() || 'item';

  // CASE: unit keyword attached to a number (unit immediately follows a number)
  if (unitTokens.length > 0) {
    let adjacentTokenIdx = null;
    for (let i = 0; i < tokens.length; i++) {
      if (/^-?\d+(\.\d+)?$/.test(tokens[i])) {
        if (i + 1 < tokens.length &&
            (tokens[i + 1] === 'kg' || tokens[i + 1] === 'lb' || tokens[i + 1] === 'pcs')) {
          adjacentTokenIdx = i;
          break;
        }
      }
    }

    if (adjacentTokenIdx !== null) {
      const qty = parseFloat(tokens[adjacentTokenIdx]);
      // indices of number tokens
      const numTokenIdxs = [];
      for (let i = 0; i < tokens.length; i++) {
        if (/^-?\d+(\.\d+)?$/.test(tokens[i])) numTokenIdxs.push(i);
      }
      const qtyTokenIdx = numTokenIdxs.indexOf(adjacentTokenIdx);
      let unitPrice = 1;
      for (let i = 0; i < numTokenIdxs.length; i++) {
        if (i !== qtyTokenIdx) { unitPrice = numbers[i]; break; }
      }
      const unit = tokens[adjacentTokenIdx + 1];
      const subtotal = Math.round(qty * unitPrice * 100) / 100;
      return { action: 'add', item, qty, unit, unitPrice, subtotal };
    }
  }

  // No unit attached: follow orderMode
  let qty, unitPrice;
  if (numbers.length === 1) {
    qty = 1;
    unitPrice = numbers[0];
  } else if (numbers.length >= 2) {
    const a = numbers[0], b = numbers[1];
    if (orderMode === 'qtyPrice') {
      qty = Math.max(0.1, a);
      unitPrice = b;
    } else {
      unitPrice = a;
      qty = Math.max(0.1, b);
    }
  } else {
    return null;
  }

  const unit = unitTokens.length > 0 ? unitTokens[unitTokens.length - 1] : 'pcs';
  const subtotal = Math.round(qty * unitPrice * 100) / 100;
  return { action: 'add', item, qty, unit, unitPrice, subtotal };
}



// Batch recognition requires both quantity and price; incomplete speech stays pending.
// Separators make boundaries explicit; a new name after two numbers also starts an item.
export function parseSpeechBatch(input, orderMode = 'qtyPrice') {
  if (typeof input !== 'string') return { actions: [], pending: '' };
  let text = input.toLowerCase().replace(/₱/g, ' ').replace(/(\d),(?=\d{3}\b)/g, '$1');
  const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  text = text.replace(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -]+(one|two|three|four|five|six|seven|eight|nine))?\b/g,
    (_, ten, one) => String(tens[ten] + (ENGLISH_COUNTS[one] || 0)));
  const counts = { ...TAGALOG_COUNTS, ...ENGLISH_COUNTS, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
  text = text.replace(/\b[a-z]+\b/g, word => word in counts ? String(counts[word]) : word);
  text = text.replace(/\b(pesos?|php|price|presyo|quantity|qty)\b/g, ' ');
  const actions = [];
  const unfinished = [];
  for (const phrase of text.split(/\b(?:tapos|tsaka|saka|then|next|and|at)\b|[,;!?]/)) {
    let chunk = [], numberCount = 0;
    const flush = () => {
      if (!chunk.length) return;
      const value = chunk.join(' ');
      if (/^(undo|bura)$/.test(value)) actions.push({ action: 'undo' });
      else if (numberCount === 2 && !/(?:^|\s)-\d/.test(value)) {
        const parsed = parseSpeech(value, orderMode);
        if (parsed?.action === 'add' && parsed.item !== 'item' && parsed.qty > 0 && parsed.unitPrice >= 0 && Number.isFinite(parsed.subtotal)) actions.push(parsed);
        else unfinished.push(value);
      } else unfinished.push(value);
      chunk = []; numberCount = 0;
    };
    for (const token of phrase.trim().split(/\s+/).filter(Boolean)) {
      const number = /^-?\d+(?:\.\d+)?$/.test(token);
      const tail = UNIT_KEYWORDS.has(token) || ['kg', 'lb', 'na', 'ng', 'ang', 'ay'].includes(token);
      if (numberCount >= 2 && !tail) flush();
      if (/^(undo|bura)$/.test(token)) { flush(); chunk.push(token); flush(); continue; }
      chunk.push(token);
      if (number) numberCount++;
    }
    flush();
  }
  return { actions, pending: unfinished.join(' ').trim() };
}
