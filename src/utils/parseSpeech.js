export const FILLER_WORDS = [
  'piraso', 'pcs', 'pc', 'pack', 'packs', 'bawat isa', 'each',
  'pesos', 'peso', 'ang isa', 'at', 'isa', 'isang', 'dalawa', 'dalawang',
  'tatlo', 'tatlong', 'apat', 'lima', 'limang', 'anim', 'pito', 'walo',
  'siyam', 'sampu', 'sampung', 'dosena',
];

const COUNT_WORDS = {
  isa: 1,
  isang: 1,
  dalawa: 2,
  dalawang: 2,
  tatlo: 3,
  tatlong: 3,
  apat: 4,
  lima: 5,
  limang: 5,
  anim: 6,
  pito: 7,
  walo: 8,
  siyam: 9,
  sampu: 10,
  sampung: 10,
  dosena: 12,
};

export function parseSpeech(input) {
  if (!input) return null;
  const text = input.toLowerCase().trim();
  if (!text) return null;

  if (/\b(undo|bura)\b/.test(text)) {
    return { action: 'undo' };
  }

  let cleaned = text
    .replace(/\b(?:piraso|pcs|pc|pack|packs)\b/g, ' ')
    .replace(/\b(bawat isa|ang isa)\b/g, ' ')
    .replace(/\b(pesos|peso|each)\b/g, ' ')
    .replace(/\b(at)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Convert Tagalog count words to digits
  let converted = cleaned;
  for (const [word, val] of Object.entries(COUNT_WORDS)) {
    converted = new RegExp(`\\b${word}\\b`, 'g').test(converted)
      ? converted.replace(new RegExp(`\\b${word}\\b`, 'g'), String(val))
      : converted;
  }

  const tokens = converted.split(/\s+/).filter(Boolean);
  const numbers = [];
  const itemTokens = [];
  for (const tok of tokens) {
    if (/^\d+(\.\d+)?$/.test(tok)) {
      numbers.push(parseFloat(tok));
    } else if (tok && !Object.keys(COUNT_WORDS).includes(tok)) {
      itemTokens.push(tok);
    }
  }

  if (numbers.length === 0) return null;

  let qty = 1;
  let unitPrice = numbers[0];
  if (numbers.length >= 2) {
    qty = Math.max(1, Math.round(numbers[0]));
    unitPrice = numbers[1];
  }

  const item = itemTokens.join(' ').replace(/\s+/g, ' ').trim() || 'item';
  const subtotal = Math.round(qty * unitPrice * 100) / 100;
  return { action: 'add', item, qty, unitPrice, subtotal };
}
