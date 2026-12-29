import { useEffect, useState } from 'react'
import { validRate, resaleSummary, resaleItem } from '../lib/reseller.mjs'
import { useLocale } from '../lib/LocaleContext'

export default function ResellerPanel({ settings, onChange, cart, locked = false, onUpgrade }) {
  const { formatCurrency, t } = useLocale()
  const peso = n => formatCurrency(n)
  const [cash, setCash] = useState(String(settings.cashMarkup))
  const [credit, setCredit] = useState(String(settings.creditExtra))
  useEffect(() => { setCash(String(settings.cashMarkup)) }, [settings.cashMarkup])
  useEffect(() => { setCredit(String(settings.creditExtra)) }, [settings.creditExtra])
  const valid = validRate(cash) && validRate(credit)
  const summary = settings.enabled ? resaleSummary(cart, settings.cashMarkup, settings.creditExtra) : null
  const edit = (field, value) => {
    if (field === 'cashMarkup') setCash(value); else setCredit(value)
    // Invalid drafts never replace the last valid rates used by item calculations.
    if (validRate(value)) onChange(prev => ({ ...prev, [field]: Number(value) }))
  }
  return <section className="reseller-panel" aria-label="Reseller mode">
    <div className="reseller-heading">
      <div><h2>Sari-Sari / Reseller Mode</h2><p>{locked ? 'Selling prices and profit for your store. Top up credits to unlock.' : 'Optional selling-price estimates for your store.'}</p></div>
      {locked
        ? <button type="button" onClick={onUpgrade} className="reseller-switch reseller-locked">Top Up Credits</button>
        : <button type="button" role="switch" aria-label="Sari-Sari / Reseller Mode" aria-checked={settings.enabled} onClick={() => onChange(prev => ({...prev, enabled: !prev.enabled}))} className="reseller-switch">{settings.enabled ? 'ON' : 'OFF'}</button>}
    </div>
    {settings.enabled && <>
      <div className="reseller-rates">
        <label>Cash markup (%)<input type="number" min="0" max="1000" step="any" inputMode="decimal" value={cash} aria-invalid={!validRate(cash)} onChange={e => edit('cashMarkup', e.target.value)} /></label>
        <label>Extra for credit (%)<input type="number" min="0" max="1000" step="any" inputMode="decimal" value={credit} aria-invalid={!validRate(credit)} onChange={e => edit('creditExtra', e.target.value)} /></label>
      </div>
      {!valid && <p role="alert">Enter a percentage from 0 to 1000. Estimates keep the last valid rate.</p>}
      <p className="reseller-note">Both percentages use your original capital. Applied to every item. Rates reset to 20% and 5% when you reload.</p>
      <p className="reseller-example">{t('At')} {settings.cashMarkup}% + {settings.creditExtra}%, {formatCurrency(100)} {t('capital')} → {peso(resaleItem({unitPrice:100, qty:1},settings.cashMarkup,settings.creditExtra).cashUnit)} {t('cash')} / {peso(resaleItem({unitPrice:100, qty:1},settings.cashMarkup,settings.creditExtra).creditUnit)} {t('credit')}.</p>
      <div className="reseller-summary" aria-label="Projected earnings">
        <h3>Capital & projected earnings</h3>
        <dl>
          <div><dt>Total capital</dt><dd>{peso(summary.capital)}</dd></div>
          <div><dt>Cash sales</dt><dd>{peso(summary.cashSales)}</dd></div>
          <div><dt>Cash profit</dt><dd>{peso(summary.cashProfit)}</dd></div>
          <div><dt>Credit sales</dt><dd>{peso(summary.creditSales)}</dd></div>
          <div><dt>Credit profit</dt><dd>{peso(summary.creditProfit)}</dd></div>
        </dl>
      </div>
      {summary.invalidItems > 0 && <p role="alert">Correct or remove {summary.invalidItems} item(s) with invalid cost or quantity. They are excluded from these estimates.</p>}
      <p className="reseller-note">Two alternative estimates if the whole cart is sold at the shown prices. Not actual earnings: expenses, losses and unpaid credit are not deducted. Prices round per unit to 2 decimals. For a box sold by piece, enter its cost per piece and piece quantity.</p>
    </>}
  </section>
}
export function ItemResale({ item, settings }) {
  const { formatCurrency, t } = useLocale()
  const peso = n => formatCurrency(n)
  if (!settings?.enabled) return null
  const result = resaleItem(item, settings.cashMarkup, settings.creditExtra)
  if (!result) return <p className="reseller-note">{t('Correct cost or quantity to estimate resale.')}</p>
  return <div className="reseller-item" aria-label={`${item.name} selling prices`}>
    <div><span>Cash / {item.unit || 'pcs'}</span><strong>{peso(result.cashUnit)}</strong></div>
    <div><span>Credit / {item.unit || 'pcs'}</span><strong>{peso(result.creditUnit)}</strong></div>
    <p>Cash profit: {peso(result.cashProfit)} · Credit profit: {peso(result.creditProfit)}<br/>For all {item.qty} {item.unit || 'pcs'} of this item.</p>
  </div>
}
