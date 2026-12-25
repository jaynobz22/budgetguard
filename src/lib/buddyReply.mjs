// What the shopping buddy answers after a voice command. Pure rules, so they can be tested.
export const UNCLEAR_AFTER_MS = 5000 // an unfinished phrase waits this long before "Paki-ulit Boss"
export const BUDDY_SHOW_MS = 3500

export const BUDDY_TITLES = {
  ok: 'Gets Ko Boss!',
  retry: 'Paki-ulit Boss',
  undo: 'Nabura na Boss!',
  nothing: 'Walang mabubura, Boss',
  sale: 'Na-record ang benta, Boss!',
  utang: 'Na-lista ang utang, Boss!',
  paid: 'Na-record ang bayad, Boss!',
  settings: 'Na-update na, Boss!',
  stock: 'Na-dagdag sa stock, Boss!',
  edited: 'Na-update ang paninda, Boss!',
  fail: 'Hindi natuloy, Boss',
}
// Each kind of answer has its own beep, so the shopper knows the result without looking.
export const BUDDY_SOUND = { ok: 'gets', retry: 'retry', undo: 'undo', fail: 'retry' }

const SYMBOLS = { PHP: '₱', EUR: '€', GBP: '£', JPY: '¥', SGD: 'S$', AUD: 'A$', CAD: 'CA$' }
export const currencySymbol = code => SYMBOLS[code] || SYMBOLS.PHP

const round = n => Math.round(Number(n) * 100) / 100
const money = (n, symbol) => `${symbol}${round(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export function itemLine(entry, symbol = '₱') {
  const name = entry.item ?? entry.name
  const unit = entry.unit && entry.unit !== 'pcs' ? `${entry.unit} ` : ''
  const subtotal = entry.subtotal ?? Number(entry.qty) * Number(entry.unitPrice)
  return `+ ${round(entry.qty)} ${unit}${name} (${money(subtotal, symbol)})`
}

export function itemsDetail(entries, symbol = '₱') {
  const lines = entries.slice(0, 2).map(e => itemLine(e, symbol))
  if (entries.length > 2) lines.push(`+ ${entries.length - 2} pa`)
  return lines.join('\n')
}

// Classic voice: items heard win over an undo said in the same breath.
export function cartVoiceReply(actions, { symbol = '₱', removed = true } = {}) {
  const adds = actions.filter(a => a.action !== 'undo')
  if (adds.length) return { tone: 'ok', title: BUDDY_TITLES.ok, detail: itemsDetail(adds, symbol) }
  if (!actions.length) return null
  return removed
    ? { tone: 'undo', title: BUDDY_TITLES.undo, detail: 'Inalis ang huling item.' }
    : { tone: 'retry', title: BUDDY_TITLES.nothing, detail: 'Wala pang item sa cart.' }
}

export function unclearReply(heard = '', hint = '', mode = 'cart') {
  const ask = mode === 'store' ? 'Sabihin ang benta, utang o bayad, kasama ang item at dami.' : 'Sabihin ang item, dami at presyo.'
  const said = String(heard).trim()
  return { tone: 'retry', title: BUDDY_TITLES.retry, detail: hint || (said ? `Narinig ko: “${said}”. ${ask}` : ask) }
}

export const failReply = message => ({ tone: 'fail', title: BUDDY_TITLES.fail, detail: message || 'Walang na-save. Subukan ulit.' })

export const storeHeardReply = () => ({ tone: 'ok', title: BUDDY_TITLES.ok, detail: 'I-check ang listahan, tapos i-save.' })

export function storeSavedReply(kind, detail = '') {
  const title = kind === 'credit' ? BUDDY_TITLES.utang : kind === 'payment' ? BUDDY_TITLES.paid : BUDDY_TITLES.sale
  return { tone: 'ok', title, detail }
}

export const settingsSavedReply = (detail = '') => ({ tone: 'ok', title: BUDDY_TITLES.settings, detail: detail || 'Na-save ang shopping settings.' })
export const stockAddedReply = (detail = '') => ({ tone: 'ok', title: BUDDY_TITLES.stock, detail })
export const itemEditedReply = (detail = '') => ({ tone: 'ok', title: BUDDY_TITLES.edited, detail })

// SMART AI voice: nothing is called understood unless the server says it was saved.
export function aiVoiceReply(result, mode = 'cart', symbol = '₱') {
  if (!result?.saved) return unclearReply('', result?.message || '', mode)
  if (mode === 'store') {
    const kind = result.action === 'credit_sale' ? 'credit' : result.action === 'utang_payment' ? 'payment' : 'cash'
    return storeSavedReply(kind, result.message || '')
  }
  return { tone: 'ok', title: BUDDY_TITLES.ok, detail: result.items?.length ? itemsDetail(result.items, symbol) : result.message || '' }
}
