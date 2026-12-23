import { useEffect } from 'react'

export default function SmartAIUpgradeModal({ open, onClose, onUpgrade }) {
  useEffect(() => {
    if (!open) return
    const key = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [open, onClose])
  if (!open) return null
  return <div className="bg-pay-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <section className="bg-pay-dialog bg-ai-upgrade" role="dialog" aria-modal="true" aria-labelledby="bg-ai-upgrade-title">
      <button type="button" className="bg-pay-close" onClick={onClose} aria-label="Close SMART AI upgrade">×</button>
      <p className="bg-ai-kicker">TOP TIER</p>
      <h2 id="bg-ai-upgrade-title">SMART AI PLAN</h2>
      <p className="bg-ai-price">₱2,990 <span>one-time payment for 1 year</span></p>
      <ul>
        <li>Hands-free AI camera reads the item and shelf price.</li>
        <li>Natural Taglish, Bisaya and English voice commands.</li>
        <li>All Free, Pro and Premium features, including My Store.</li>
        <li>Fair-use allowance of 100 AI actions per day.</li>
      </ul>
      <p>No monthly SMART AI subscription. The plan starts after the owner confirms your payment.</p>
      <button type="button" className="bg-primary-button" onClick={() => { onClose(); onUpgrade?.() }}>Upgrade Now · ₱2,990/year</button>
      <button type="button" className="bg-secondary-button" onClick={onClose}>Not now</button>
    </section>
  </div>
}
