import { useEffect, useState } from 'react'
import { trialStatus } from '../lib/trialNotice.mjs'

const seen = key => { try { return localStorage.getItem(key) === '1' } catch { return false } }
const remember = key => { try { localStorage.setItem(key, '1') } catch { /* private mode */ } }

export default function SmartAIBanner({ user, onUpgrade }) {
  const [, setTick] = useState(0)
  const status = trialStatus(user)
  useEffect(() => { setTick(n => n + 1) }, [user?.credits])
  if (status.level === 'none') return null
  if (status.level === 'unlimited') {
    return <aside className="bg-ai-banner" aria-label="Credit balance">
      <div>
        <strong>Unlimited Credits</strong>
        <span>Unli Credits · No Expiration · All Features Unlocked</span>
      </div>
    </aside>
  }
  const noticeKey = `bgCreditNotice:${status.level}:${status.key}`
  const showNotice = (status.level === 'warning' || status.level === 'ended') && !seen(noticeKey)
  const dismiss = () => { remember(noticeKey); setTick(n => n + 1) }

  if (status.level === 'ended') {
    if (!showNotice) return null
    return <aside className="bg-ai-banner is-ended" role="alert" aria-label="Out of credits">
      <div><strong>0 credits remaining</strong>
        <span>Manual Cart entry &amp; barcode lookup are always FREE! Top up credits to use AI Voice (1 credit), AI Scan (2 credits), or save new History &amp; Store records.</span></div>
      <div className="bg-ai-banner-actions">
        <button type="button" onClick={onUpgrade}>Buy Credits</button>
        <button type="button" className="bg-ai-banner-dismiss" onClick={dismiss}>Dismiss</button>
      </div>
    </aside>
  }

  const warning = status.level === 'warning'
  return <>
    <aside className={`bg-ai-banner ${warning ? 'is-warning' : ''}`} aria-label="Credit balance">
      <div>
        <strong>{warning ? 'Low credits remaining' : status.freeTaste ? 'SMART AI Free Taste' : 'Available Credits'}</strong>
        <span>{status.credits} {status.credits === 1 ? 'credit' : 'credits'} left · No Expiration · All Features Unlocked</span>
      </div>
      <button type="button" onClick={onUpgrade}>Buy Credits</button>
    </aside>
    {showNotice && <div className="bg-ai-trial-alert" role="alert">
      <p><strong>Low credits:</strong> {status.message}. Top up any Credit Pack (starting at ₱100 for 250 credits, no expiration) to keep AI Voice, Scan &amp; saving active.</p>
      <button type="button" onClick={dismiss}>Got it</button>
    </div>}
  </>
}

