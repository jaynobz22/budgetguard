import { useEffect, useRef, useState } from 'react'
import { smartAiApi, blobBase64 } from '../lib/smartAi'
import { playDetectBeep } from '../utils/feedbackSound'
import SmartAIUpgradeModal from './SmartAIUpgradeModal'

export default function SmartAIScanner({ allowed, unlimitedCredits = false, canStore, reseller, onUpgrade, onCartItems, onStoreSaved, onUsage }) {
  const [destination, setDestination] = useState('cart')
  const [open, setOpen] = useState(false)
  const [upgrade, setUpgrade] = useState(false)
  const [starting, setStarting] = useState(false)
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const video = useRef(null), stream = useRef(null), timer = useRef(null), previous = useRef(null), steady = useRef(0)
  const running = useRef(false), sending = useRef(false), cooldown = useRef(0)

  const stop = () => {
    running.current = false; sending.current = false; setActive(false); setStarting(false); setBusy(false)
    clearInterval(timer.current); stream.current?.getTracks().forEach(track => track.stop()); stream.current = null
    if (video.current) video.current.srcObject = null
    previous.current = null; steady.current = 0
  }
  useEffect(() => stop, [])

  const capture = async () => {
    const element = video.current
    if (!element || sending.current || Date.now() < cooldown.current || !element.videoWidth) return
    sending.current = true; setBusy(true); setError(''); setNotice('Reading item and price…')
    try {
      const scale = Math.min(1, 512 / Math.max(element.videoWidth, element.videoHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(element.videoWidth * scale)); canvas.height = Math.max(1, Math.round(element.videoHeight * scale))
      canvas.getContext('2d').drawImage(element, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
      if (!blob) throw new Error('Could not capture this frame. Try again.')
      const imageBase64 = await blobBase64(blob)
      const result = await smartAiApi('/api/ai/scan', { requestId: crypto.randomUUID(), destination, mimeType: 'image/jpeg', imageBase64,
        cashMarkup: reseller?.cashMarkup ?? 20, creditExtra: reseller?.creditExtra ?? 5 })
      if (result.saved) {
        playDetectBeep('success'); setNotice(result.message)
        if (result.item) onCartItems?.([result.item])
        if (destination === 'store') onStoreSaved?.()
      } else { setNotice(''); setError(result.message || 'No clear item and price. Nothing was saved.') }
      onUsage?.()
      cooldown.current = Date.now() + 4000
    } catch (e) {
      setNotice(''); setError(e.message)
      if (e.upgrade) { stop(); setUpgrade(true) } else cooldown.current = Date.now() + 4000
    } finally { sending.current = false; setBusy(false) }
  }

  const sample = () => {
    const element = video.current
    if (!running.current || sending.current || Date.now() < cooldown.current || !element?.videoWidth) return
    const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(element, 0, 0, 32, 32)
    const pixels = context.getImageData(0, 0, 32, 32).data
    const gray = new Uint8Array(1024)
    for (let i = 0; i < 1024; i++) gray[i] = Math.round(pixels[i * 4] * .299 + pixels[i * 4 + 1] * .587 + pixels[i * 4 + 2] * .114)
    if (previous.current) {
      let difference = 0
      for (let i = 0; i < 1024; i++) difference += Math.abs(gray[i] - previous.current[i])
      difference /= 1024
      steady.current = difference < 7 ? steady.current + 1 : 0
    }
    previous.current = gray
    if (steady.current >= 3) { steady.current = 0; capture() }
  }

  const start = async () => {
    if (!allowed) { setUpgrade(true); return }
    if (!navigator.onLine) { setError('AI Camera needs internet. The regular barcode scanner and Manual Add still work offline.'); return }
    setError(''); setNotice(''); setStarting(true)
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (!video.current) return stop()
      video.current.srcObject = stream.current; await video.current.play()
      running.current = true; setActive(true); setStarting(false)
      timer.current = setInterval(sample, 700)
    } catch { stop(); setError('Camera unavailable. Check permission, or use the regular barcode scanner and Manual Add.') }
  }
  const openCamera = () => {
    if (!allowed) { setUpgrade(true); return }
    setError(''); setNotice(''); setOpen(true)
  }

  return <section className="bg-ai-panel" aria-label="SMART AI Camera">
    <div className="bg-ai-heading"><div><p className="bg-ai-kicker">{unlimitedCredits ? 'SMART AI · UNLI CREDITS' : 'SMART AI · 2 CREDITS / SCAN'}</p><h2>AI Camera Auto-Scanner</h2></div><span>512px</span></div>
    <p>Hold the grocery item and its price tag steady. A clear result is saved automatically, with a beep and 4-second duplicate cooldown.</p>
    {canStore && <div className="bg-subtabs bg-subtabs-2" role="group" aria-label="AI scan destination">
      <button type="button" aria-pressed={destination === 'cart'} onClick={() => setDestination('cart')}>Grocery Cart</button>
      <button type="button" aria-pressed={destination === 'store'} onClick={() => setDestination('store')}>My Store Stock</button>
    </div>}
    {error && !open && <p role="alert">{error}</p>}
    <button type="button" className="bg-primary-button" onClick={openCamera}>{allowed ? 'Open AI Camera' : 'Try SMART AI Camera'}</button>
    {open && <div className="bg-ai-camera-backdrop">
      <section className="bg-ai-camera" role="dialog" aria-modal="true" aria-label="AI Camera Auto-Scanner">
        <button type="button" className="bg-pay-close" aria-label="Close AI camera" onClick={() => { stop(); setOpen(false) }}>×</button>
        <h2>AI Camera · {destination === 'store' ? 'My Store Stock' : 'Grocery Cart'}</h2>
        <video ref={video} muted playsInline aria-label="Camera preview" />
        {!active && <button type="button" className="bg-primary-button" disabled={starting} onClick={start}>{starting ? 'Starting camera…' : 'Start camera'}</button>}
        {active && <p role="status" className={!busy && notice ? 'bg-ai-success' : ''}>{busy ? 'Reading with SMART AI…' : notice || 'Hold one item and its price tag steady — automatic capture is on.'}</p>}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="bg-secondary-button" onClick={() => { stop(); setOpen(false) }}>Close camera</button>
      </section>
    </div>}
    <SmartAIUpgradeModal open={upgrade} onClose={() => setUpgrade(false)} onUpgrade={onUpgrade} />
  </section>
}
