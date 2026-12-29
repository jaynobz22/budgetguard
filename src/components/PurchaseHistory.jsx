import { useEffect, useRef, useState } from 'react'
import { toCsv } from '../../purchases/rules.mjs'
import { useLocale } from '../lib/LocaleContext'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
const niceDate = d => { const [y, m, day] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${day}, ${y}` }

async function api(path, options = {}) {
  const token = localStorage.getItem('budgetGuard_token') || ''
  const res = await fetch(path, { ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
async function deliverFile(blob, filename) {
  const file = new File([blob], filename, { type: blob.type })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return }
    catch (e) { if (e.name === 'AbortError') return }
  }
  downloadBlob(blob, filename)
}

// Cart: record what was actually bought, after paying at the store.
export function SavePurchase({ cart, total, isPro, unlimitedCredits = false, aiUsedInSession = false, defaultStore, onSaved, onUpgrade, onViewHistory }) {
  const { currency, formatCurrency, t } = useLocale()
  const peso = n => formatCurrency(n)
  const [open, setOpen] = useState(false)
  const [purchaseId, setPurchaseId] = useState('')
  const [purchasedOn, setPurchasedOn] = useState(today())
  const [storeName, setStoreName] = useState('')
  const [amountPaid, setAmountPaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const canSaveNow = isPro || unlimitedCredits || aiUsedInSession
  const costLabel = unlimitedCredits ? 'Unlimited Credits' : aiUsedInSession ? 'Free (AI used this session)' : '1 credit'

  function start() {
    setNotice(''); setError('')
    // One id per save attempt, so a retry after a weak signal cannot record the purchase twice.
    setPurchaseId(crypto.randomUUID()); setPurchasedOn(today()); setStoreName(defaultStore || ''); setAmountPaid(total.toFixed(2)); setOpen(true)
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const items = cart.map(({ name, qty, unit, unitPrice }) => ({ name, qty, unit, unitPrice }))
      const data = await api('/api/purchases', { method: 'POST', body: JSON.stringify({ id: purchaseId, purchasedOn, storeName, amountPaid, items }) })
      setOpen(false); setNotice(`Saved ${peso(data.amountPaid)} to your Purchase History. Your cart is now empty for the next trip.`); onSaved()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <section className="bg-history bg-save-purchase" aria-label="Save purchase">
      {!open && <button type="button" className="bg-primary-button" onClick={canSaveNow ? start : onUpgrade} disabled={canSaveNow && cart.length === 0}>
        {canSaveNow ? `Save Purchase · ${costLabel}` : 'Top Up Credits to Save Purchase'}
      </button>}
      {!open && !canSaveNow && <p className="text-soft">Saving a manual purchase takes 1 credit (or 0 credits when you used AI Voice/Scan in this session). Manual Cart remains 100% free!</p>}
      {!open && canSaveNow && cart.length === 0 && !notice && <p className="text-soft">After paying at the store, save your cart here to keep a record of what you spent ({costLabel}).</p>}
      {notice && <><p role="status">{notice}</p><button type="button" className="bg-secondary-button" onClick={onViewHistory}>View History</button></>}
      {open && <form onSubmit={submit} className="bg-shopping-panel">
        <h2>Save this purchase</h2>
        <p>Do this after you have paid. {cart.length} {cart.length === 1 ? 'item' : 'items'} · app total {peso(total)} · <strong>{costLabel}</strong>.</p>
        <label className="bg-field">Purchase date<input type="date" value={purchasedOn} max={today()} onChange={e => setPurchasedOn(e.target.value)} required /></label>
        <label className="bg-field">Store / branch<input value={storeName} maxLength={80} onChange={e => setStoreName(e.target.value)} autoComplete="off" /></label>
        <label className="bg-field">{t('Amount actually paid')} ({currency})<input type="number" inputMode="decimal" min="0" step="0.01" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} required /></label>
        <p className="text-soft">Use the amount on your receipt if it differs from the app total. Monthly and yearly totals use this amount.</p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="bg-primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save and clear cart'}</button>
        <button type="button" className="bg-secondary-button" disabled={busy} onClick={() => setOpen(false)}>Not yet</button>
      </form>}
    </section>
  )
}

// Account > History: spending per month and per year, with the items of each trip.
// Always viewable (read-only at 0 credits) so users can inspect past records anytime.
export default function PurchaseHistory({ isPro, onUpgrade }) {
  const { formatCurrency } = useLocale()
  const peso = n => formatCurrency(n)
  const [year, setYear] = useState(() => Number(today().slice(0, 4)))
  const [month, setMonth] = useState(() => Number(today().slice(5, 7)))
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(0)
  const thisYear = Number(today().slice(0, 4))

  async function load() {
    const mine = ++request.current
    setBusy(true); setError('')
    try {
      const result = await api(`/api/purchases?year=${year}${month ? `&month=${month}` : ''}`)
      if (mine === request.current) setData(result)
    } catch (e) { if (mine === request.current) { setError(e.message); setData(null) } }
    finally { if (mine === request.current) setBusy(false) }
  }
  useEffect(() => { load() }, [year, month])

  async function remove(p) {
    if (!isPro) { onUpgrade?.(); return }
    if (!window.confirm(`Delete the ${niceDate(p.purchased_on)} purchase of ${peso(p.amount_paid)}? This cannot be undone.`)) return
    setBusy(true); setError('')
    try { await api(`/api/purchases/${p.id}`, { method: 'DELETE' }); await load() }
    catch (e) { setError(e.message); setBusy(false) }
  }
  const label = month ? `${LONG_MONTHS[month - 1]} ${year}` : `Whole year ${year}`
  const purchases = data?.purchases || []

  return (
    <section className="bg-shopping-panel bg-history" aria-label="Purchase history">
      <h2>Purchase History</h2>
      {!isPro && (
        <div className="bg-aff-card" role="status">
          <strong>Read-Only Mode (0 credits)</strong>
          <p>You can still view and export your past purchases anytime. Top up credits to save new purchases or delete records.</p>
          <button type="button" className="bg-primary-button" onClick={onUpgrade}>Top Up Credits to Continue</button>
        </div>
      )}
      <p className="text-soft">Only purchases you saved from Cart are counted.</p>
      <div className="bg-history-year">
        <button type="button" aria-label="Previous year" onClick={() => setYear(y => Math.max(2000, y - 1))}>‹</button>
        <strong>{year}</strong>
        <button type="button" aria-label="Next year" disabled={year >= thisYear} onClick={() => setYear(y => y + 1)}>›</button>
      </div>
      <div className="bg-history-months">
        <button type="button" className="bg-history-all" aria-pressed={month === null} onClick={() => setMonth(null)}>Whole year</button>
        {MONTHS.map((name, i) => {
          const m = data?.year === year ? data.months[i] : null
          return <button key={name} type="button" aria-pressed={month === i + 1} onClick={() => setMonth(i + 1)}>{name}<small>{m && m.count ? peso(m.total) : '—'}</small></button>
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && !data && <p>Loading your history…</p>}
      {data && <>
        <div className="bg-history-total" aria-live="polite">
          <span>Total spent · {label}</span>
          <strong>{peso(data.total)}</strong>
          <span>{data.count} saved {data.count === 1 ? 'purchase' : 'purchases'}</span>
        </div>
        <button type="button" className="bg-secondary-button" disabled={!purchases.length}
          onClick={() => deliverFile(new Blob([toCsv(purchases)], { type: 'text/csv;charset=utf-8' }), `budgetguard-purchases-${year}${month ? '-' + String(month).padStart(2, '0') : ''}.csv`)}>
          Download CSV for Excel
        </button>
        {data.truncated && <p className="text-soft">Showing the latest 500 purchases. Choose one month to list and download the rest.</p>}
        {!purchases.length && <p>No saved purchases for {label}.</p>}
        <div className="bg-history-list">
          {purchases.map(p => (
            <details key={p.id}>
              <summary>
                <span>{niceDate(p.purchased_on)}<small>{p.store_name || 'No store name'} · {p.item_count} {p.item_count === 1 ? 'item' : 'items'}</small></span>
                <b>{peso(p.amount_paid)}</b>
              </summary>
              <ul>
                {p.items.map((it, i) => <li key={i}><span>{it.name} · {it.qty} {it.unit} × {peso(it.unitPrice)}</span><span>{peso(it.subtotal)}</span></li>)}
              </ul>
              {Number(p.estimated_total) !== Number(p.amount_paid) && <p className="text-soft">App total was {peso(p.estimated_total)}.</p>}
              <button type="button" className="bg-history-delete" disabled={busy} onClick={() => remove(p)}>Delete this record</button>
            </details>
          ))}
        </div>
      </>}
      <p className="text-soft">For your own records only. This is not an official receipt or tax document.</p>
    </section>
  )
}
