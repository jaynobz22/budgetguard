import { useEffect, useState } from 'react'
import { HelpLink } from './HelpPages'

async function api(path, {key, ...options} = {}) {
  const token = key || localStorage.getItem('budgetGuard_token') || ''
  const res = await fetch(path, {...options, cache: 'no-store', headers: {'Content-Type':'application/json', authorization:`Bearer ${token}`}})
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}
function date(value) { return value ? new Date(value).toLocaleString('en-PH', {timeZone:'Asia/Manila', dateStyle:'medium', timeStyle:'short'}) : '—' }
export default function SubscriptionPanel({user, onUser}) {
  const [payments, setPayments] = useState([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(new Date(Date.now()+8*3600000).toISOString().slice(0,10))
  async function load() {
    setBusy(true); setError('')
    try { const data = await api('/api/subscription'); setPayments(data.payments); onUser(data.user); setReady(true) }
    catch(e) { setError(e.message); setReady(false) }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      await api('/api/subscription', {method:'POST', body:JSON.stringify({reference, paidOn})})
      setNotice('Payment submitted for review. Pro activates only after bank verification.'); setReference(''); await load()
    } catch(e) { setError(e.message) } finally { setBusy(false) }
  }
  const pending = payments.some(p => p.status === 'pending')
  return <section className="bg-shopping-panel bg-payment" aria-label="Pro subscription">
    <p className="bg-payment-kicker">SHOP WITH CONFIDENCE</p><h2>BudgetGuard Pro</h2><p className="bg-payment-price">₱150 <span>/ month</span></p>
    <p>All Free features plus Purchase History (monthly and yearly spending) and hands-free Voice-to-Cart. Pay manually each month. No automatic deductions.</p>
    {user.plan === 'paid' && <p className="bg-payment-status">Pro active until {date(user.proUntil)}.</p>}
    <button className="bg-secondary-button" onClick={load} disabled={busy}>{busy ? 'Checking payment status…' : 'Refresh payment status'}</button>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {ready && !pending && <>
      <ol className="bg-pay-steps"><li>Scan this QR with your banking or e-wallet app, or save the image and import it if your app supports that.</li><li>Check the recipient shown by your bank. Send exactly ₱150; check any transfer fees before confirming.</li><li>Enter the successful transaction reference and date below. Keep your receipt until review is complete.</li></ol>
      <img src="/gotyme-payment.jpeg" width="458" height="437" alt="BudgetGuard GoTyme InstaPay payment QR" className="bg-payment-qr" loading="lazy" />
      <a href="/gotyme-payment.jpeg" target="_blank" rel="noreferrer" className="bg-qr-link">Open QR image to save</a>
      <p className="text-soft">This QR does not verify payment or set the amount for you. Never share a PIN, OTP or password. Contact jdabblogger@gmail.com if the recipient looks wrong.</p>
      <form onSubmit={submit}><label className="bg-field">Payment reference<input value={reference} onChange={e=>setReference(e.target.value)} minLength={6} maxLength={80} required autoComplete="off" /></label>
      <label className="bg-field">Payment date<input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)} max={new Date(Date.now()+8*3600000).toISOString().slice(0,10)} required /></label>
      <p>Submitting is not proof of payment. The owner checks the actual bank transaction before granting one calendar month. Early renewals extend your current expiry.</p>
      <button className="bg-primary-button" disabled={busy} type="submit">Submit payment for review</button></form>
    </>}
    {pending && <p className="bg-payment-status">Your payment is awaiting verification. Do not send another payment for this request.</p>}
    <h3>Payment history</h3>{payments.length === 0 ? <p>No payment requests yet.</p> : <ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · ₱{Number(p.amount).toFixed(2)}</strong><p>Reference: {p.reference}</p><p>Submitted: {date(p.created_at)}</p>{p.pro_until && <p>Access until: {date(p.pro_until)}</p>}{p.review_note && <p>Review note: {p.review_note}</p>}</li>)}</ul>}
    <p><HelpLink to="/refunds">Payments & Refunds</HelpLink> · <HelpLink to="/privacy">Privacy Policy</HelpLink></p>
  </section>
}
export function PaymentAdmin() {
  const [key, setKey] = useState('')
  const [payments, setPayments] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [verified, setVerified] = useState(false)
  const [note, setNote] = useState('')
  async function load(e) {
    e?.preventDefault(); setBusy(true); setError('')
    try { const data=await api('/api/admin/payments',{key}); setPayments(data.payments); setLoaded(true) }
    catch(e) { setError(e.message); setPayments([]); setLoaded(false) } finally { setBusy(false) }
  }
  async function review(status) {
    if (!verified || busy || !selected) return
    if (!window.confirm(`${status === 'approved' ? 'Approve this verified ₱150 payment and grant one calendar month of Pro' : 'Reject this payment request'}?`)) return
    setBusy(true); setError('')
    try { await api(`/api/admin/payments/${selected.id}`, {key,method:'PATCH',body:JSON.stringify({status,note,verified})}); setSelected(null); setVerified(false); setNote(''); await load() }
    catch(e) {setError(e.message)} finally {setBusy(false)}
  }
  return <div className="bg-help-shell bg-payment"><HelpLink to="/">← Back to BudgetGuard</HelpLink><h1>Payment review</h1><p>Owner only. Check your GoTyme transaction history yourself. The app cannot verify a bank transfer automatically.</p>
    <form onSubmit={load}><label className="bg-field">Payment admin key<input type="password" value={key} onChange={e=>{setKey(e.target.value);setLoaded(false);setPayments([]);setSelected(null)}} required minLength={32} autoComplete="off" /></label><button disabled={busy} className="bg-primary-button">{busy?'Loading…':'Load payment requests'}</button></form>
    <p>The key is kept only in this page’s memory. Close the page after reviewing; do not share it with customers.</p>{loaded && <button className="bg-secondary-button" onClick={()=>{setKey('');setPayments([]);setLoaded(false);setSelected(null)}}>Lock review page</button>}
    {error && <p role="alert">{error}</p>}
    {selected && <section className="bg-help-section" aria-label="Review selected payment"><h2>Review {selected.reference}</h2><p>{selected.email} · ₱150 · Payment date {String(selected.paid_on).slice(0,10)}</p>
    <label className="bg-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)} /> I checked the bank record, amount, date and reference; this is not an already-used payment.</label>
    <label className="bg-field">Review note<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="Required for rejection" /></label>
    <button disabled={!verified||busy} className="bg-primary-button" onClick={()=>review('approved')}>Approve ₱150 payment</button><button disabled={!verified||busy||!note.trim()} className="bg-secondary-button" onClick={()=>review('rejected')}>Reject payment</button><button className="bg-secondary-button" onClick={()=>setSelected(null)}>Cancel review</button></section>}
    {loaded && <><h2>Recent requests (up to 100)</h2><p>Pending requests appear first. Refresh to see new submissions; no email notifications are configured.</p>{payments.length===0&&<p>No payment requests yet.</p>}<ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · ₱{Number(p.amount).toFixed(2)}</strong><p>{p.full_name} · {p.email}</p><p>Reference: {p.reference}</p><p>Payment date: {String(p.paid_on).slice(0,10)}</p>{p.pro_until&&<p>Access until: {date(p.pro_until)}</p>}{p.status==='pending'&&<button disabled={busy} className="bg-secondary-button" onClick={()=>{setSelected(p);setVerified(false);setNote('')}}>Review {p.reference}</button>}</li>)}</ul></>}
  </div>
}
