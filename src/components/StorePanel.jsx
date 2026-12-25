import VoiceMode from './VoiceMode'
import { useEffect, useMemo, useRef, useState } from 'react'
import { lineTotal, stockState, statementText } from '../../store/rules.mjs'
import { parseStoreSpeech } from '../../store/speech.mjs'
import { useDictation } from '../lib/useDictation'
import SmartAIVoice from './SmartAIVoice'
import BuddyReply, { BuddyVoiceToggle, useBuddy } from './BuddyReply'
import { storeHeardReply, storeSavedReply, unclearReply } from '../lib/buddyReply.mjs'

const peso = n => `₱${(Number(n) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const num = n => Number(n).toLocaleString('en-PH', { maximumFractionDigits: 3 })

async function api(path, options = {}) {
  const token = localStorage.getItem('budgetGuard_token') || ''
  let res
  try { res = await fetch(path, { ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` } }) }
  catch { throw new Error('No connection. Nothing was saved yet; try again when you are online.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}

// Cart: what was bought for the store becomes store stock with its selling prices.
export function StockFromCart({ cart, reseller, onOpenStore }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const batch = useRef({ cart: null, id: '' })
  const already = done === cart
  async function add() {
    const items = cart.map(({ name, qty, unit, unitPrice }) => ({ name, qty, unit, unitPrice }))
    const cash = reseller.cashMarkup, credit = reseller.creditExtra
    if (!window.confirm(`Add ${items.length} ${items.length === 1 ? 'item' : 'items'} from this cart to My Store stock?\n\nSelling prices: capital +${cash}% for cash, +${cash + credit}% for utang. You can edit them in My Store.`)) return
    // One id per cart, so a retry after a weak signal cannot add the stock twice.
    if (batch.current.cart !== cart) batch.current = { cart, id: crypto.randomUUID() }
    setBusy(true); setError('')
    try {
      await api('/api/store/stock', { method: 'POST', body: JSON.stringify({ id: batch.current.id, items, cashMarkup: cash, creditExtra: credit }) })
      setDone(cart)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return (
    <section className="bg-history bg-store-fromcart" aria-label="Add cart to store stock">
      <button type="button" className="bg-secondary-button" disabled={busy || already || cart.length === 0} onClick={add}>
        {busy ? 'Adding…' : already ? 'Added to My Store stock' : 'Add this cart to My Store stock'}
      </button>
      {already
        ? <><p role="status">These items are now in your store stock with their selling prices.</p><button type="button" className="bg-secondary-button" onClick={onOpenStore}>Open My Store</button></>
        : <p className="text-soft">For items you will sell in your store. Do this before Save Purchase, which empties the cart.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}

function ItemEditor({ item, busy, onSave, onDelete }) {
  const [form, setForm] = useState({ name: item.name, stock: String(item.stock), cost: String(item.cost), cashPrice: String(item.cashPrice), creditPrice: String(item.creditPrice), lowAt: String(item.lowAt) })
  const field = (key, label, extra = {}) => (
    <label className="bg-field">{label}<input value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} {...extra} /></label>
  )
  const number = { type: 'number', inputMode: 'decimal', min: '0', step: 'any', required: true }
  return (
    <form className="bg-store-form" onSubmit={e => { e.preventDefault(); onSave({ ...form, unit: item.unit }) }}>
      {field('name', 'Item name', { maxLength: 120, required: true, autoComplete: 'off' })}
      <div className="bg-store-two">
        {field('stock', `In stock (${item.unit})`, number)}
        {field('lowAt', 'Warn me at or below', number)}
      </div>
      <div className="bg-store-two">
        {field('cost', 'Capital each (₱)', number)}
        {field('cashPrice', 'Cash price (₱)', number)}
      </div>
      {field('creditPrice', 'Utang price (₱)', number)}
      <button type="submit" className="bg-primary-button" disabled={busy}>Save changes</button>
      <button type="button" className="bg-history-delete" disabled={busy} onClick={onDelete}>Remove this item</button>
    </form>
  )
}

function CustomerCard({ customer, today, busy, onPay }) {
  const [entries, setEntries] = useState(null)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const payId = useRef('')
  async function load() {
    setError('')
    try { setEntries((await api(`/api/store/customers/${customer.id}`)).entries) } catch (e) { setError(e.message) }
  }
  useEffect(() => { if (entries) load() }, [customer.balance])
  async function pay(value) {
    if (!payId.current) payId.current = crypto.randomUUID()
    setError('')
    try { await onPay(customer, value, payId.current); payId.current = ''; setAmount('') } catch (e) { setError(e.message) }
  }
  async function copy() {
    const text = statementText(customer, entries || [], today)
    try {
      if (matchMedia('(pointer: coarse)').matches && navigator.share) await navigator.share({ text })
      else { await navigator.clipboard.writeText(text); setCopied(true) }
    } catch (e) { if (e.name !== 'AbortError') setError('Could not copy the list on this phone.') }
  }
  return (
    <details onToggle={e => { if (e.currentTarget.open && !entries) load() }}>
      <summary><span>{customer.name}<small>{customer.balance > 0 ? 'May utang pa' : 'Fully paid'}</small></span><b>{peso(customer.balance)}</b></summary>
      {customer.balance > 0 && <form className="bg-store-pay" onSubmit={e => { e.preventDefault(); pay(amount) }}>
        <label className="bg-field">Payment received (₱)<input type="number" inputMode="decimal" min="0.01" max={customer.balance} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required /></label>
        <button type="submit" className="bg-primary-button" disabled={busy}>Record payment</button>
        <button type="button" className="bg-secondary-button" disabled={busy} onClick={() => { if (window.confirm(`Mark ${customer.name}'s whole utang of ${peso(customer.balance)} as paid?`)) pay(customer.balance) }}>Paid in full · {peso(customer.balance)}</button>
      </form>}
      {error && <p role="alert">{error}</p>}
      {!entries && !error && <p className="text-soft">Loading list…</p>}
      {entries && <>
        <ul>
          {entries.map(e => <li key={e.type + e.id}>
            <span>{e.date} · {e.type === 'payment' ? 'Payment' : `${num(e.qty)} ${e.itemName}`}</span>
            <span>{e.type === 'payment' ? `− ${peso(e.amount)}` : peso(e.amount)}</span>
          </li>)}
        </ul>
        <button type="button" className="bg-secondary-button" onClick={copy}>{copied ? 'List copied' : 'Send or copy this list'}</button>
      </>}
    </details>
  )
}

// Cart > My Store: dictate sales and utang, watch stock, and see the day's sales and profit.
export default function StorePanel({ allowed, reseller, onUpgrade, onRestock, aiAllowed, onAiUpgrade, onUsage }) {
  const [data, setData] = useState(null)
  const [voiceMode, setVoiceMode] = useState('single')
  const [tab, setTab] = useState('voice')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [kind, setKind] = useState('cash')
  const [customerName, setCustomerName] = useState('')
  const [lines, setLines] = useState([])
  const [payDraft, setPayDraft] = useState(null)
  const [more, setMore] = useState(false)
  const [lang, setLang] = useState('fil-PH')
  const [newItem, setNewItem] = useState({ name: '', qty: '', cost: '' })
  const saleId = useRef('')
  const payId = useRef('')
  const stockId = useRef('')
  const baseLines = useRef([])
  const request = useRef(0)
  const items = data?.items || []
  const customers = data?.customers || []

  async function load() {
    const mine = ++request.current
    try { const result = await api('/api/store'); if (mine === request.current) { setData(result); setError('') } }
    catch (e) { if (mine === request.current) setError(e.message) }
  }
  useEffect(() => { if (allowed) load() }, [allowed])

  // Everything said in this recording is read again each time, so a corrected phrase replaces the earlier guess.
  const [reply, say] = useBuddy()
  const mic = useDictation({
    lang, mode: voiceMode,
    onUnclear: heard => say(unclearReply(heard, '', 'store')),
    onText: text => {
      const said = parseStoreSpeech(text, items, customers)
      setMore(said.more)
      if (said.kind === 'payment') {
        setPayDraft({ customerId: said.customerId, customerName: said.customerName, amount: said.amount })
        say(said.customerId && said.amount > 0 ? storeHeardReply() : unclearReply('', 'Sabihin ang pangalan ng may utang at ang halaga ng bayad.', 'store'))
        return true
      }
      if (said.kind) setKind(said.kind)
      if (said.customerName) setCustomerName(said.customerName)
      setLines([...baseLines.current, ...said.lines.map(l => ({ ...l, key: crypto.randomUUID() }))])
      if (said.lines.length > 0) say(storeHeardReply())
      return said.lines.length > 0
    },
  })
  const beforeVoice = () => {
    if (!data) return false
    if (items.length === 0 && customers.length === 0) {
      say({ tone: 'retry', title: 'Maglagay muna ng paninda sa Stock, Boss!', detail: 'Tap Open Stock to add your first item.' })
      return false
    }
    return true
  }
  const startMic = () => { if (!beforeVoice()) return; baseLines.current = lines; setNotice(''); setError(''); setMore(false); mic.start() }

  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  const quick = useMemo(() => {
    const rank = new Map((data?.top || []).map((t, i) => [t.itemId, i]))
    return [...items].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99) || a.name.localeCompare(b.name)).slice(0, 12)
  }, [items, data?.top])
  const needs = items.filter(i => stockState(i) !== 'ok')
  const priced = lines.map(l => { const item = l.itemId ? byId.get(l.itemId) : null; return { ...l, item, ...(item ? lineTotal(item, l.qty, kind) : { price: 0, total: 0, profit: 0 }) } })
  const total = priced.reduce((s, l) => s + l.total, 0)
  const unknown = priced.some(l => !l.item)
  const canSave = lines.length > 0 && !unknown && !busy && !mic.listening && (kind === 'cash' || customerName.trim())

  const addLine = item => setLines(prev => {
    const at = prev.findIndex(l => l.itemId === item.id)
    return at === -1 ? [...prev, { key: crypto.randomUUID(), itemId: item.id, name: item.name, qty: 1 }] : prev.map((l, i) => i === at ? { ...l, qty: l.qty + 1 } : l)
  })
  const setQty = (key, qty) => setLines(prev => qty <= 0 ? prev.filter(l => l.key !== key) : prev.map(l => l.key === key ? { ...l, qty } : l))
  const choose = (key, itemId) => setLines(prev => prev.map(l => l.key === key ? { ...l, itemId, name: byId.get(itemId)?.name || l.name } : l))

  async function run(work) {
    setBusy(true); setError(''); setNotice('')
    try { await work(); await load() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const saveSale = () => run(async () => {
    // One id per sale, so a retry after a weak signal cannot record it twice.
    if (!saleId.current) saleId.current = crypto.randomUUID()
    const result = await api('/api/store/sales', { method: 'POST', body: JSON.stringify({ id: saleId.current, kind, customerName, lines: lines.map(l => ({ itemId: l.itemId, qty: l.qty })) }) })
    saleId.current = ''
    setNotice(kind === 'credit' ? `Utang of ${peso(result.total ?? total)} listed under ${result.customerName || customerName}.` : `Sale of ${peso(result.total ?? total)} saved.`)
    say(storeSavedReply(kind, peso(result.total ?? total)))
    setLines([]); setCustomerName(''); setMore(false); mic.clear()
  })
  const undoSale = sale => {
    if (!window.confirm(`Remove ${num(sale.qty)} ${sale.itemName} (${peso(sale.total)})? The stock will be returned.`)) return
    run(async () => { await api(`/api/store/sales/${sale.id}`, { method: 'DELETE' }); setNotice('Entry removed and stock returned.') })
  }
  const pay = async (customer, amount, id) => {
    setBusy(true); setNotice('')
    try {
      const result = await api(`/api/store/customers/${customer.id}/payments`, { method: 'POST', body: JSON.stringify({ id, amount }) })
      setNotice(`Payment of ${peso(result.amount)} from ${customer.name} saved.`)
      say(storeSavedReply('payment', `${customer.name} · ${peso(result.amount)}`))
      await load()
    } finally { setBusy(false) }
  }
  const savePayDraft = async () => {
    if (!payId.current) payId.current = crypto.randomUUID()
    setError('')
    try { await pay({ id: payDraft.customerId, name: payDraft.customerName }, payDraft.amount, payId.current); payId.current = ''; setPayDraft(null); mic.clear() }
    catch (e) { setError(e.message) }
  }
  const addStock = e => {
    e.preventDefault()
    run(async () => {
      if (!stockId.current) stockId.current = crypto.randomUUID()
      await api('/api/store/stock', { method: 'POST', body: JSON.stringify({ id: stockId.current, items: [{ name: newItem.name, qty: newItem.qty, unitPrice: newItem.cost, unit: 'pcs' }], cashMarkup: reseller.cashMarkup, creditExtra: reseller.creditExtra }) })
      stockId.current = ''
      setNotice(`${newItem.name.trim()} added to your stock.`); setNewItem({ name: '', qty: '', cost: '' })
    })
  }
  const saveItem = (item, form) => run(async () => { await api(`/api/store/items/${item.id}`, { method: 'PATCH', body: JSON.stringify(form) }); setNotice(`${form.name.trim()} updated.`) })
  const deleteItem = item => {
    if (!window.confirm(`Remove ${item.name} from your stock list? Past sales stay in your records.`)) return
    run(async () => { await api(`/api/store/items/${item.id}`, { method: 'DELETE' }); setLines(prev => prev.filter(l => l.itemId !== item.id)); setNotice(`${item.name} removed.`) })
  }

  if (!allowed) return (
    <section className="bg-shopping-panel bg-history" aria-label="My Store">
      <h2>My Store</h2>
      <p>For sari-sari store owners: say what was sold or taken on utang instead of writing it down. BudgetGuard keeps your stock, the day’s sales and profit, and each person’s utang.</p>
      <p>Included in Premium (₱1,500/year).</p>
      <button type="button" className="bg-primary-button" onClick={onUpgrade}>Get Premium · ₱1,500/year</button>
    </section>
  )

  const summary = data?.summary
  const receivable = customers.reduce((s, c) => s + Math.max(0, c.balance), 0)

  return (
    <section className="bg-store bg-history" aria-label="My Store">
      <div className="bg-subtabs bg-subtabs-grid" role="tablist" aria-label="My Store sections">
        {[['voice', 'Voice'], ['sell', 'Sell'], ['stock', `Stock${needs.length ? ` (${needs.length})` : ''}`], ['utang', 'Utang']].map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} disabled={busy} onClick={() => { if (mic.listening) mic.stop(); setTab(id); setNotice(''); setError('') }}>{label}</button>)}
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <BuddyReply reply={reply} />
      {!data && !error && <p>Loading your store…</p>}

      {data && (tab === 'voice' || tab === 'sell') && <>
        {items.length === 0 && <div className="bg-shopping-panel"><h2>Start with your stock</h2><p>Your store has no items yet. After shopping, tap “Add this cart to My Store stock” in Shopping, or add items one by one in Stock.</p><button type="button" className="bg-secondary-button" onClick={() => setTab('stock')}>Open Stock</button></div>}
        {(items.length > 0 || customers.length > 0) && <>
          <div className="bg-subtabs bg-subtabs-2 bg-store-kind" role="group" aria-label="Kind of sale">
            <button type="button" aria-selected={kind === 'cash'} aria-pressed={kind === 'cash'} onClick={() => setKind('cash')}>Cash sale</button>
            <button type="button" aria-selected={kind === 'credit'} aria-pressed={kind === 'credit'} onClick={() => setKind('credit')}>Utang</button>
          </div>
          {kind === 'credit' && <label className="bg-field">Name of the person
            <input value={customerName} maxLength={80} list="bg-store-people" autoComplete="off" placeholder="e.g. Aling Nena" onChange={e => setCustomerName(e.target.value)} />
            <datalist id="bg-store-people">{customers.map(c => <option key={c.id} value={c.name} />)}</datalist>
          </label>}

        </>}
          {tab === 'voice' && (aiAllowed ? <SmartAIVoice allowed mode="store" reseller={reseller} onBeforeStart={() => Boolean(data)} onUpgrade={onAiUpgrade} onUsage={onUsage} onStoreSaved={load} /> : <>
          <div className="bg-mic-wrap">
            <button type="button" className={`bg-mic ${mic.listening ? 'is-recording' : 'is-ready'}`} aria-pressed={mic.listening} aria-label={mic.listening ? 'Stop Recording' : 'Store Mic'} onClick={mic.listening ? mic.stop : startMic}>
              <span className="bg-mic-ring" aria-hidden="true" /><span className="bg-mic-ring bg-mic-ring-late" aria-hidden="true" />
              <span className="bg-mic-core">
                {mic.listening
                  ? <svg viewBox="0 0 24 24" width="60" height="60" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
                  : <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" /></svg>}
              </span>
            </button>
            <p className="bg-mic-label" aria-live="polite">{mic.listening ? 'Listening… tap to stop' : 'Tap the mic and say the sale'}</p>
          </div>
          <div className="bg-store-langs">
            {['fil-PH', 'en-PH'].map(l => <button key={l} type="button" disabled={mic.listening} aria-pressed={lang === l} onClick={() => setLang(l)}>{l === 'fil-PH' ? 'Tagalog' : 'English'}</button>)}
          </div>
          <VoiceMode mode={voiceMode} onChange={setVoiceMode} disabled={mic.listening} /><BuddyVoiceToggle />
          {mic.transcript && <p className="bg-store-heard">“{mic.transcript}”</p>}
          {mic.error && <p role="status">{mic.error}</p>}
          {more && <p role="status">One sale or utang at a time. Save this one first, then tap the mic again for the next.</p>}
          <details className="bg-store-tips"><summary>What to say</summary>
            <p>“<b>Benta</b> dalawang sardinas at isang mantika” for a cash sale.</p>
            <p>“<b>Utang ni</b> Aling Nena dalawang sardinas” to list it under her name at the utang price.</p>
            <p>“<b>Bayad ni</b> Aling Nena 50” when she pays.</p>
            <p>Say the item as it is named in your Stock. Tap the mic again to stop, check the list, then save. Voice needs internet; tapping the items below works the same way.</p>
          </details>
          </>)}

          {payDraft && <div className="bg-shopping-panel" aria-label="Payment heard">
            <h2>Utang payment</h2>
            {payDraft.customerId && payDraft.amount > 0
              ? <><p>{payDraft.customerName} pays <b>{peso(payDraft.amount)}</b>. Remaining utang now: {peso(customers.find(c => c.id === payDraft.customerId)?.balance)}.</p>
                <button type="button" className="bg-primary-button" disabled={busy || mic.listening} onClick={savePayDraft}>Save payment</button></>
              : <p>{payDraft.customerId ? 'I did not catch the amount.' : `No utang is listed under “${payDraft.customerName || '?'}”.`} Open Utang to record the payment by hand.</p>}
            <button type="button" className="bg-secondary-button" onClick={() => { setPayDraft(null); payId.current = '' }}>Cancel</button>
          </div>}

          {tab === 'sell' && items.length > 0 && <>
          <h3 className="bg-store-label">Tap an item to add it</h3>
          <div className="bg-store-chips">
            {quick.map(item => <button key={item.id} type="button" data-state={stockState(item)} onClick={() => addLine(item)}>
              <span>{item.name}</span><small>{peso(kind === 'credit' ? item.creditPrice : item.cashPrice)} · {num(item.stock)} left</small>
            </button>)}
          </div>
          {items.length > quick.length && <label className="bg-field">Other items
            <select value="" onChange={e => { const item = byId.get(e.target.value); if (item) addLine(item) }}>
              <option value="">Choose an item…</option>
              {items.filter(i => !quick.includes(i)).map(i => <option key={i.id} value={i.id}>{i.name} · {num(i.stock)} left</option>)}
            </select>
          </label>}

          </>}

          {lines.length > 0 && <div className="bg-store-draft" aria-label="This sale">
            <h3 className="bg-store-label">{kind === 'credit' ? `Utang${customerName.trim() ? ` · ${customerName.trim()}` : ''}` : 'Cash sale'}</h3>
            <ul>
              {priced.map(l => <li key={l.key}>
                <div>
                  {l.item
                    ? <><strong>{l.item.name}</strong><small>{peso(l.price)} each{l.qty > l.item.stock ? ` · only ${num(l.item.stock)} in stock` : ''}</small></>
                    : <><strong>“{l.name}” is not in your stock</strong>
                      <select aria-label={`Choose the item for ${l.name}`} value="" onChange={e => e.target.value && choose(l.key, e.target.value)}>
                        <option value="">Choose the right item…</option>
                        {items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </select></>}
                </div>
                <div className="bg-store-qty">
                  <button type="button" aria-label={`Less ${l.name}`} onClick={() => setQty(l.key, l.qty - 1)}>−</button>
                  <span>{num(l.qty)}</span>
                  <button type="button" aria-label={`More ${l.name}`} onClick={() => setQty(l.key, l.qty + 1)}>+</button>
                </div>
                <b>{l.item ? peso(l.total) : '—'}</b>
              </li>)}
            </ul>
            <div className="bg-store-total"><span>Total</span><strong>{peso(total)}</strong></div>
            {unknown && <p role="alert">Choose the right item for the highlighted line, or remove it with −.</p>}
            {kind === 'credit' && !customerName.trim() && <p role="alert">Enter the name of the person taking these on utang.</p>}
            <button type="button" className="bg-primary-button" disabled={!canSave} onClick={saveSale}>{busy ? 'Saving…' : kind === 'credit' ? `Save utang · ${peso(total)}` : `Save sale · ${peso(total)}`}</button>
            <button type="button" className="bg-secondary-button" disabled={busy} onClick={() => { setLines([]); setMore(false); mic.clear(); saleId.current = '' }}>Clear</button>
          </div>}

          <h3 className="bg-store-label">Recorded today</h3>
          {data.sales.length === 0 && <p className="text-soft">Nothing recorded yet today.</p>}
          <div className="bg-history-list bg-store-today">
            {data.sales.map(s => <details key={s.id}>
              <summary><span>{num(s.qty)} {s.itemName}<small>{s.kind === 'credit' ? `Utang · ${s.customerName}` : 'Cash'} · profit {peso(s.profit)}</small></span><b>{peso(s.total)}</b></summary>
              <button type="button" className="bg-history-delete" disabled={busy} onClick={() => undoSale(s)}>Remove this entry</button>
            </details>)}
          </div>
          <p className="text-soft">Profit is selling price minus capital. Utang counts as a sale on the day it was taken, even while unpaid. For your own records only; not an official receipt or tax document.</p>
      </>}

      {data && tab === 'stock' && <>
        {needs.length > 0 && <div className="bg-shopping-panel" aria-label="Items to buy again">
          <h2>Buy again soon</h2>
          <ul className="bg-store-needs">{needs.map(i => <li key={i.id}><span>{i.name}</span><b data-state={stockState(i)}>{stockState(i) === 'out' ? 'Sold out' : `${num(i.stock)} left`}</b></li>)}</ul>
          <button type="button" className="bg-primary-button" onClick={() => onRestock(needs)}>Add these to my shopping Cart</button>
        </div>}
        <form className="bg-shopping-panel bg-store-form" onSubmit={addStock}>
          <h2>Add an item</h2>
          <label className="bg-field">Item name<input value={newItem.name} maxLength={120} autoComplete="off" required onChange={e => setNewItem(n => ({ ...n, name: e.target.value }))} /></label>
          <div className="bg-store-two">
            <label className="bg-field">Pieces<input type="number" inputMode="decimal" min="0.001" step="any" required value={newItem.qty} onChange={e => setNewItem(n => ({ ...n, qty: e.target.value }))} /></label>
            <label className="bg-field">Capital each (₱)<input type="number" inputMode="decimal" min="0" step="any" required value={newItem.cost} onChange={e => setNewItem(n => ({ ...n, cost: e.target.value }))} /></label>
          </div>
          <p className="text-soft">Selling prices are set at capital +{reseller.cashMarkup}% for cash and +{reseller.cashMarkup + reseller.creditExtra}% for utang. If you bought a box and sell by piece, enter the number of pieces and the capital per piece.</p>
          <button type="submit" className="bg-primary-button" disabled={busy}>Add to stock</button>
        </form>
        <h3 className="bg-store-label">{items.length} {items.length === 1 ? 'item' : 'items'} in stock</h3>
        <div className="bg-history-list">
          {items.map(item => <details key={item.id}>
            <summary><span>{item.name}<small>Cash {peso(item.cashPrice)} · Utang {peso(item.creditPrice)} · capital {peso(item.cost)}</small></span>
              <b data-state={stockState(item)}>{stockState(item) === 'out' ? 'Sold out' : `${num(item.stock)} ${item.unit}`}</b></summary>
            <ItemEditor key={`${item.id}-${item.stock}-${item.cashPrice}-${item.creditPrice}-${item.cost}-${item.lowAt}-${item.name}`} item={item} busy={busy} onSave={form => saveItem(item, form)} onDelete={() => deleteItem(item)} />
          </details>)}
        </div>
      </>}

      {data && tab === 'utang' && <>
        <div className="bg-history-total"><span>Total utang to collect</span><strong>{peso(receivable)}</strong><span>{customers.filter(c => c.balance > 0).length} {customers.filter(c => c.balance > 0).length === 1 ? 'person' : 'people'} with utang</span></div>
        {customers.length === 0 && <p>No utang yet. In Sell, choose Utang, or open Voice and say “Utang ni …” and it will be listed here under that person’s name.</p>}
        <div className="bg-history-list">
          {[...customers].sort((a, b) => b.balance - a.balance).map(c => <CustomerCard key={c.id} customer={c} today={data.today} busy={busy} onPay={pay} />)}
        </div>
      </>}
      {summary && <div className="bg-store-stats" aria-label="Today in my store">
        <div className="bg-store-main"><span>Sales today</span><strong>{peso(summary.todaySales)}</strong><span>Cash {peso(summary.todayCash)} · Utang {peso(summary.todayCredit)}</span></div>
        <div><span>Profit today</span><strong>{peso(summary.todayProfit)}</strong></div>
        <div><span>Utang collected today</span><strong>{peso(summary.todayCollected)}</strong></div>
        <div><span>Sales this month</span><strong>{peso(summary.monthSales)}</strong></div>
        <div><span>Profit this month</span><strong>{peso(summary.monthProfit)}</strong></div>
      </div>}
    </section>
  )
}
