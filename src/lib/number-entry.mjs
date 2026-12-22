/** Drafts stay as text until a calculation needs a number. */
export function manualQuantity(value) {
  const parsed = Number.parseInt(String(value), 10)
  return Number.isFinite(parsed) ? Math.max(1, parsed) : 1
}

export function nonNegativeAmount(value) {
  const parsed = Number.parseFloat(String(value))
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

export function shelfTotal(cart) {
  return cart.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0)
}

export function mergeShoppingState(storage, patch) {
  let saved = {}
  try {
    const parsed = JSON.parse(storage.getItem('budgetGuard') || '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed
  } catch { /* Replace malformed data with valid shopping state. */ }
  const next = { ...saved, ...patch }
  storage.setItem('budgetGuard', JSON.stringify(next))
  return next
}
