import { useEffect, useRef, useState } from 'react'
import { HelpLink } from './HelpPages'
import { AffiliateAdmin } from './AffiliatePanel'
import { CREDIT_PACKS } from '../../payments/rules.mjs'
import { CRYPTO_ELIGIBLE_PACKS, CRYPTO_NETWORKS, REDOTPAY_REFERRAL_URL, REDOTPAY_REFERRAL_CODE } from '../../payments/crypto.mjs'
import { useLocale } from '../lib/LocaleContext'

async function api(path, { key, ...options } = {}) {
  const token = key || localStorage.getItem('budgetGuard_token') || ''
  const res = await fetch(path, {
    ...options,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}

function date(value) {
  return value
    ? new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' })
    : '—'
}

const PESO = value => `₱${Number(value || 0).toLocaleString('en-PH')}`
const MONEY = value => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const formatCredits = value => (Number(value) || 0).toLocaleString('en-PH')
const paypalPrice = pack => Number(pack.paypalPrice)
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
const PACK_LIST = Object.values(CREDIT_PACKS)
function paymentAmount(payment) {
  const amount = Number(payment?.charged_amount ?? payment?.amount) || 0
  const currency = payment?.currency || 'PHP'
  if (currency === 'USDT') return `${amount.toFixed(2)} USDT`
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}
const LEGACY_LABELS = { pro: 'Pro (Legacy)', premium: 'Premium (Legacy)', smart_ai: 'SMART AI (Legacy)' }
const packLabel = id => CREDIT_PACKS[id]?.label || LEGACY_LABELS[id] || 'Credit Pack'
function cryptoPayment(reference) {
  const match = typeof reference === 'string' && reference.match(/^crypto-(trc20|solana):([a-zA-Z0-9]+)$/)
  if (!match) return null
  const [, network, hash] = match
  return {
    network: network === 'trc20' ? 'USDT TRC20' : 'USDT Solana',
    explorer: network === 'trc20'
      ? `https://tronscan.org/#/transaction/${hash}`
      : `https://explorer.solana.com/tx/${hash}`,
  }
}

function PayDialog({ packId, initialTab = 'qr', busy, error, onClose, onSubmit, onPayPalSuccess, onCryptoSuccess }) {
  const { country, checkoutAvailable, formatCurrency, t } = useLocale()
  const [tab, setTab] = useState(initialTab)
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(today())
  const [ppConfig, setPpConfig] = useState(null)
  const [paypalPricing, setPaypalPricing] = useState(null)
  const [ppLoading, setPpLoading] = useState(false)
  const [ppError, setPpError] = useState('')
  const [cryptoNetwork, setCryptoNetwork] = useState('trc20')
  const [cryptoQuote, setCryptoQuote] = useState(null)
  const [cryptoHash, setCryptoHash] = useState('')
  const [cryptoLoading, setCryptoLoading] = useState(false)
  const [cryptoSubmitting, setCryptoSubmitting] = useState(false)
  const [cryptoError, setCryptoError] = useState('')
  const [cryptoRefresh, setCryptoRefresh] = useState(0)
  const [copiedAddress, setCopiedAddress] = useState(false)
  const pack = CREDIT_PACKS[packId] || CREDIT_PACKS.starter
  const cryptoEligible = CRYPTO_ELIGIBLE_PACKS.includes(pack.id)
  const qrEligible = country === 'PH'
  const paypalCurrency = country === 'PH' ? 'PHP' : 'USD'
  const formatPaypalAmount = amount => new Intl.NumberFormat(document.documentElement.lang || 'en', {
    style: 'currency',
    currency: paypalCurrency,
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0)
  const paypalQuote = country === 'PH'
    ? { amount: paypalPrice(pack), currency: 'PHP', localEstimate: paypalPrice(pack) }
    : paypalPricing?.prices?.[pack.id]

  useEffect(() => {
    if (!qrEligible && tab === 'qr') setTab('paypal')
  }, [qrEligible, tab])

  useEffect(() => {
    if (tab !== 'paypal' || country === 'PH') {
      setPaypalPricing(null)
      return
    }
    let cancelled = false
    setPpError('')
    api(`/api/paypal/pricing?country=${encodeURIComponent(country)}`)
      .then(data => { if (!cancelled) setPaypalPricing(data) })
      .catch(error => { if (!cancelled) setPpError(error.message) })
    return () => { cancelled = true }
  }, [tab, country])

  function renderPayPalButton() {
    const container = document.getElementById('paypal-button-container')
    if (!container || !window.paypal) return
    container.innerHTML = ''
    try {
      window.paypal.Buttons({
        createOrder: async () => {
          const result = await api('/api/paypal/create-order', {
            method: 'POST',
            body: JSON.stringify({ pack: pack.id, country }),
          })
          return result.id
        },
        onApprove: async data => {
          setPpLoading(true)
          try {
            const result = await api('/api/paypal/capture-order', {
              method: 'POST',
              body: JSON.stringify({ orderId: data.orderID, pack: pack.id, country }),
            })
            onPayPalSuccess(result)
          } catch (e) {
            setPpError(e.message)
          } finally {
            setPpLoading(false)
          }
        },
        onError: error => setPpError(`PayPal checkout error: ${error?.message || 'Please try again.'}`),
      }).render('#paypal-button-container')
    } catch (error) {
      setPpError(`Could not render PayPal buttons: ${error.message}`)
    }
  }

  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  useEffect(() => {
    if (tab !== 'paypal') return
    if (ppConfig) {
      if (!ppConfig.clientId) return
      const existing = document.getElementById('paypal-sdk-script')
      if (existing?.dataset.currency === paypalCurrency && window.paypal) {
        const frame = requestAnimationFrame(renderPayPalButton)
        return () => cancelAnimationFrame(frame)
      }
      if (existing) existing.remove()
      window.paypal = undefined
      setPpLoading(true)
      const script = document.createElement('script')
      script.id = 'paypal-sdk-script'
      script.dataset.currency = paypalCurrency
      script.src = `https://www.paypal.com/sdk/js?client-id=${ppConfig.clientId}&currency=${paypalCurrency}`
      script.async = true
      script.onload = () => { requestAnimationFrame(renderPayPalButton); setPpLoading(false) }
      script.onerror = () => { setPpError('Could not load PayPal checkout. Please try again.'); setPpLoading(false) }
      document.body.appendChild(script)
      return () => {
        script.onload = null
        script.onerror = null
      }
    }

    let cancelled = false
    setPpLoading(true)
    api('/api/paypal/config')
      .then(data => { if (!cancelled) setPpConfig(data) })
      .catch(error => { if (!cancelled) setPpError(error.message) })
      .finally(() => { if (!cancelled) setPpLoading(false) })
    return () => {
      cancelled = true
    }
  }, [tab, ppConfig, paypalCurrency])

  useEffect(() => {
    if (tab !== 'crypto' || !cryptoEligible) return
    let cancelled = false
    setCryptoLoading(true)
    setCryptoError('')
    setCryptoQuote(null)
    api('/api/crypto/quote', {
      method: 'POST',
      body: JSON.stringify({ pack: pack.id, network: cryptoNetwork, country }),
    })
      .then(data => {
        if (!cancelled) setCryptoQuote(data)
      })
      .catch(error => {
        if (!cancelled) setCryptoError(error.message)
      })
      .finally(() => {
        if (!cancelled) setCryptoLoading(false)
      })
    return () => { cancelled = true }
  }, [tab, pack.id, cryptoNetwork, cryptoRefresh, country])

  async function submitCrypto(event) {
    event.preventDefault()
    if (!cryptoQuote || cryptoSubmitting) return
    setCryptoSubmitting(true)
    setCryptoError('')
    try {
      const result = await api('/api/crypto/verify', {
        method: 'POST',
        body: JSON.stringify({ quoteId: cryptoQuote.quoteId, txHash: cryptoHash, country }),
      })
      onCryptoSuccess(result)
    } catch (error) {
      setCryptoError(error.message)
    } finally {
      setCryptoSubmitting(false)
    }
  }

  async function copyCryptoAddress() {
    try {
      await navigator.clipboard.writeText(cryptoQuote.address)
      setCopiedAddress(true)
    } catch {
      setCryptoError('Could not copy the address. Select it and copy it manually.')
    }
  }

  return (
    <div className="bg-pay-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <div className="bg-pay-dialog bg-payment" role="dialog" aria-modal="true" aria-labelledby="bg-pay-title" style={{ maxWidth: '520px' }}>
        <button type="button" className="bg-pay-close" onClick={onClose} aria-label="Close payment">×</button>
        <h2 id="bg-pay-title">{t('Buy')} {pack.label}</h2>
        <div className={`bg-subtabs ${cryptoEligible ? 'bg-subtabs-grid' : 'bg-subtabs-2'} bg-pay-methods`} role="tablist" aria-label="Payment options">
          {qrEligible && <button type="button" role="tab" aria-selected={tab === 'qr'} onClick={() => setTab('qr')}>
            {t('QR Payment')} <span>{formatCurrency(pack.price)} · {t('Manual')}</span>
          </button>}
          {checkoutAvailable && <button type="button" role="tab" aria-selected={tab === 'paypal'} onClick={() => setTab('paypal')}>
            {t('PayPal / Card')} <span>{paypalQuote ? `${formatPaypalAmount(paypalQuote.amount)} · ${t('Instant')}` : t('Loading price…')}</span>
          </button>}
          {cryptoEligible && checkoutAvailable && (
            <button type="button" role="tab" aria-selected={tab === 'crypto'} onClick={() => setTab('crypto')}>
              {t('Crypto')} <span>USDT · TRC20 / Solana</span>
            </button>
          )}
        </div>
        {!checkoutAvailable ? (
          <p role="status" className="text-soft">{t('No checkout is available for this country.')}</p>
        ) : tab === 'paypal' ? (
          <>
            <p className="bg-payment-price">{paypalQuote ? formatPaypalAmount(paypalQuote.amount) : t('Loading price…')} <span>{formatCredits(pack.credits)} {t('Credits')} · {t('Instant Automatic Top-Up')}</span></p>
            {country === 'PH'
              ? <p className="text-sm font-semibold text-accent mb-3">{t('PayPal processing fee')}: {formatCurrency(paypalPrice(pack) - pack.price)}. {t('Credits are added instantly after successful payment.')}</p>
              : <p className="text-sm font-semibold text-accent mb-3">{t('Charged in USD; local estimate')}: {paypalQuote ? formatCurrency(paypalQuote.localEstimate) : '—'}{paypalPricing?.rateUpdatedAt ? ` · ${t('FX updated')} ${new Date(paypalPricing.rateUpdatedAt).toLocaleDateString()}` : ''}. {t('International PayPal fee gross-up uses 4.40% + US$0.30; actual conversion or account fees may differ.')}</p>}
            <p className="text-soft mb-4">Pay securely with PayPal balance, Visa, Mastercard, or local GCash/Maya debit &amp; credit cards. Credits will be added instantly upon payment success.</p>
            {ppLoading && <p className="text-soft">Loading PayPal Secure Checkout…</p>}
            {ppError && <p role="alert" className="mb-3">{ppError}</p>}
            <div id="paypal-button-container" className="bg-paypal-checkout" />
          </>
        ) : tab === 'crypto' ? (
          <>
            <p className="bg-payment-price">USDT <span>{formatCredits(pack.credits)} Credits · Owner approval after verification</span></p>
            <div className="bg-subtabs bg-subtabs-2 bg-crypto-networks" role="tablist" aria-label="USDT network">
              <button type="button" role="tab" aria-selected={cryptoNetwork === 'trc20'} onClick={() => { setCryptoNetwork('trc20'); setCryptoHash(''); setCopiedAddress(false) }}>TRC20</button>
              <button type="button" role="tab" aria-selected={cryptoNetwork === 'solana'} onClick={() => { setCryptoNetwork('solana'); setCryptoHash(''); setCopiedAddress(false) }}>Solana</button>
            </div>
            {cryptoLoading && <p className="text-soft">Getting latest USD/PHP rate…</p>}
            {cryptoQuote && (
              <>
                <p className="bg-crypto-amount">{Number(cryptoQuote.amountUsdt).toFixed(2)} USDT</p>
                <p className="text-soft">Latest USD/PHP rate: $1 ≈ {MONEY(cryptoQuote.phpPerUsdt)} (updated {new Date(cryptoQuote.rateUpdatedAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}) · Quote expires {new Date(cryptoQuote.expiresAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })}.</p>
                <p className="text-soft">The quote treats 1 USDT as approximately $1. Your wallet charges network gas separately (TRX for TRC20 or SOL for Solana); send the full quoted USDT amount without subtracting that fee. The confirmed amount received must be worth at least {PESO(cryptoQuote.minimumReceivedPhp)} at the locked rate. After on-chain verification, the request waits for owner approval before credits are added.</p>
                <img src={cryptoQuote.qr} width="220" height="220" alt={`${CRYPTO_NETWORKS[cryptoNetwork].label} RedotPay deposit QR`} className="bg-payment-qr bg-crypto-qr" />
                <label className="bg-field">RedotPay receive address · {cryptoNetwork === 'trc20' ? 'TRC20 network' : 'Solana network'}
                  <input value={cryptoQuote.address} readOnly onFocus={event => event.target.select()} />
                </label>
                <button type="button" className="bg-secondary-button" onClick={copyCryptoAddress}>{copiedAddress ? 'Address copied' : 'Copy receive address'}</button>
                <ol className="bg-pay-steps">
                  <li>Send exactly the quoted USDT amount using only the selected network. Sending another token or network can permanently lose funds.</li>
                  <li>After the transfer is finalized, paste its transaction hash/signature below. The system checks it automatically; credits are added after the owner approves the verified request.</li>
                </ol>
                <form onSubmit={submitCrypto}>
                  <label className="bg-field">{cryptoNetwork === 'trc20' ? 'TRON transaction ID' : 'Solana transaction signature'}
                    <input value={cryptoHash} onChange={event => setCryptoHash(event.target.value.trim())} minLength={64} maxLength={90} required autoComplete="off" />
                  </label>
                  <button className="bg-primary-button" disabled={cryptoSubmitting || cryptoLoading} type="submit">
                    {cryptoSubmitting ? 'Verifying on-chain…' : 'Verify transfer and request approval'}
                  </button>
                </form>
              </>
            )}
            {cryptoError && <p role="alert" className="bg-crypto-error">{cryptoError}</p>}
            {!cryptoLoading && <button type="button" className="bg-secondary-button" onClick={() => setCryptoRefresh(value => value + 1)}>Refresh USD/PHP quote</button>}
            <details className="bg-crypto-referral">
              <summary>Wala pang crypto wallet? RedotPay account suggestion</summary>
              <img src="/redotpay-referral-qr.png" width="132" height="132" alt="RedotPay referral QR code" />
              <p>Referral code: <strong>{REDOTPAY_REFERRAL_CODE}</strong></p>
              <a href={REDOTPAY_REFERRAL_URL} target="_blank" rel="noreferrer">Register with RedotPay referral</a>
            </details>
          </>
        ) : (
          <>
            <p className="bg-payment-price">{formatCurrency(pack.price)} <span>{formatCredits(pack.credits)} {t('Credits')} · {t('No Expiration')}</span></p>
            <p className="text-sm font-semibold text-accent mb-2">Walang dagdag na fee. Manual approval pagkatapos ma-verify ang payment.</p>
            <img src="/gotyme-payment.jpeg" width="458" height="437" alt="BudgetGuard GoTyme InstaPay payment QR" className="bg-payment-qr" />
            <a href="/gotyme-payment.jpeg" download="BudgetGuard-payment-QR.jpeg" className="bg-primary-button bg-qr-download">Download QR</a>
            <ol className="bg-pay-steps">
              <li>Scan this QR with GCash, Maya or your bank app. Or download it, then use your app’s “Scan QR” screen.</li>
              <li>Check the recipient your app shows, then send exactly {formatCurrency(pack.price)}.</li>
              <li>Type the reference number of your payment below and submit.</li>
            </ol>
            <form onSubmit={event => {
              event.preventDefault()
              onSubmit({ plan: pack.id, pack: pack.id, reference, paidOn, country })
            }}>
              <label className="bg-field">Payment reference number
                <input value={reference} onChange={event => setReference(event.target.value)} minLength={6} maxLength={80} required autoComplete="off" />
              </label>
              <label className="bg-field">Payment date
                <input type="date" value={paidOn} onChange={event => setPaidOn(event.target.value)} max={today()} required />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="bg-primary-button" disabled={busy} type="submit">
                {busy ? t('Submitting…') : `${t('I have paid')} ${formatCurrency(pack.price)} (${formatCredits(pack.credits)} ${t('Credits')})`}
              </button>
            </form>
            <p className="text-soft mt-3">{formatCredits(pack.credits)} credits (no expiration) are added after the owner verifies your bank transfer. Never share a PIN, OTP or password.</p>
          </>
        )}
      </div>
    </div>
  )
}

export default function SubscriptionPanel({ user, onUser, requestedPlan, onRequestHandled }) {
  const { country, checkoutAvailable, formatCurrency, t } = useLocale()
  const [payments, setPayments] = useState([])
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [payError, setPayError] = useState('')
  const [notice, setNotice] = useState('')
  const [payPack, setPayPack] = useState(null)
  const [payMethod, setPayMethod] = useState('qr')
  const [countryPricing, setCountryPricing] = useState(null)
  const [countryPricingError, setCountryPricingError] = useState('')

  useEffect(() => {
    if (country === 'PH' || !checkoutAvailable) {
      setCountryPricing(null)
      setCountryPricingError('')
      return
    }
    let cancelled = false
    setCountryPricing(null)
    setCountryPricingError('')
    api(`/api/paypal/pricing?country=${encodeURIComponent(country)}`)
      .then(data => { if (!cancelled) setCountryPricing(data) })
      .catch(error => { if (!cancelled) setCountryPricingError(error.message) })
    return () => { cancelled = true }
  }, [country, checkoutAvailable])

  async function load() {
    setBusy(true)
    setError('')
    try {
      const data = await api('/api/subscription')
      setPayments(Array.isArray(data.payments) ? data.payments : [])
      if (data.user) onUser(data.user)
      setReady(true)
      return data
    } catch (e) {
      setError(e.message)
      setReady(false)
      return null
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { load() }, [])

  const pending = payments.find(payment => payment.status === 'pending')
  useEffect(() => {
    if (!requestedPlan || !ready) return
    if (!pending) {
      setPayError('')
      setPayMethod(country === 'PH' ? 'qr' : 'paypal')
      setPayPack(CREDIT_PACKS[requestedPlan] ? requestedPlan : 'negosyo')
    }
    onRequestHandled?.()
  }, [requestedPlan, ready, country])

  async function submit(input) {
    setBusy(true)
    setPayError('')
    setNotice('')
    try {
      await api('/api/subscription', { method: 'POST', body: JSON.stringify(input) })
      setPayPack(null)
      const pack = CREDIT_PACKS[input.plan]
      if (pack) setNotice(`Payment submitted. ${formatCredits(pack.credits)} credits from ${pack.label} will be added after the owner confirms it.`)
      await load()
    } catch (e) {
      setPayError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const credits = Math.max(0, Number(user?.credits) || 0)
  const unlimited = user?.unlimitedCredits === true
  const packDisplayPrice = pack => country === 'PH'
    ? formatCurrency(pack.price)
    : countryPricing?.prices?.[pack.id]
      ? formatCurrency(countryPricing.prices[pack.id].localEstimate)
      : !checkoutAvailable || countryPricingError
        ? t('Unavailable')
        : t('Loading price…')
  const canStartPaypal = checkoutAvailable && (country === 'PH' || Boolean(countryPricing))
  return (
    <section className="bg-shopping-panel bg-payment" aria-label="Buy Credits">
      <p className="bg-payment-kicker">{t('PAY-AS-YOU-GO · NO SUBSCRIPTIONS')}</p>
      <h2>{t('Buy Credits')}</h2>
      <p className="bg-payment-status">
        <strong>Balance: {unlimited ? 'Unlimited Credits' : `${credits.toLocaleString('en-PH')} ${credits === 1 ? 'credit' : 'credits'}`}</strong> · No Expiration.{' '}
        {unlimited || credits > 0
          ? 'All Pro & Store features are unlocked!'
          : 'Manual Cart Entry is always FREE! Top up credits to use AI Voice, AI Scan, and save new History/Store records.'}
      </p>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!checkoutAvailable && <p role="status" className="bg-payment-status">{t('No checkout is available for this country.')}</p>}
      {countryPricingError && <p role="alert">{countryPricingError}</p>}
      {country !== 'PH' && checkoutAvailable && <p className="bg-payment-status">{t('PayPal is charged in USD. The amount shown in your selected currency is an estimate; your payment provider may display a different conversion.')}</p>}
      {pending && <p className="bg-payment-status">Your {paymentAmount(pending)} payment for {packLabel(pending.plan)} is waiting for confirmation. Do not send another payment.</p>}
      <div className="bg-aff-card" aria-label="Credit rates">
        <h3>How credits work</h3>
        <p>Manual Item Entry &amp; Barcode Lookup: <strong>0 credits (Always FREE)</strong></p>
        <p>AI Voice Command (Isang Utos or 15s batch in Tuloy-tuloy): <strong>1 credit</strong></p>
        <p>AI Receipt / Price Tag Scan: <strong>2 credits</strong></p>
        <p>Save Purchase History: <strong>1 credit</strong> (<strong>0 credits</strong> if AI was already used in that session)</p>
        <p>Save Purchase History, Spending Analytics, My Store &amp; Reseller Selling Prices unlock automatically whenever you have credits!</p>
      </div>
      <ul className="bg-plan-list">
        {PACK_LIST.map(pack => {
          const breakdown = pack.bonusCredits > 0
            ? `${formatCredits(pack.baseCredits)} Base + ${formatCredits(pack.bonusCredits)} Bonus Credits`
            : `${formatCredits(pack.credits)} Credits`
          return (
            <li key={pack.id} className={`bg-plan-card ${pack.badge ? 'is-featured' : ''}`} data-current={Boolean(pack.badge)} aria-label={pack.label}>
              {pack.badge && <p className="bg-pack-badge">{pack.badge}</p>}
              <div className="bg-plan-head"><h3>{pack.label}</h3><p className="bg-plan-price">{packDisplayPrice(pack)} <span>{country === 'PH' ? `/ ${pack.perCredit}` : t('estimated PayPal total')}</span></p></div>
              <p className="bg-pack-credits"><strong>{formatCredits(pack.credits)} Credits</strong> <span>({breakdown})</span></p>
              <div className="bg-pack-pills"><span>No Expiration</span><span>Unlocks All Pro &amp; Store Features</span></div>
              <p className="text-soft">{pack.idealFor}</p>
              <button type="button" className="bg-primary-button" disabled={!ready || busy || !!pending || !canStartPaypal} onClick={() => {
                setPayError('')
                setNotice('')
                setPayMethod(country === 'PH' ? 'qr' : 'paypal')
                setPayPack(pack.id)
              }}>
                {t('Buy')} {pack.label} · {packDisplayPrice(pack)}
              </button>
              {CRYPTO_ELIGIBLE_PACKS.includes(pack.id) && checkoutAvailable && (
                <button type="button" className="bg-secondary-button bg-crypto-plan-button" disabled={!ready || busy || !!pending} onClick={() => {
                  setPayError('')
                  setNotice('')
                  setPayMethod('crypto')
                  setPayPack(pack.id)
                }}>
                  Pay with USDT · TRC20 / Solana
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-soft">{t('You top up manually each time; nothing is deducted automatically. Credits never expire and carry over across every top-up.')} <HelpLink to="/guide">{t('Read the BudgetGuard guide')}</HelpLink>.</p>
      <button className="bg-secondary-button" onClick={load} disabled={busy}>{busy ? t('Checking payment status…') : t('Refresh payment status')}</button>
      <h3>{t('Top-up history')}</h3>
      {payments.length === 0 ? <p>{t('No top-up requests yet.')}</p> : (
        <ul className="bg-payment-history">
          {payments.map(payment => (
            <li key={payment.id}>
              <strong>{payment.status.toUpperCase()} · {packLabel(payment.plan)} · {paymentAmount(payment)}
                {Number(payment.credits_granted) > 0 ? ` (+${formatCredits(payment.credits_granted)} credits)` : ''}
              </strong>
              <p>Reference: {payment.reference}</p>
              <p>Submitted: {date(payment.created_at)}</p>
              {payment.pro_until && <p>Legacy access until: {date(payment.pro_until)}</p>}
              {payment.review_note && <p>Review note: {payment.review_note}</p>}
            </li>
          ))}
        </ul>
      )}
      <p><HelpLink to="/refunds">Payments &amp; Refunds</HelpLink> · <HelpLink to="/privacy">Privacy Policy</HelpLink></p>
      {payPack && (
        <PayDialog
          packId={payPack}
          initialTab={payMethod}
          busy={busy}
          error={payError}
          onClose={() => setPayPack(null)}
          onSubmit={submit}
          onPayPalSuccess={result => {
            setPayPack(null)
            setNotice(`Instant PayPal payment captured! +${formatCredits(result.payment?.credits_granted ?? 250)} credits added successfully.`)
            load()
          }}
          onCryptoSuccess={result => {
            setPayPack(null)
            setNotice(`Crypto transfer verified and sent for owner approval. ${formatCredits(result.creditsGranted)} credits will be added after approval.`)
            load()
          }}
        />
      )}
    </section>
  )
}

function readNotifiedIds() {
  try {
    const ids = JSON.parse(localStorage.getItem('budgetGuard_notified_purchases') || '[]')
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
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
  const [voiceAlertOn, setVoiceAlertOn] = useState(false)
  const [showPendingDropdown, setShowPendingDropdown] = useState(false)
  const notifiedIdsRef = useRef(new Set(readNotifiedIds()))
  const voiceAlertRef = useRef(voiceAlertOn)
  voiceAlertRef.current = voiceAlertOn

  async function load(event) {
    event?.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await api('/api/admin/payments', user?.isPaymentAdmin === true ? {} : { key })
      const nextPayments = Array.isArray(data.payments) ? data.payments : []
      setPayments(nextPayments)
      setSummary(data.summary || null)
      setLoaded(true)

      const candidates = [
        ...nextPayments.filter(payment => payment.status === 'pending'),
        ...nextPayments.filter(payment => payment.status === 'completed' && payment.review_note?.includes('PayPal')),
      ]
      const notified = new Set(notifiedIdsRef.current)
      const fresh = candidates.filter(payment => !notified.has(payment.id))
      for (const payment of fresh) notified.add(payment.id)
      if (fresh.length > 0) {
        const message = fresh[0].status === 'pending'
          ? 'New pending credit pack purchase waiting for approval!'
          : 'Instant PayPal credit pack sold!'
        if (voiceAlertRef.current && 'speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(message)
          utterance.lang = 'en-PH'
          window.speechSynthesis.speak(utterance)
        }
      }
      notifiedIdsRef.current = notified
      localStorage.setItem('budgetGuard_notified_purchases', JSON.stringify([...notified].slice(-200)))
    } catch (e) {
      setError(e.message)
      setPayments([])
      setLoaded(false)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    setSelected(null)
    setPayments([])
    setLoaded(false)
    if (user?.isPaymentAdmin !== true) return
    load()
    const interval = setInterval(() => load(), 15000)
    return () => clearInterval(interval)
  }, [user?.id, user?.isPaymentAdmin])

  const pendingPayments = payments.filter(payment => payment.status === 'pending')
  const pendingCount = pendingPayments.length

  async function quickApprove(payment) {
    if (!window.confirm(`Approve ${paymentAmount(payment)} payment for ${payment.full_name || payment.email}?`)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/admin/payments/${payment.id}`, {
        ...(user?.isPaymentAdmin === true ? {} : { key }),
        method: 'PATCH',
        body: JSON.stringify({ status: 'approved', note: 'Quick approved by admin', verified: true }),
      })
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function review(status) {
    if (!verified || busy || !selected) return
    const pack = CREDIT_PACKS[selected.plan]
    const grantText = pack ? `${formatCredits(pack.credits)} credits (${pack.label})` : packLabel(selected.plan)
    const confirmation = status === 'approved'
      ? `Approve this verified ${paymentAmount(selected)} payment and grant ${grantText}?`
      : 'Reject this payment request?'
    if (!window.confirm(confirmation)) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/admin/payments/${selected.id}`, {
        ...(user?.isPaymentAdmin === true ? {} : { key }),
        method: 'PATCH',
        body: JSON.stringify({ status, note, verified }),
      })
      setSelected(null)
      setVerified(false)
      setNote('')
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function toggleVoice() {
    const next = !voiceAlertOn
    setVoiceAlertOn(next)
    if (next && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance('Voice alerts enabled')
      utterance.lang = 'en-PH'
      window.speechSynthesis.speak(utterance)
    }
  }

  return (
    <div className={`${embedded ? 'bg-shopping-panel' : 'bg-help-shell'} bg-payment`}>
      {!embedded && <HelpLink to="/">← Back to BudgetGuard</HelpLink>}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h1>Admin Payments</h1>
          <p>Owner only. Check your GoTyme transaction history yourself. The app cannot verify a bank transfer automatically.</p>
        </div>
        <div className="flex items-center gap-2 relative">
          <button type="button" onClick={toggleVoice} className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${voiceAlertOn ? 'bg-accent text-white border-accent' : 'bg-panel text-accent border-edge hover:bg-edge/20'}`}>
            Voice Alert: {voiceAlertOn ? 'ON' : 'OFF'}
          </button>
          <div className="relative">
            <button type="button" onClick={() => setShowPendingDropdown(value => !value)} className="relative rounded-lg bg-panel border border-edge text-accent-bright w-[38px] h-[38px] inline-flex items-center justify-center shrink-0 hover:bg-edge/20" aria-label="Pending notifications bell" aria-expanded={showPendingDropdown}>
              🔔
              {pendingCount > 0 && <span className="absolute -top-1.5 -right-1.5 bg-red-600 text-white text-[10px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center shadow-md animate-pulse">{pendingCount > 99 ? '99+' : pendingCount}</span>}
            </button>
            {showPendingDropdown && (
              <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-panel border border-edge rounded-xl shadow-2xl p-3 z-50 text-left">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-edge">
                  <h3 className="text-sm font-bold m-0">Pending Credit Packs ({pendingCount})</h3>
                  <button type="button" className="text-xs text-soft hover:text-ink" onClick={() => setShowPendingDropdown(false)}>Close</button>
                </div>
                {pendingCount === 0 ? <p className="text-sm text-soft py-4 text-center">No pending purchases waiting for approval.</p> : (
                  <ul className="space-y-2.5 list-none p-0 m-0">
                    {pendingPayments.map(payment => (
                      <li key={payment.id} className="p-2.5 rounded-lg bg-edge/10 border border-edge/30 text-xs">
                        <div className="flex justify-between font-bold mb-1"><span>{payment.full_name || payment.email}</span><span className="text-accent">{paymentAmount(payment)}</span></div>
                        <p className="text-soft mb-1 m-0">Pack: {packLabel(payment.plan)} · {cryptoPayment(payment.reference)?.network || 'Ref'}: <strong>{payment.reference}</strong></p>
                        {cryptoPayment(payment.reference) && <a href={cryptoPayment(payment.reference).explorer} target="_blank" rel="noreferrer">Check on chain ↗</a>}
                        <p className="text-soft mb-2 m-0">Date: {date(payment.created_at)}</p>
                        <div className="flex gap-2">
                          {cryptoPayment(payment.reference)
                            ? <button type="button" className="bg-secondary-button text-[11px] py-1 px-2.5" onClick={() => { setShowPendingDropdown(false); setSelected(payment); setVerified(false); setNote('') }}>Review crypto</button>
                            : <button type="button" className="bg-primary-button text-[11px] py-1 px-2.5" disabled={busy} onClick={() => { setShowPendingDropdown(false); quickApprove(payment) }}>Approve</button>}
                          {!cryptoPayment(payment.reference) && <button type="button" className="bg-secondary-button text-[11px] py-1 px-2.5" onClick={() => { setShowPendingDropdown(false); setSelected(payment); setVerified(false); setNote('') }}>Review</button>}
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

      {user?.isPaymentAdmin === true ? (
        <>
          <p>Signed in as payment administrator: {user.email}</p>
          <button type="button" disabled={busy} className="bg-primary-button" onClick={load}>{busy ? 'Loading…' : 'Refresh payment requests'}</button>
          <div className="bg-subtabs bg-subtabs-2" role="tablist" aria-label="Admin area">
            <button role="tab" aria-selected={adminTab === 'payments'} onClick={() => setAdminTab('payments')}>Top-Ups</button>
            <button role="tab" aria-selected={adminTab === 'affiliates'} onClick={() => setAdminTab('affiliates')}>Affiliates &amp; Payouts</button>
          </div>
        </>
      ) : (
        <>
          <form onSubmit={load}>
            <label className="bg-field">Payment admin key
              <input type="password" value={key} onChange={event => { setKey(event.target.value); setLoaded(false); setPayments([]); setSelected(null) }} required minLength={32} autoComplete="off" />
            </label>
            <button disabled={busy} className="bg-primary-button">{busy ? 'Loading…' : 'Load payment requests'}</button>
          </form>
          <p>The key is kept only in this page’s memory. Close the page after reviewing; do not share it with customers.</p>
          {loaded && <button className="bg-secondary-button" onClick={() => { setKey(''); setPayments([]); setLoaded(false); setSelected(null) }}>Lock review page</button>}
        </>
      )}

      {error && <p role="alert">{error}</p>}
      {user?.isPaymentAdmin === true && adminTab === 'affiliates' ? <AffiliateAdmin /> : (
        <>
          {loaded && summary && (
            <div className="bg-admin-revenue" aria-label="Revenue and AI cost summary">
              <div><span>Total Approved Revenue</span><strong>{MONEY(summary.approvedRevenue)}</strong></div>
              <div><span>Total AI Scans / Voice Commands</span><strong>{Number(summary.aiActions || 0).toLocaleString()}</strong></div>
              <div><span>Estimated Gemini API Cost</span><strong>{MONEY(summary.estimatedAiCost)}</strong><small>₱0.015 per completed AI action</small></div>
              <div><span>Estimated Net Profit</span><strong>{MONEY(summary.estimatedNet)}</strong></div>
            </div>
          )}
          {selected && (
            <section className="bg-help-section" aria-label="Review selected payment">
              <h2>Review {selected.reference}</h2>
              <p>{selected.email} · {packLabel(selected.plan)} · {paymentAmount(selected)} · Payment date {String(selected.paid_on || '').slice(0, 10)}</p>
              {cryptoPayment(selected.reference) && <p>Crypto network: {cryptoPayment(selected.reference).network} · <a href={cryptoPayment(selected.reference).explorer} target="_blank" rel="noreferrer">Open transaction in explorer ↗</a></p>}
              <label className="bg-verify"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} /> {cryptoPayment(selected.reference) ? 'I checked the transaction, network, recipient, amount and that it has not already been credited.' : 'I checked the bank record, amount, date and reference; this is not an already-used payment.'}</label>
              <label className="bg-field">Review note<input maxLength={300} value={note} onChange={event => setNote(event.target.value)} placeholder="Required for rejection" /></label>
              <button disabled={!verified || busy} className="bg-primary-button" onClick={() => review('approved')}>Approve {paymentAmount(selected)} {packLabel(selected.plan)}</button>
              <button disabled={!verified || busy || !note.trim()} className="bg-secondary-button" onClick={() => review('rejected')}>Reject payment</button>
              <button className="bg-secondary-button" onClick={() => setSelected(null)}>Cancel review</button>
            </section>
          )}
          {loaded && (
            <>
              <h2>Recent requests (up to 100)</h2>
              <p>Pending requests appear first. Refresh to see new submissions.</p>
              {payments.length === 0 && <p>No payment requests yet.</p>}
              <ul className="bg-payment-history">
                {payments.map(payment => (
                  <li key={payment.id}>
                    <strong>{String(payment.status || '').toUpperCase()} · {packLabel(payment.plan)} · {paymentAmount(payment)}
                      {Number(payment.credits_granted) > 0 ? ` (+${formatCredits(payment.credits_granted)} credits)` : ''}
                    </strong>
                    <p>{payment.full_name} · {payment.email}</p>
                    <p>Reference: {payment.reference}</p>
                    <p>Payment date: {String(payment.paid_on || '').slice(0, 10)}</p>
                    {payment.pro_until && <p>Legacy access until: {date(payment.pro_until)}</p>}
                    {payment.status === 'pending' && <button disabled={busy} className="bg-secondary-button" onClick={() => { setSelected(payment); setVerified(false); setNote('') }}>Review {payment.reference}</button>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  )
}
