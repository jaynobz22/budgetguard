import { useEffect, useState } from 'react'
import { HelpLink } from './HelpPages'
import { AffiliateAdmin } from './AffiliatePanel'
import { CREDIT_PACKS } from '../../payments/rules.mjs'

async function api(path, {key, ...options} = {}) {
  const token = key || localStorage.getItem('budgetGuard_token') || ''
  const res = await fetch(path, {...options, cache: 'no-store', headers: {'Content-Type':'application/json', authorization:`Bearer ${token}`}})
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}
function date(value) { return value ? new Date(value).toLocaleString('en-PH', {timeZone:'Asia/Manila', dateStyle:'medium', timeStyle:'short'}) : '—' }
const PESO = n => `₱${Number(n || 0).toLocaleString('en-PH')}`
const MONEY = n => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const today = () => new Date(Date.now()+8*3600000).toISOString().slice(0,10)
const PACK_LIST = Object.values(CREDIT_PACKS)
const LEGACY_LABELS = { pro: 'Pro (Legacy)', premium: 'Premium (Legacy)', smart_ai: 'SMART AI (Legacy)' }
const packLabel = id => CREDIT_PACKS[id]?.label || LEGACY_LABELS[id] || 'Credit Pack'

// Pop-up shown when the shopper tops up: Option A (Manual QR) vs Option B (Instant PayPal/Card)
function PayDialog({ packId, busy, error, onClose, onSubmit, onPayPalSuccess }) {
  const [tab, setTab] = useState('qr') // 'qr' or 'paypal'
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today())
  const [ppConfig, setPpConfig] = useState(null)
  const [ppLoading, setPpLoading] = useState(false)
  const [ppError, setPpError] = useState('')
  const pack = CREDIT_PACKS[packId] || CREDIT_PACKS.starter
  const isStarter = pack.id === 'starter'

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previous }
  }, [onClose])

  useEffect(() => {
    if (tab === 'paypal' && !ppConfig && isStarter) {
      setPpLoading(true)
      api('/api/paypal/config').then(data => {
        setPpConfig(data)
        if (data.clientId) {
          const scriptId = 'paypal-sdk-script'
          if (!document.getElementById(scriptId)) {
            const script = document.createElement('script')
            script.id = scriptId
            script.src = `https://www.paypal.com/sdk/js?client-id=${data.clientId}&currency=PHP`
            script.async = true
            script.onload = () => renderPayPalButton()
            document.body.appendChild(script)
          } else {
            setTimeout(renderPayPalButton, 500)
          }
        }
      }).catch(e => setPpError(e.message)).finally(() => setPpLoading(false))
    }
  }, [tab, isStarter, ppConfig])

  function renderPayPalButton() {
    const container = document.getElementById('paypal-button-container')
    if (!container || !window.paypal) return
    container.innerHTML = ''
    try {
      window.paypal.Buttons({
        createOrder: async () => {
          const res = await api('/api/paypal/create-order', { method: 'POST', body: JSON.stringify({ pack: pack.id }) })
          return res.id
        },
        onApprove: async (data) => {
          setPpLoading(true)
          try {
            const result = await api('/api/paypal/capture-order', { method: 'POST', body: JSON.stringify({ orderId: data.orderID, pack: pack.id }) })
            onPayPalSuccess(result)
          } catch (e) {
            setPpError(e.message)
          } finally {
            setPpLoading(false)
          }
        },
        onError: (err) => {
          setPpError('PayPal checkout error: ' + (err?.message || 'Please try again.'))
        }
      }).render('#paypal-button-container')
    } catch (e) {
      setPpError('Could not render PayPal buttons.')
    }
  }
// Pop-up shown when the shopper tops up: the QR to scan or download, then the reference form.
function PayDialog({ packId, busy, error, onClose, onSubmit }) {
  return <div className="bg-pay-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="bg-pay-dialog bg-payment" role="dialog" aria-modal="true" aria-labelledby="bg-pay-title" style={{ maxWidth: '520px' }}>
      <button type="button" className="bg-pay-close" onClick={onClose} aria-label="Close payment">×</button>
      <h2 id="bg-pay-title">Buy {pack.label}</h2>
      
      {isStarter && <div className="bg-subtabs bg-subtabs-2 mb-4" role="tablist" aria-label="Payment options">
        <button type="button" role="tab" aria-selected={tab === 'qr'} onClick={() => setTab('qr')}>
          Option A: QR — ₱100 (Standard)
        </button>
        <button type="button" role="tab" aria-selected={tab === 'paypal'} onClick={() => setTab('paypal')}>
          Option B: PayPal / Card — ₱120 (Instant)
        </button>
      </div>}

      {tab === 'qr' ? (
        <>
          <p className="bg-payment-price">{PESO(pack.price)} <span>{pack.credits.toLocaleString('en-PH')} Credits · No Expiration</span></p>
          <p className="text-sm font-semibold text-accent mb-2">₱100 • Walang extra fee (Manual approval within a few minutes).</p>
          <img src="/gotyme-payment.jpeg" width="458" height="437" alt="BudgetGuard GoTyme InstaPay payment QR" className="bg-payment-qr" />
          <a href="/gotyme-payment.jpeg" download="BudgetGuard-payment-QR.jpeg" className="bg-primary-button bg-qr-download">Download QR</a>
          <ol className="bg-pay-steps">
            <li>Scan this QR with GCash, Maya or your bank app. Or tap Download QR, then upload the saved image in your app’s “Scan QR” screen.</li>
            <li>Check the recipient your app shows, then send exactly {PESO(pack.price)}.</li>
            <li>Type the reference number of your payment below and submit.</li>
          </ol>
          <form onSubmit={e => { e.preventDefault(); onSubmit({ plan: pack.id, pack: pack.id, reference, paidOn }) }}>
            <label className="bg-field">Payment reference number<input value={reference} onChange={e=>setReference(e.target.value)} minLength={6} maxLength={80} required autoComplete="off" placeholder="e.g. 918237465" /></label>
            <label className="bg-field">Payment date<input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)} max={today()} required /></label>
            {error && <p role="alert">{error}</p>}
            <button className="bg-primary-button" disabled={busy} type="submit">{busy ? 'Submitting…' : `I have paid ${PESO(pack.price)} (${pack.credits.toLocaleString('en-PH')} Credits)`}</button>
          </form>
          <p className="text-soft mt-3">{pack.credits.toLocaleString('en-PH')} credits (no expiration) are added to your account after the owner verifies your bank transfer. Never share a PIN, OTP or password.</p>
        </>
      ) : (
        <>
          <p className="bg-payment-price">₱120 total <span>{pack.credits.toLocaleString('en-PH')} Credits · Instant Automatic Top-Up</span></p>
          <p className="text-sm font-semibold text-accent mb-3">May +₱20 processing fee kung gusto mo ng matic at instant pasok agad ang credits.</p>
          <p className="text-soft mb-4">Pay securely with PayPal balance, Visa, Mastercard, or local GCash/Maya debit & credit cards. Credits will be added to your account instantly upon payment success.</p>
          
          {ppLoading && <p className="text-soft">Loading PayPal Secure Checkout…</p>}
          {ppError && <p role="alert" className="mb-3">{ppError}</p>}
          
          <div id="paypal-button-container" className="my-4 min-h-[150px]"></div>
          
          <button type="button" className="bg-secondary-button mt-2" onClick={() => setTab('qr')}>← Back to Manual QR (₱100 / No Fee)</button>
        </>
      )}
    </div>
  </div>
}
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today())
  const pack = CREDIT_PACKS[packId]
  const amount = pack.price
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
      <h2 id="bg-pay-title">Buy {pack.label}</h2>
      <p className="bg-payment-price">{PESO(amount)} <span>{pack.credits.toLocaleString('en-PH')} Credits · No Expiration</span></p>
      <img src="/gotyme-payment.jpeg" width="458" height="437" alt="BudgetGuard GoTyme InstaPay payment QR" className="bg-payment-qr" />
      <a href="/gotyme-payment.jpeg" download="BudgetGuard-payment-QR.jpeg" className="bg-primary-button bg-qr-download">Download QR</a>
      <ol className="bg-pay-steps">
        <li>Scan this QR with GCash, Maya or your bank app. Or tap Download QR, then upload the saved image in your app’s “Scan QR” screen.</li>
        <li>Check the recipient your app shows, then send exactly {PESO(amount)}.</li>
        <li>Type the reference number of your payment below and submit.</li>
      </ol>
      <form onSubmit={e => { e.preventDefault(); onSubmit({ plan: pack.id, pack: pack.id, reference, paidOn }) }}>
        <label className="bg-field">Payment reference number<input value={reference} onChange={e=>setReference(e.target.value)} minLength={6} maxLength={80} required autoComplete="off" /></label>
        <label className="bg-field">Payment date<input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)} max={today()} required /></label>
        {error && <p role="alert">{error}</p>}
    {payPack && <PayDialog packId={payPack} busy={busy} error={payError} onClose={() => setPayPack(null)} onSubmit={submit} onPayPalSuccess={(result) => {
      setPayPack(null)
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
  const [voiceAlertOn, setVoiceAlertOn] = useState(false)
  const [showPendingDropdown, setShowPendingDropdown] = useState(false)
  const lastPendingCountRef = useRef(0)
  const notifiedIdsRef = useRef(new Set(JSON.parse(localStorage.getItem('budgetGuard_notified_purchases') || '[]')))

  async function load(e) {
    e?.preventDefault(); setBusy(true); setError('')
    try {
      const data = await api('/api/admin/payments', user?.isPaymentAdmin === true ? {} : {key})
      setPayments(data.payments)
      setSummary(data.summary || null)
      setLoaded(true)
      
      // Check for notifications & voice alerts
      const pendingList = (data.payments || []).filter(p => p.status === 'pending')
      const completedPayPalList = (data.payments || []).filter(p => p.status === 'completed' && p.review_note?.includes('PayPal'))
      
      const newNotified = new Set(notifiedIdsRef.current)
      let needsNotice = false
      let noticeMessage = ''

      for (const p of pendingList) {
        if (!newNotified.has(p.id)) {
          newNotified.add(p.id)
          needsNotice = true
          noticeMessage = 'New pending credit pack purchase waiting for approval!'
          break
        }
      }

      if (!needsNotice) {
        for (const p of completedPayPalList) {
          if (!newNotified.has(p.id)) {
            newNotified.add(p.id)
            needsNotice = true
            noticeMessage = 'Instant PayPal credit pack sold!'
            break
          }
        }
      }

      if (needsNotice && voiceAlertOn && 'speechSynthesis' in window) {
        try {
          const utterance = new SpeechSynthesisUtterance(noticeMessage)
          utterance.lang = 'en-PH'
          window.speechSynthesis.speak(utterance)
        } catch {}
      }

      notifiedIdsRef.current = newNotified
      localStorage.setItem('budgetGuard_notified_purchases', JSON.stringify([...newNotified].slice(-200)))
    }
    catch(e) { setError(e.message); setPayments([]); setLoaded(false) } finally { setBusy(false) }
  }

  useEffect(() => {
    setSelected(null); setPayments([]); setLoaded(false)
    if (user?.isPaymentAdmin === true) {
      load()
      const interval = setInterval(() => {
        if (user?.isPaymentAdmin === true) load()
      }, 15000)
      return () => clearInterval(interval)
    }
  }, [user?.id, user?.isPaymentAdmin])

  const pendingCount = payments.filter(p => p.status === 'pending').length

  async function quickApprove(p) {
    if (!window.confirm(`Approve ₱${Number(p.amount).toFixed(2)} payment for ${p.full_name || p.email}?`)) return
    setBusy(true); setError('')
    try {
      await api(`/api/admin/payments/${p.id}`, {
        ...(user?.isPaymentAdmin === true ? {} : {key}),
        method: 'PATCH',
        body: JSON.stringify({ status: 'approved', note: 'Quick approved by admin', verified: true })
      })
  return <div className={`${embedded ? "bg-shopping-panel" : "bg-help-shell"} bg-payment`}>
    {!embedded && <HelpLink to="/">← Back to BudgetGuard</HelpLink>}
    
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div>
        <h1>Admin Payments</h1>
        <p>Owner only. Check your GoTyme transaction history yourself. The app cannot verify a bank transfer automatically.</p>
      </div>
      
      {/* Admin Notification Controls: Voice Alert Toggle & Red Bell Badge */}
      <div className="flex items-center gap-2 relative">
        <button
          type="button"
          onClick={toggleVoice}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${voiceAlertOn ? 'bg-accent text-white border-accent' : 'bg-panel text-accent border-edge hover:bg-edge/20'}`}
          aria-label="Toggle voice alert"
        >
          Voice Alert: {voiceAlertOn ? 'ON' : 'OFF'}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPendingDropdown(v => !v)}
            className="relative rounded-lg bg-panel border border-edge text-accent-bright w-[38px] h-[38px] inline-flex items-center justify-center shrink-0 hover:bg-edge/20"
            aria-label="Pending notifications bell"
            aria-expanded={showPendingDropdown}
          >
            🔔
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[10px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center shadow-md animate-pulse">
                {pendingCount > 99 ? '99+' : pendingCount}
              </span>
            )}
          </button>

          {/* Pending Purchases Dropdown */}
          {showPendingDropdown && (
            <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-panel border border-edge rounded-xl shadow-2xl p-3 z-50 text-left">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-edge">
                <h3 className="text-sm font-bold m-0">Pending Credit Packs ({pendingCount})</h3>
                <button type="button" className="text-xs text-soft hover:text-ink" onClick={() => setShowPendingDropdown(false)}>Close</button>
              </div>
              {pendingCount === 0 ? (
                <p className="text-sm text-soft py-4 text-center">No pending purchases waiting for approval.</p>
              ) : (
                <ul className="space-y-2.5 list-none p-0 m-0">
                  {payments.filter(p => p.status === 'pending').map(p => (
                    <li key={p.id} className="p-2.5 rounded-lg bg-edge/10 border border-edge/30 text-xs">
                      <div className="flex justify-between font-bold mb-1">
                        <span>{p.full_name || p.email}</span>
                        <span className="text-accent">₱{Number(p.amount).toFixed(2)}</span>
                      </div>
                      <p className="text-soft mb-1 m-0">Pack: {packLabel(p.plan)} · Ref: <strong>{p.reference}</strong></p>
                      <p className="text-soft mb-2 m-0">Date: {date(p.created_at)}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="bg-primary-button text-[11px] py-1 px-2.5"
                          disabled={busy}
                          onClick={() => { setShowPendingDropdown(false); quickApprove(p) }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="bg-secondary-button text-[11px] py-1 px-2.5"
                          onClick={() => { setShowPendingDropdown(false); setSelected(p); setVerified(false); setNote('') }}
                        >
                          Review
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
      await load()
    } catch(e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function toggleVoice() {
    const next = !voiceAlertOn
    setVoiceAlertOn(next)
    if (next && 'speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance('Voice alerts enabled')
        u.lang = 'en-PH'
        window.speechSynthesis.speak(u)
      } catch {}
    }
  }
      setNotice(`Instant PayPal payment captured! +${Number(result.payment?.credits_granted || 250).toLocaleString('en-PH')} credits added successfully.`)
      load()
    }} />}
        <button className="bg-primary-button" disabled={busy} type="submit">{busy ? 'Submitting…' : `I have paid ${PESO(amount)} (${pack.credits.toLocaleString('en-PH')} Credits)`}</button>
      </form>
      <p className="text-soft">{pack.credits.toLocaleString('en-PH')} credits (no expiration) are added to your account after the owner verifies your bank transfer. Never share a PIN, OTP or password. Questions: jdabblogger@gmail.com.</p>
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
  const [payPack, setPayPack] = useState(null)
  async function load() {
    setBusy(true); setError('')
    try { const data = await api('/api/subscription'); setPayments(data.payments); onUser(data.user); setReady(true); return data }
    catch(e) { setError(e.message); setReady(false); return null }
    finally { setBusy(false) }
  }
  useEffect(() => { load() }, [])
  const pending = payments.find(p => p.status === 'pending')
  useEffect(() => {
    if (!requestedPlan || !ready) return
    if (!pending) {
      setPayError('')
      setPayPack(CREDIT_PACKS[requestedPlan] ? requestedPlan : 'negosyo')
    }
    onRequestHandled?.()
  }, [requestedPlan, ready])
  async function submit(input) {
    setBusy(true); setPayError(''); setNotice('')
    try {
      await api('/api/subscription', {method:'POST', body:JSON.stringify(input)})
      setPayPack(null)
      const pack = CREDIT_PACKS[input.plan]
      setNotice(`Payment submitted. ${pack.credits.toLocaleString('en-PH')} credits from ${pack.label} will be added after the owner confirms it.`)
      await load()
    } catch(e) { setPayError(e.message) } finally { setBusy(false) }
  }
  const credits = Math.max(0, Number(user?.credits) || 0)
  const unlimited = user?.unlimitedCredits === true
  return <section className="bg-shopping-panel bg-payment" aria-label="Buy Credits">
    <p className="bg-payment-kicker">PAY-AS-YOU-GO · NO SUBSCRIPTIONS</p><h2>Buy Credits</h2>
    <p className="bg-payment-status">
      <strong>Balance: {unlimited ? 'Unlimited Credits' : `${credits.toLocaleString('en-PH')} ${credits === 1 ? 'credit' : 'credits'}`}</strong> · No Expiration.{' '}
      {unlimited || credits > 0 ? 'All Pro & Store features are unlocked!' : 'Manual Cart Entry is always FREE! Top up credits to use AI Voice, AI Scan, and save new History/Store records.'}
    </p>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {pending && <p className="bg-payment-status">Your {PESO(pending.amount)} payment for {packLabel(pending.plan)} is waiting for confirmation. Do not send another payment.</p>}
    <div className="bg-aff-card" aria-label="Credit rates">
      <h3>How credits work</h3>
      <p>Manual Item Entry &amp; Barcode Lookup: <strong>0 credits (Always FREE)</strong></p>
      <p>AI Voice Command (Isang Utos or 15s batch in Tuloy-tuloy): <strong>1 credit</strong></p>
      <p>AI Receipt / Price Tag Scan: <strong>2 credits</strong></p>
      <p>Save Purchase History: <strong>1 credit</strong> (<strong>0 credits</strong> if AI was already used in that session)</p>
      <p>Save Purchase History, Spending Analytics, My Store &amp; Reseller Selling Prices unlock automatically whenever you have credits!</p>
    </div>
    <ul className="bg-plan-list">{PACK_LIST.map(pack => {
      const creditBreakdown = pack.bonusCredits > 0
        ? `${pack.baseCredits.toLocaleString('en-PH')} Base + ${pack.bonusCredits.toLocaleString('en-PH')} Bonus Credits`
        : `${pack.credits.toLocaleString('en-PH')} Credits`
      return <li key={pack.id} className={`bg-plan-card ${pack.badge ? 'is-featured' : ''}`} data-current={Boolean(pack.badge)} aria-label={pack.label}>
        {pack.badge && <p className="bg-pack-badge">{pack.badge}</p>}
        <div className="bg-plan-head"><h3>{pack.label}</h3><p className="bg-plan-price">{PESO(pack.price)} <span>/ {pack.perCredit}</span></p></div>
        <p className="bg-pack-credits"><strong>{pack.credits.toLocaleString('en-PH')} Credits</strong> <span>({creditBreakdown})</span></p>
        <div className="bg-pack-pills"><span>No Expiration</span><span>Unlocks All Pro &amp; Store Features</span></div>
        <p className="text-soft">{pack.idealFor}</p>
        <button type="button" className="bg-primary-button" disabled={!ready || busy || !!pending} onClick={() => { setPayError(''); setNotice(''); setPayPack(pack.id) }}>
          Buy {pack.label} · {PESO(pack.price)}
        </button>
      </li>
    })}</ul>
    <p className="text-soft">You top up manually each time; nothing is deducted automatically. Credits never expire and carry over across every top-up. <HelpLink to="/guide">Read the BudgetGuard guide</HelpLink>.</p>
    <button className="bg-secondary-button" onClick={load} disabled={busy}>{busy ? 'Checking payment status…' : 'Refresh payment status'}</button>
    <h3>Top-up history</h3>{payments.length === 0 ? <p>No top-up requests yet.</p> : <ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {packLabel(p.plan)} · ₱{Number(p.amount).toFixed(2)}{Number(p.credits_granted) > 0 ? ` (+${Number(p.credits_granted).toLocaleString('en-PH')} credits)` : ''}</strong><p>Reference: {p.reference}</p><p>Submitted: {date(p.created_at)}</p>{p.pro_until && <p>Legacy access until: {date(p.pro_until)}</p>}{p.review_note && <p>Review note: {p.review_note}</p>}</li>)}</ul>}
    <p><HelpLink to="/refunds">Payments & Refunds</HelpLink> · <HelpLink to="/privacy">Privacy Policy</HelpLink></p>
    {payPack && <PayDialog packId={payPack} busy={busy} error={payError} onClose={() => setPayPack(null)} onSubmit={submit} />}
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
    const pack = CREDIT_PACKS[selected.plan]
    const grantText = pack ? `${pack.credits.toLocaleString('en-PH')} credits (${pack.label})` : packLabel(selected.plan)
    if (!window.confirm(`${status === 'approved' ? `Approve this verified ₱${Number(selected.amount).toFixed(2)} payment and grant ${grantText}` : 'Reject this payment request'}?`)) return
    setBusy(true); setError('')
    try { await api(`/api/admin/payments/${selected.id}`, {...(user?.isPaymentAdmin === true ? {} : {key}),method:'PATCH',body:JSON.stringify({status,note,verified})}); setSelected(null); setVerified(false); setNote(''); await load() }
    catch(e) {setError(e.message)} finally {setBusy(false)}
  }
  return <div className={`${embedded ? "bg-shopping-panel" : "bg-help-shell"} bg-payment`}>{!embedded && <HelpLink to="/">← Back to BudgetGuard</HelpLink>}<h1>Admin Payments</h1><p>Owner only. Check your GoTyme transaction history yourself. The app cannot verify a bank transfer automatically.</p>
    {user?.isPaymentAdmin === true ? <><p>Signed in as payment administrator: {user.email}</p><button type="button" disabled={busy} className="bg-primary-button" onClick={load}>{busy ? "Loading…" : "Refresh payment requests"}</button></> : <><form onSubmit={load}><label className="bg-field">Payment admin key<input type="password" value={key} onChange={e=>{setKey(e.target.value);setLoaded(false);setPayments([]);setSelected(null)}} required minLength={32} autoComplete="off" /></label><button disabled={busy} className="bg-primary-button">{busy?'Loading…':'Load payment requests'}</button></form>
    <p>The key is kept only in this page’s memory. Close the page after reviewing; do not share it with customers.</p>{loaded && <button className="bg-secondary-button" onClick={()=>{setKey('');setPayments([]);setLoaded(false);setSelected(null)}}>Lock review page</button>}</>}
    {user?.isPaymentAdmin === true && <div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Admin area"><button role="tab" aria-selected={adminTab==='payments'} onClick={()=>setAdminTab('payments')}>Top-Ups</button><button role="tab" aria-selected={adminTab==='affiliates'} onClick={()=>setAdminTab('affiliates')}>Affiliates & Payouts</button></div>}
    {adminTab === 'affiliates' && user?.isPaymentAdmin === true ? <AffiliateAdmin /> : <>
    {loaded && summary && <div className="bg-admin-revenue" aria-label="Revenue and AI cost summary">
      <div><span>Total Approved Revenue</span><strong>{MONEY(summary.approvedRevenue)}</strong></div>
      <div><span>Total AI Scans / Voice Commands</span><strong>{Number(summary.aiActions).toLocaleString()}</strong></div>
      <div><span>Estimated Gemini API Cost</span><strong>{MONEY(summary.estimatedAiCost)}</strong><small>₱0.015 per completed AI action</small></div>
      <div><span>Estimated Net Profit</span><strong>{MONEY(summary.estimatedNet)}</strong></div>
    </div>}
    {error && <p role="alert">{error}</p>}
    {selected && <section className="bg-help-section" aria-label="Review selected payment"><h2>Review {selected.reference}</h2><p>{selected.email} · {packLabel(selected.plan)} · ₱{Number(selected.amount).toFixed(2)} · Payment date {String(selected.paid_on).slice(0,10)}</p>
    <label className="bg-verify"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)} /> I checked the bank record, amount, date and reference; this is not an already-used payment.</label>
    <label className="bg-field">Review note<input maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="Required for rejection" /></label>
    <button disabled={!verified||busy} className="bg-primary-button" onClick={()=>review('approved')}>Approve ₱{Number(selected.amount).toFixed(2)} {packLabel(selected.plan)}</button><button disabled={!verified||busy||!note.trim()} className="bg-secondary-button" onClick={()=>review('rejected')}>Reject payment</button><button className="bg-secondary-button" onClick={()=>setSelected(null)}>Cancel review</button></section>}
    {loaded && <><h2>Recent requests (up to 100)</h2><p>Pending requests appear first. Refresh to see new submissions.</p>{payments.length===0&&<p>No payment requests yet.</p>}<ul className="bg-payment-history">{payments.map(p=><li key={p.id}><strong>{p.status.toUpperCase()} · {packLabel(p.plan)} · ₱{Number(p.amount).toFixed(2)}{Number(p.credits_granted) > 0 ? ` (+${Number(p.credits_granted).toLocaleString('en-PH')} credits)` : ''}</strong><p>{p.full_name} · {p.email}</p><p>Reference: {p.reference}</p><p>Payment date: {String(p.paid_on).slice(0,10)}</p>{p.pro_until&&<p>Legacy access until: {date(p.pro_until)}</p>}{p.status==='pending'&&<button disabled={busy} className="bg-secondary-button" onClick={()=>{setSelected(p);setVerified(false);setNote('')}}>Review {p.reference}</button>}</li>)}</ul></>}
    </>}
  </div>
}
