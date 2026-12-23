import { useEffect, useState } from 'react'
import { trialStatus } from '../lib/trialNotice.mjs'

const seen = key => { try { return localStorage.getItem(key) === '1' } catch { return false } }
const remember = key => { try { localStorage.setItem(key, '1') } catch { /* private mode */ } }

export default function SmartAIBanner({ user, onUpgrade }) {
  const [, setTick] = useState(0)
  useEffect(() => { const timer = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(timer) }, [])
  const status = trialStatus(user)
  if (status.level === 'none') return null
  const noticeKey = `bgTrialNotice:${status.level}:${status.key}`
  const showNotice = (status.level === 'warning' || status.level === 'ended') && !seen(noticeKey)
  const dismiss = () => { remember(noticeKey); setTick(n => n + 1) }

  if (status.level === 'ended') {
    if (!showNotice) return null
    return <aside className="bg-ai-banner is-ended" role="alert" aria-label="SMART AI Free Taste ended">
      <div><strong>Your SMART AI Free Taste has ended</strong>
        <span>{status.reason === 'uses' ? 'All 25 free AI uses are used up.' : 'The 3 free days are over.'} AI Camera and AI voice are now locked. Your cart and other features stay the same.</span></div>
      <div className="bg-ai-banner-actions">
        <button type="button" onClick={onUpgrade}>Upgrade Now</button>
        <button type="button" className="bg-ai-banner-dismiss" onClick={dismiss}>Dismiss</button>
      </div>
    </aside>
  }

  const warning = status.level === 'warning'
  return <>
    <aside className={`bg-ai-banner ${warning ? 'is-warning' : ''}`} aria-label="SMART AI Free Taste">
      <div><strong>{warning ? 'SMART AI Free Taste ending soon' : 'SMART AI Free Taste'}</strong><span>{status.time} · {status.uses}/25 AI uses remaining</span></div>
      <button type="button" onClick={onUpgrade}>Upgrade Now</button>
    </aside>
    {showNotice && <div className="bg-ai-trial-alert" role="alert">
      <p><strong>Almost over:</strong> {status.message}. Upgrade to SMART AI PLAN (₱2,990 for 1 year) to keep AI Camera and AI voice working.</p>
      <button type="button" onClick={dismiss}>Got it</button>
    </div>}
  </>
}
