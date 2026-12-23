import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import qrcode from '../vendor/qrcode.mjs'
import { referralCode } from '../../affiliates/rules.mjs'

export default function QuickShareQR({ user, onLogin }) {
  const [open, setOpen] = useState(false), [code, setCode] = useState(null), [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const panel = useRef(null)
  const ownCode = referralCode(user?.referralCode) || (code && user && code.userId === user.id ? code.value : null)
  useEffect(() => {
    setCode(null); setError('')
    if (!user || referralCode(user.referralCode)) return
    const controller = new AbortController()
    fetch('/api/affiliate', {signal: controller.signal, cache: 'no-store', headers: {authorization: `Bearer ${localStorage.getItem('budgetGuard_token') || ''}`}})
      .then(async res => { if (!res.ok) throw new Error(); const data = await res.json(); const value = referralCode(data.summary?.referral_code); if (!value) throw new Error(); if (!controller.signal.aborted) setCode({userId: user.id, value}) })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load your referral QR. Reconnect and try again.') })
    return () => controller.abort()
  }, [user?.id, user?.referralCode, retry])
  const image = useMemo(() => {
    if (!ownCode || !user) return null
    const qr = qrcode(0, 'M'); qr.addData(`https://budgetguard.cc/?ref=${encodeURIComponent(ownCode)}`); qr.make()
    return qr.createDataURL(8, 32)
  }, [ownCode, user?.id])
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; panel.current?.focus()
    const key = e => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'Tab') {
        const nodes = [...panel.current.querySelectorAll('button,a[href]')]
        if (e.shiftKey && (document.activeElement === nodes[0] || document.activeElement === panel.current)) { e.preventDefault(); nodes.at(-1)?.focus() }
        else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0]?.focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key); previous?.focus() }
  }, [open])
  return <>
    <button type="button" className="bg-primary-button bg-quick-share" onClick={() => setOpen(true)}>▦ Share My QR</button>
    {open && createPortal(<div className="bg-pay-backdrop"><section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Share My QR" className="bg-pay-dialog bg-payment bg-quick-dialog">
      <button type="button" className="bg-pay-close" aria-label="Close share QR" onClick={() => setOpen(false)}>×</button>
      <h2>Scan &amp; Join BudgetGuard</h2>
      {!user ? <><p>Login first to show your own referral QR. New here? Register to get your personal QR.</p><button type="button" className="bg-primary-button" onClick={() => {setOpen(false); onLogin?.()}}>Login to share my QR</button></> : image ? <>
        <p>Boss, scan mo ito para mag-register!</p>
        <img className="bg-aff-qr" src={image} width="300" height="300" alt="Your BudgetGuard sign-up QR" />
        <strong>{user.fullName}</strong><p>Registration through this QR uses your sponsor code.</p>
        <a className="bg-primary-button" href={image} download={`BudgetGuard-${ownCode}.gif`}>Download my QR</a>
      </> : error ? <><p role="alert">{error}</p><button className="bg-secondary-button" onClick={() => setRetry(n => n + 1)}>Retry QR</button></> : <p role="status">Loading your personal QR…</p>}
    </section></div>, document.body)}
  </>
}
