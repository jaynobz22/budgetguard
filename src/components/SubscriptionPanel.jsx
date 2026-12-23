import { useEffect, useState } from 'react'
import { HelpLink } from './HelpPages'
import { AffiliateAdmin } from './AffiliatePanel'
import { PLANS } from '../../payments/rules.mjs'

async function api(path, {key, ...options} = {}) {
  const token = key || localStorage.getItem('budgetGuard_token') || ''
  const res = await fetch(path, {...options, cache: 'no-store', headers: {'Content-Type':'application/json', authorization:`Bearer ${token}`}})
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}
function date(value) { return value ? new Date(value).toLocaleString('en-PH', {timeZone:'Asia/Manila', dateStyle:'medium', timeStyle:'short'}) : '—' }
const PESO = n => `₱${Number(n).toLocaleString('en-PH')}`
const MONEY = n => `₱${Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10)
const PLAN_CARDS = [
  { id: 'free', label: 'Free', price: '₱0', period: '', features: ['Scan barcodes to look up saved prices', 'Type the item, price and quantity yourself', 'Running total and budget guard', 'Personal affiliate dashboard and referral QR (commission needs an active paid plan)'] },
  { id: 'pro', label: 'Pro', price: '₱150', period: '/ month', features: ['Everything in Free', 'Voice recording of item, price and quantity', 'Record of purchases and total expenses, for accounting', 'Eligible for two-tier affiliate commissions while your plan is active'] },
  { id: 'premium', label: 'Premium', price: '₱1,500', period: '/ year', features: ['Everything in Free and Pro', 'My Store: record retail sales by voice or by tapping', 'Stock tracking, low-stock reminders and a buy-again list', 'Customer utang ledger, balances and partial payments', 'Daily and monthly sales and gross profit; cash and utang shown separately', 'Editable selling prices: ₱100 capital → ₱120 cash or ₱125 utang (20% + 5% of capital)', 'All future features and updates added during your paid year'] },
  { id: 'smart_ai', label: 'SMART AI PLAN', price: '₱2,990', period: '/ year', features: ['One-time ₱2,990 payment for one year — no monthly plan or monthly breakdown', 'Everything in Free, Pro and Premium', 'Hands-free AI Camera Auto-Scanner for item and shelf price', 'Pattern-free Taglish, Bisaya and English AI voice for Shopping and My Store', 'Fair-use limit of 100 AI actions per day', 'Starts after owner approval'] },
]
const RANK = { free: 0, pro: 1, premium: 2, smart_ai_trial: 2, smart_ai: 3 }

// Pop-up shown when the shopper pays: the QR to scan or download, then the reference form.
function PayDialog({ plan, busy, error, onClose, onSubmit }) {
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today())
  const card = PLAN_CARDS.find(c => c.id === plan)
  const amount = PLANS[plan].price
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previous }
  }, [onClose])
  return <div className="bg-pay-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="bg-pay-dialog bg-payment" role="dialog" aria-modal="true" aria-labelledby="bg-pay-title">
      <button type="button" className="bg-pay-close" onClick={onClose} aria-label="Close payment">×</button>
      <h2 id="bg-pay-title">Pay for {card.label}</h2>
      <p className="bg-payment-price">{PESO(amount)} <span>{card.period}</span></p>
      <img src="/gotyme-payment.jpeg" width="458" height="437" alt="BudgetGuard GoTyme InstaPay payment QR" className="bg-payment-qr" />
      <a href="/gotyme-payment.jpeg" download="BudgetGuard-payment-QR.jpeg" className="bg-primary-button bg-qr-download">Download QR</a>
      <ol className="bg-pay-steps">
        <li>Scan this QR with GCash, Maya or your bank app. Or tap Download QR, then upload the saved image in your app’s “Scan QR” screen.</li>
        <li>Check the recipient your app shows, then send exactly {PESO(amount)}.</li>
        <li>Type the reference number of your payment below and submit.</li>
      </ol>
      <form onSubmit={e => { e.preventDefault(); onSubmit({ plan, reference, paidOn }) }}>
        <label className="bg-field">Payment reference number<input value={reference} onChange={e=>setReference(e.target.value)} minLength={6} maxLength={80} required autoComplete="off" /></label>
        <label className="bg-field">Payment date<input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)} max={today()} required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="bg-primary-button" disabled={busy} type="submit">{busy ? 'Submitting…' : `I have paid ${PESO(amount)}`}</button>
      </form>
      <p className="text-soft">{card.label} starts after the owner confirms your payment in the bank record. Never share a PIN, OTP or password. Questions: jdabblogger@gmail.com.</p>
    </div>
  </div>
}

export default function SubscriptionPanel({user, onUser, requestedPlan, onRequestHandled}) {
  const [payments, setPayments] = useState([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [payError, setPayError] = useState('')
  const [notice, setNotice] = useState('')
  const [payPlan, setPayPlan] = useState(null)
  async function load() {
    setBusy(true); setError('')
    try { const data = await api('/api/subscription'); setPayments(data.payments); onUser(data.user); setReady(true); return data }
    catch(e) { setError(e.message); setReady(false); return null }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])
  const pending = payments.find(p => p.status === 'pending')
  const plan = RANK[user.plan] === undefined ? 'free' : user.plan
  // A locked feature elsewhere in the app asked for a plan: open its payment pop-up once payments are ready.
  useEffect(() => {
    if (!requestedPlan || !ready) return
    if (!pending && RANK[requestedPlan] >= RANK[plan] && requestedPlan !== 'free') { setPayError(''); setPayPlan(requestedPlan) }
    onRequestHandled?.()
  }, [requestedPlan, ready])
  async function submit(input) {
    setBusy(true); setPayError(''); setNotice('')
    try {
      await api('/api/subscription', {method:'POST', body:JSON.stringify(input)})
      setPayPlan(null)
      setNotice(`Payment submitted. ${PLANS[input.plan].label} starts after the owner confirms it.`)
      await load()
    } catch(e) { setPayError(e.message) } finally { setBusy(false) }
  }
  return <section className="bg-shopping-panel bg-payment" aria-label="Plans">
    <p className="bg-payment-kicker">SHOP WITH CONFIDENCE</p><h2>Plans</h2>
    {PLANS[plan] && <p className="bg-payment-status">{PLANS[plan].label} active until {date(user.planUntil)}.</p>}
    {plan === 'smart_ai_trial' && <p className="bg-payment-status">SMART AI Free Taste: {user.trialUsesRemaining}/25 AI uses left, until {date(user.trialEndsAt)}. Your base Free, Pro or Premium plan stays intact.</p>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {pending && <p className="bg-payment-status">Your {PESO(pending.amount)} payment for {PLANS[pending.plan]?.label || 'Pro'} is waiting for confirmation. Do not send another payment.</p>}
    <ul className="bg-plan-list">{PLAN_CARDS.map(card => {
      const current = card.id === plan
      const included = RANK[card.id] < RANK[plan]
      return <li key={card.id} className="bg-plan-card" data-current={current} aria-label={`${card.label} plan`}>
        <div className="bg-plan-head"><h3>{card.label}</h3><p className="bg-plan-price">{card.price} <span>{card.period}</span></p></div>
        <ul>{card.features.map(f => <li key={f}>{f}</li>)}</ul>
        {current && <p className="bg-plan-current">Your current plan</p>}
        {included && card.id !== 'free' && <p className="bg-plan-current">Included in your plan</p>}
        {card.id !== 'free' && !included && <button type="button" className="bg-primary-button" disabled={!ready || busy || !!pending} onClick={() => { setPayError(''); setNotice(''); setPayPlan(card.id) }}>
          {current ? `Renew ${card.label} · ${card.price}` : `Get ${card.label} · ${card.price}`}
        </button>}
      </li>
    })}</ul>
    <p className="text-soft">My Store needs internet. Review voice results before saving; offline store transactions are not queued. Gross profit is before other expenses and does not mean all utang has been collected. <HelpLink to="/guide">Read the My Store guide</HelpLink>.</p>
    <p className="text-soft">You pay by yourself each time; nothing is deducted automatically. Pro adds one month; Premium and SMART AI add one year. SMART AI is a one-time ₱2,990 yearly payment with no monthly option. Paying early extends the matching plan’s current end date. Premium starts when confirmed; unused Pro days are not added to it.</p>
    <button className="bg-secondary-button" onClick={load} disabled={busy}>{busy ? 'Checking payment status…' : 'Refresh payment status'}</button>
    <h3>Payment history</h3>{payments.length === 0 ? <p>No payment requests yet.</p> : <ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {PLANS[p.plan]?.label || 'Pro'} · ₱{Number(p.amount).toFixed(2)}</strong><p>Reference: {p.reference}</p><p>Submitted: {date(p.created_at)}</p>{p.pro_until && <p>Access until: {date(p.pro_until)}</p>}{p.review_note && <p>Review note: {p.review_note}</p>}</li>)}</ul>}
    <p><HelpLink to="/refunds">Payments & Refunds</HelpLink> · <HelpLink to="/privacy">Privacy Policy</HelpLink></p>
    {payPlan && <PayDialog plan={payPlan} busy={busy} error={payError} onClose={() => setPayPlan(null)} onSubmit={submit} />}
  </section>
}
export function PaymentAdmin({ user, embedded = false }) {
  const [adminTab, setAdminTab] = useState('payments')
  const [key, setKey] = useState('')
  const [payments, setPayments] = useState([])
  const [summary, setSummary] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [verified, setVerified] = useState(false)
  const [note, setNote] = useState('')
  async function load(e) {
    e?.preventDefault(); setBusy(true); setError('')
    try { const data=await api('/api/admin/payments', user?.isPaymentAdmin === true ? {} : {key}); setPayments(data.payments); setSummary(data.summary || null); setLoaded(true) }
    catch(e) { setError(e.message); setPayments([]); setLoaded(false) } finally { setBusy(false) }
  }
  useEffect(() => { setSelected(null); setPayments([]); setLoaded(false); if (user?.isPaymentAdmin === true) load() }, [user?.id, user?.isPaymentAdmin]);
  async function review(status) {
    if (!verified || busy || !selected) return
    if (!window.confirm(`${status === 'approved' ? `Approve this verified ₱${Number(selected.amount).toFixed(2)} payment and grant ${selected.plan === 'smart_ai' ? 'one year of SMART AI' : selected.plan === 'premium' ? 'one year of Premium' : 'one calendar month of Pro'}` : 'Reject this payment request'}?`)) return
    setBusy(true); setError('')
    try { await api(`/api/admin/payments/${selected.id}`, {...(user?.isPaymentAdmin === true ? {} : {key}),method:'PATCH',body:JSON.stringify({status,note,verified})}); setSelected(null); setVerified(false); setNote(''); await load() }
    catch(e) {setError(e.message)} finally {setBusy(false)}
  }
  return <div className={`${embedded ? "bg-shopping-panel" : "bg-help-shell"} bg-payment`}>{!embedded && <HelpLink to="/">← Back to BudgetGuard</HelpLink>}<h1>Admin Payments</h1><p>Owner only. Check your GoTyme transaction history yourself. The app cannot verify a bank transfer automatically.</p>
    {user?.isPaymentAdmin === true ? <><p>Signed in as payment administrator: {user.email}</p><button type="button" disabled={busy} className="bg-primary-button" onClick={load}>{busy ? "Loading…" : "Refresh payment requests"}</button></> : <><form onSubmit={load}><label className="bg-field">Payment admin key<input type="password" value={key} onChange={e=>{setKey(e.target.value);setLoaded(false);setPayments([]);setSelected(null)}} required minLength={32} autoComplete="off" /></label><button disabled={busy} className="bg-primary-button">{busy?'Loading…':'Load payment requests'}</button></form>
    <p>The key is kept only in this page’s memory. Close the page after reviewing; do not share it with customers.</p>{loaded && <button className="bg-secondary-button" onClick={()=>{setKey('');setPayments([]);setLoaded(false);setSelected(null)}}>Lock review page</button>}</>}
    {user?.isPaymentAdmin === true && <div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Admin area"><button role="tab" aria-selected={adminTab==='payments'} onClick={()=>setAdminTab('payments')}>Subscriptions</button><button role="tab" aria-selected={adminTab==='affiliates'} onClick={()=>setAdminTab('affiliates')}>Affiliates & Payouts</button></div>}
    {adminTab === 'affiliates' && user?.isPaymentAdmin === true ? <AffiliateAdmin /> : <>
    {loaded && summary && <div className="bg-admin-revenue" aria-label="Revenue and AI cost summary">
      <div><span>Total Approved Revenue</span><strong>{MONEY(summary.approvedRevenue)}</strong></div>
      <div><span>Total AI Scans / Voice Commands</span><strong>{Number(summary.aiActions).toLocaleString()}</strong></div>
      <div><span>Estimated Gemini API Cost</span><strong>{MONEY(summary.estimatedAiCost)}</strong><small>₱0.015 per completed AI action</small></div>
      <div><span>Estimated Net Profit</span><strong>{MONEY(summary.estimatedNet)}</strong></div>
    </div>}
    {error && <p role="alert">{error}</p>}
    {selected && <section className="bg-help-section" aria-label="Review selected payment"><h2>Review {selected.reference}</h2><p>{selected.email} · {PLANS[selected.plan]?.label || 'Pro'} · ₱{Number(selected.amount).toFixed(2)} · Payment date {String(selected.paid_on).slice(0,10)}</p>
    <label className="bg-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)} /> I checked the bank record, amount, date and reference; this is not an already-used payment.</label>
    <label className="bg-field">Review note<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="Required for rejection" /></label>
    <button disabled={!verified||busy} className="bg-primary-button" onClick={()=>review('approved')}>Approve ₱{Number(selected.amount).toFixed(2)} {PLANS[selected.plan]?.label || 'Pro'} payment</button><button disabled={!verified||busy||!note.trim()} className="bg-secondary-button" onClick={()=>review('rejected')}>Reject payment</button><button className="bg-secondary-button" onClick={()=>setSelected(null)}>Cancel review</button></section>}
    {loaded && <><h2>Recent requests (up to 100)</h2><p>Pending requests appear first. Refresh to see new submissions; no email notifications are configured.</p>{payments.length===0&&<p>No payment requests yet.</p>}<ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {PLANS[p.plan]?.label || 'Pro'} · ₱{Number(p.amount).toFixed(2)}</strong><p>{p.full_name} · {p.email}</p><p>Reference: {p.reference}</p><p>Payment date: {String(p.paid_on).slice(0,10)}</p>{p.pro_until&&<p>Access until: {date(p.pro_until)}</p>}{p.status==='pending'&&<button disabled={busy} className="bg-secondary-button" onClick={()=>{setSelected(p);setVerified(false);setNote('')}}>Review {p.reference}</button>}</li>)}</ul></>}
    </>}
  </div>
}
