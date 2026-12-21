export const DEFAULT_RESELLER = Object.freeze({ enabled: false, cashMarkup: 20, creditExtra: 5 })
export function validRate(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return false
  if (typeof value === 'string' && !value.trim()) return false
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 && n <= 1000
}
const money = n => Math.round((n + Number.EPSILON) * 100) / 100
export function resaleItem(item, cashMarkup = 20, creditExtra = 5) {
  if (!validRate(cashMarkup) || !validRate(creditExtra)) throw new RangeError('Rates must be between 0 and 1000%.')
  const price = Number(item.unitPrice), qty = Number(item.qty)
  if (!Number.isFinite(price) || !Number.isFinite(qty) || price < 0 || qty <= 0) return null
  const capital = money(price * qty)
  const cashUnit = money(price * (1 + Number(cashMarkup) / 100))
  // Extra credit markup is applied to capital, NOT to the cash selling price.
  const creditUnit = money(price * (1 + (Number(cashMarkup) + Number(creditExtra)) / 100))
  const cashSales = money(cashUnit * qty), creditSales = money(creditUnit * qty)
  return { capital, cashUnit, creditUnit, cashSales, creditSales, cashProfit: money(cashSales - capital), creditProfit: money(creditSales - capital) }
}
export function resaleSummary(cart, cashMarkup = 20, creditExtra = 5) {
  const result = { capital: 0, cashSales: 0, creditSales: 0, cashProfit: 0, creditProfit: 0, invalidItems: 0 }
  for (const item of cart) {
    const row = resaleItem(item, cashMarkup, creditExtra)
    if (!row) { result.invalidItems++; continue }
    for (const key of ['capital', 'cashSales', 'creditSales']) result[key] = money(result[key] + row[key])
  }
  result.cashProfit = money(result.cashSales - result.capital)
  result.creditProfit = money(result.creditSales - result.capital)
  return result
}
