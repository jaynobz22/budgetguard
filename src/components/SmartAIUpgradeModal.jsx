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
      <button type="button" className="bg-pay-close" onClick={onClose} aria-label="Close top-up credits dialog">×</button>
      <p className="bg-ai-kicker">PAY-AS-YOU-GO CREDITS · NO EXPIRATION</p>
      <h2 id="bg-ai-upgrade-title">Top Up Credits to Continue</h2>
      <p className="bg-ai-price">From ₱100 <span>250 to 3,500 credits · Unlocks all Pro &amp; Store features</span></p>
      <ul>
        <li><strong>Manual Cart Entry is always FREE</strong> (0 credits), even when your balance is 0.</li>
        <li><strong>AI Voice Command:</strong> 1 credit per command/batch · <strong>AI Camera Scan:</strong> 2 credits.</li>
        <li><strong>Save Purchase History:</strong> 1 credit (or <strong>0 credits</strong> if you already used AI in this session).</li>
        <li><strong>Packs:</strong> Starter ₱100 (250) · Sulit ₱250 (750) · Negosyo ₱500 (1,650) · Pakyaw ₱1,000 (3,500).</li>
      </ul>
      <p>Your past Purchase History and My Store records stay viewable in read-only mode. Top up anytime—credits never expire!</p>
      <button type="button" className="bg-primary-button" onClick={() => { onClose(); onUpgrade?.('negosyo') }}>Buy Credits · Starting at ₱100</button>
      <button type="button" className="bg-secondary-button" onClick={onClose}>Continue with Free Manual Cart</button>
    </section>
  </div>
}

