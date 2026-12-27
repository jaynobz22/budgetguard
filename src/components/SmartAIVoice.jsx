import VoiceMode from './VoiceMode'
import { SPEECH_PAUSE_MS, watchSpeechPause } from '../lib/voice-silence.mjs'
import { MAX_VOICE_COMMAND_MS } from '../lib/voice-session.mjs'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { smartAiApi, blobBase64 } from '../lib/smartAi'
import { playDetectBeep } from '../utils/feedbackSound'
import SmartAIUpgradeModal from './SmartAIUpgradeModal'
import BuddyReply, { BuddyVoiceToggle, useBuddy } from './BuddyReply'
import { aiVoiceReply, failReply, itemEditedReply, settingsSavedReply, stockAddedReply, unclearReply } from '../lib/buddyReply.mjs'

const peso = n => `₱${(Number(n) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const num = n => Number(n).toLocaleString('en-PH', { maximumFractionDigits: 3 })

async function storeApi(path, options = {}) {
  const token = localStorage.getItem('budgetGuard_token') || ''
  let res
  try {
    res = await fetch(path, { ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` } })
  } catch {
    throw new Error('No connection. Nothing was saved yet; try again when you are online.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.')
  return data
}

function settingsRows(settings = {}) {
  const rows = []
  if (settings.budget !== undefined) rows.push(['Budget Limit', peso(settings.budget)])
  if (settings.storeName !== undefined) rows.push(['Active Store', settings.storeName])
  if (settings.warningBuffer !== undefined) rows.push(['Warning Buffer', peso(settings.warningBuffer)])
  if (settings.resellerEnabled !== undefined) rows.push(['Reseller Mode', settings.resellerEnabled ? 'ON' : 'OFF'])
  if (settings.cashMarkup !== undefined) rows.push(['Cash Markup', `${num(settings.cashMarkup)}%`])
  if (settings.creditExtra !== undefined) rows.push(['Extra for Credit', `${num(settings.creditExtra)}%`])
  return rows
}

function itemEditRows(before = {}, after = {}, patch = {}) {
  const rows = []
  if (patch.name !== undefined) rows.push(['Item Name', `${before.name} → ${after.name}`])
  if (patch.unit !== undefined) rows.push(['Unit', `${before.unit} → ${after.unit}`])
  if (patch.cost !== undefined) rows.push(['Capital each', `${peso(before.cost)} → ${peso(after.cost)}`])
  if (patch.cashPrice !== undefined) rows.push(['Cash Price', `${peso(before.cashPrice)} → ${peso(after.cashPrice)}`])
  if (patch.creditPrice !== undefined) rows.push(['Utang Price', `${peso(before.creditPrice)} → ${peso(after.creditPrice)}`])
  if (patch.stock !== undefined) rows.push(['In Stock', `${num(before.stock)} → ${num(after.stock)} ${after.unit}`])
  if (patch.lowAt !== undefined) rows.push(['Low-Stock Alert', `${num(before.lowAt)} → ${num(after.lowAt)} ${after.unit}`])
  return rows
}

function ConfirmVoiceModal({ pending, busy, error, onConfirm, onCancel }) {
  const panel = useRef(null)
  useEffect(() => {
    if (!pending) return
    const previous = document.activeElement, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    const key = e => {
      if (e.key === 'Escape' && !busy) onCancel()
      if (e.key === 'Tab' && panel.current) {
        const nodes = [...panel.current.querySelectorAll('button')].filter(n => !n.disabled)
        if (!nodes.length) return
        if (e.shiftKey && (document.activeElement === nodes[0] || document.activeElement === panel.current)) { e.preventDefault(); nodes.at(-1)?.focus() }
        else if (!e.shiftKey && document.activeElement === nodes.at(-1)) { e.preventDefault(); nodes[0]?.focus() }
      }
    }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key); previous?.focus() }
  }, [pending, busy, onCancel])

  if (!pending || typeof document === 'undefined') return null
  const title = pending.action === 'shopping_settings'
    ? 'I-confirm ang Shopping Settings'
    : pending.action === 'store_stock_add'
      ? 'I-confirm ang Idadagdag na Stock'
      : `I-confirm ang Edit: ${pending.before?.name || 'Item'}`

  return createPortal(
    <div className="bg-pay-backdrop" onClick={e => { if (e.target === e.currentTarget && !busy) onCancel() }}>
      <section ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="bg-pay-dialog bg-payment">
        <button type="button" className="bg-pay-close" aria-label="Close confirmation" disabled={busy} onClick={onCancel}>×</button>
        <p className="bg-ai-kicker">SAFE CONFIRM</p>
        <h2>{title}</h2>
        <p>I-check muna bago i-save:</p>
        {pending.action === 'shopping_settings' && (
          <dl className="bg-confirm-list">
            {settingsRows(pending.settings).map(([label, val]) => (
              <div key={label} className="bg-confirm-row"><dt>{label}</dt><dd>{val}</dd></div>
            ))}
          </dl>
        )}
        {pending.action === 'store_stock_add' && (
          <>
            <ul className="bg-confirm-list">
              {(pending.items || []).map((it, idx) => (
                <li key={`${it.name}-${idx}`} className="bg-confirm-stock">
                  <strong>{it.name} · {num(it.qty)} {it.unit || 'pcs'}</strong>
                  <span>Puhunan: {peso(it.unitPrice)} · Cash: {peso(it.cashPrice)} · Utang: {peso(it.creditPrice)}</span>
                  <small>{it.existingStock !== null && it.existingStock !== undefined ? `May ${num(it.existingStock)} sa stock ngayon (idadagdag)` : 'Bagong item sa stock'}</small>
                </li>
              ))}
            </ul>
            <p className="text-soft">Gamit ang markup: +{num(pending.cashMarkup)}% cash / +{num((pending.cashMarkup || 0) + (pending.creditExtra || 0))}% utang.</p>
          </>
        )}
        {pending.action === 'store_item_edit' && (
          <dl className="bg-confirm-list">
            {itemEditRows(pending.before, pending.after, pending.patch).map(([label, val]) => (
              <div key={label} className="bg-confirm-row"><dt>{label}</dt><dd>{val}</dd></div>
            ))}
          </dl>
        )}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="bg-primary-button" disabled={busy} onClick={onConfirm}>{busy ? 'Sine-save…' : 'Confirm & Save'}</button>
        <button type="button" className="bg-secondary-button" disabled={busy} onClick={onCancel}>Cancel</button>
      </section>
    </div>,
    document.body,
  )
}

export default function SmartAIVoice({ allowed, unlimitedCredits = false, mode = 'cart', reseller, onUpgrade, onCartItems, onApplySettings, onStoreSaved, onUsage, onBeforeStart }) {
  const [voiceMode, setVoiceMode] = useState('single')
  const silence = useRef(null), pauseCleanup = useRef(null), stopping = useRef(false), finishRecognition = useRef(null)
  const [listening, setListening] = useState(false), [busy, setBusy] = useState(false), [elapsedSec, setElapsedSec] = useState(0)
  const [lang, setLang] = useState('fil-PH'), [transcript, setTranscript] = useState('')
  const [notice, setNotice] = useState(''), [error, setError] = useState(''), [upgrade, setUpgrade] = useState(false)
  const [pendingConfirm, setPendingConfirm] = useState(null), [confirmBusy, setConfirmBusy] = useState(false), [confirmError, setConfirmError] = useState('')
  const recorder = useRef(null), recognition = useRef(null), stream = useRef(null), chunks = useRef([]), audio = useRef(null)
  const [reply, say] = useBuddy()
  const requestId = useRef(''), words = useRef(''), wanted = useRef(false), timeout = useRef(null), tickTimer = useRef(null)

  const cleanup = () => {
    clearTimeout(silence.current); clearTimeout(timeout.current); clearInterval(tickTimer.current); pauseCleanup.current?.(); pauseCleanup.current = null; stopping.current = false; finishRecognition.current?.(); finishRecognition.current = null; stream.current?.getTracks().forEach(track => track.stop()); stream.current = null
    recognition.current?.abort(); recognition.current = null;
    const current = recorder.current
    if (current) { current.onstop = null; current.ondataavailable = null; if (current.state !== 'inactive') current.stop() }
    recorder.current = null; audio.current = null
    setListening(false); setElapsedSec(0); wanted.current = false
  }
  useEffect(() => {
    const hidden = () => { if (document.hidden && (wanted.current || stopping.current)) { cleanup(); setBusy(false); setError('AI voice stopped. No command was sent.') } }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); cleanup() }
  }, [])

  const submit = async () => {
    setBusy(true); setError(''); setNotice('Understanding your command…')
    try {
      const body = {
        requestId: requestId.current, mode, transcript: words.current.trim(),
        ...(reseller ? { cashMarkup: reseller.cashMarkup, creditExtra: reseller.creditExtra } : {}),
      }
      if (audio.current?.size > 0 && audio.current.size <= 1400000) {
        body.audioBase64 = await blobBase64(audio.current); body.audioMime = audio.current.type || 'audio/webm'
      }
      if (!body.audioBase64 && !body.transcript) { setNotice(''); setError('I did not hear a command. Nothing was saved.'); say(unclearReply('', '', mode)); return }
      const result = await smartAiApi('/api/ai/voice', body)
      onUsage?.()
      if (result.needsConfirmation) {
        setNotice(''); setError(''); setConfirmError('')
        setPendingConfirm(result)
        playDetectBeep('success')
        return
      }
      if (result.saved) {
        setNotice(result.message)
        if (result.items) onCartItems?.(result.items)
        if (mode === 'store') onStoreSaved?.()
      } else { setNotice(''); setError(result.message || 'Please clarify the command. Nothing was saved.') }
      say(aiVoiceReply(result, mode))
    } catch (e) {
      setNotice(''); setError(e.message); if (e.upgrade) setUpgrade(true); else say(failReply(e.message))
    } finally { setBusy(false); audio.current = null; cleanup() }
  }

  const confirmPending = async () => {
    if (!pendingConfirm || confirmBusy) return
    setConfirmBusy(true); setConfirmError('')
    try {
      if (pendingConfirm.action === 'shopping_settings') {
        onApplySettings?.(pendingConfirm.settings)
        const summary = settingsRows(pendingConfirm.settings).map(([k, v]) => `${k}: ${v}`).join(' · ')
        setPendingConfirm(null)
        setNotice(`Updated: ${summary}`)
        say(settingsSavedReply(summary))
      } else if (pendingConfirm.action === 'store_stock_add') {
        const items = (pendingConfirm.items || []).map(({ name, qty, unitPrice, unit }) => ({ name, qty, unitPrice, unit: unit || 'pcs' }))
        await storeApi('/api/store/stock', {
          method: 'POST',
          body: JSON.stringify({ id: pendingConfirm.requestId, items, cashMarkup: pendingConfirm.cashMarkup, creditExtra: pendingConfirm.creditExtra }),
        })
        const summary = items.map(it => `${num(it.qty)} ${it.unit} ${it.name}`).join(', ')
        setPendingConfirm(null)
        setNotice(`Added to stock: ${summary}`)
        onStoreSaved?.()
        say(stockAddedReply(summary))
      } else if (pendingConfirm.action === 'store_item_edit') {
        await storeApi(`/api/store/items/${pendingConfirm.itemId}`, {
          method: 'PATCH',
          body: JSON.stringify(pendingConfirm.after),
        })
        const summary = itemEditRows(pendingConfirm.before, pendingConfirm.after, pendingConfirm.patch).map(([k, v]) => `${k}: ${v}`).join(' · ')
        setPendingConfirm(null)
        setNotice(`${pendingConfirm.after.name} updated.`)
        onStoreSaved?.()
        say(itemEditedReply(summary || pendingConfirm.after.name))
      }
    } catch (e) {
      setConfirmError(e.message || 'Could not save changes. Please try again.')
    } finally {
      setConfirmBusy(false)
    }
  }

  const cancelPending = () => {
    if (confirmBusy) return
    setPendingConfirm(null)
    setConfirmError('')
    setNotice('Kinansela ang pagbabago. Walang na-save.')
  }

  const stop = async () => {
    if (!wanted.current || stopping.current) return
    stopping.current = true; wanted.current = false; setListening(false); setBusy(true)
    setNotice('Understanding your command…')
    clearTimeout(timeout.current); clearTimeout(silence.current); clearInterval(tickTimer.current)
    pauseCleanup.current?.(); pauseCleanup.current = null
    const currentRecognition = recognition.current
    if (currentRecognition) {
      // stop() may deliver its final transcript asynchronously before onend.
      await new Promise(resolve => {
        const timer = setTimeout(done, 600)
        function done() { clearTimeout(timer); finishRecognition.current = null; resolve() }
        finishRecognition.current = done
        try { currentRecognition.stop() } catch { done() }
      })
    }
    if (!stopping.current) return // cancelled by navigation or hiding the page
    recognition.current = null
    const current = recorder.current
    if (current && current.state !== 'inactive') current.stop()
    else submit()
  }

  const start = async () => {
    if (wanted.current || stopping.current || busy) return
    if (!allowed) { setUpgrade(true); return }
    if (onBeforeStart?.() === false) return
    if (!navigator.onLine) { setError('AI voice needs internet. Nothing was recorded.'); return }
    setError(''); setNotice(''); setTranscript(''); words.current = ''; chunks.current = []; audio.current = null
    requestId.current = crypto.randomUUID(); wanted.current = true
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      if (!wanted.current) { cleanup(); return }
      playDetectBeep('start'); setListening(true)
      if (voiceMode === 'single') pauseCleanup.current = watchSpeechPause(stream.current, stop)
      if (window.MediaRecorder) {
        const current = new MediaRecorder(stream.current); recorder.current = current
        current.ondataavailable = event => { if (event.data.size) chunks.current.push(event.data) }
        current.onstop = () => {
          audio.current = new Blob(chunks.current, { type: current.mimeType || 'audio/webm' })
          stream.current?.getTracks().forEach(track => track.stop()); stream.current = null
          submit()
        }
        current.start(500)
      }
      const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
      if (Recognition) {
        const current = new Recognition(); recognition.current = current
        current.lang = lang; current.continuous = true; current.interimResults = true
        current.onresult = event => {
          if (recognition.current !== current || (!wanted.current && !stopping.current)) return
          clearTimeout(silence.current)
          // Rebuild from indexed results, including the latest interim phrase;
          // repeated final events must not duplicate the command.
          const phrases = Array.from(event.results, result => result[0].transcript)
          words.current = phrases.join(' ').trim()
          setTranscript(words.current)
          if (wanted.current && voiceMode === 'single' && words.current) silence.current = setTimeout(stop, SPEECH_PAUSE_MS)
        }
        current.onend = () => {
          if (recognition.current !== current) return
          if (stopping.current) finishRecognition.current?.()
          else {
            recognition.current = null
            if (wanted.current && voiceMode === 'single' && words.current.trim()) stop()
          }
        }
        current.onerror = event => { if (event.error !== 'no-speech' && !recorder.current) setError('Speech transcription stopped. You can still try again.') }
        try { current.start() } catch { current.abort() }
      }
      if (!recorder.current && !Recognition) throw new Error('This browser supports neither AI audio nor speech transcription.')
      const startedAt = Date.now()
      setElapsedSec(0)
      clearInterval(tickTimer.current)
      tickTimer.current = setInterval(() => setElapsedSec(Math.min(15, Math.floor((Date.now() - startedAt) / 1000))), 250)
      timeout.current = setTimeout(stop, MAX_VOICE_COMMAND_MS)
    } catch (e) { cleanup(); setBusy(false); setError(e.message || 'Microphone unavailable. Check permission and try again.') }
  }

  return <section className={`bg-ai-voice ${mode === 'store' ? 'is-store' : ''}`} aria-label={mode === 'store' ? 'SMART AI Store Voice' : 'SMART AI Voice'}>
    <p className="bg-ai-kicker">{unlimitedCredits ? 'PATTERN-FREE AI VOICE · UNLI CREDITS · 15S MAX' : 'PATTERN-FREE AI VOICE · 1 CREDIT / COMMAND · 15S MAX'}</p>
    <div className="bg-store-langs" aria-label="AI voice language">
      {[['fil-PH', 'Taglish'], ['ceb-PH', 'Bisaya'], ['en-PH', 'English']].map(([code, label]) => <button key={code} type="button" disabled={listening || busy} aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>)}
    </div>
    <div className="bg-mic-wrap">
      <button type="button" className={`bg-mic ${listening ? 'is-recording' : 'is-ready'}`} disabled={busy} aria-pressed={listening} aria-label={listening ? 'Stop AI Recording' : 'AI Mic'} onClick={listening ? stop : start}>
        <span className="bg-mic-ring" aria-hidden="true" /><span className="bg-mic-ring bg-mic-ring-late" aria-hidden="true" />
        <span className="bg-mic-core">{listening
          ? <svg viewBox="0 0 24 24" width="60" height="60" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
          : <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" /></svg>}</span>
      </button>
      <p className="bg-mic-label" aria-live="polite">{busy ? 'Processing with SMART AI…' : listening ? (voiceMode === 'single' ? `Listening (${elapsedSec}s / 15s max)… pause to analyze` : `Listening (${elapsedSec}s / 15s max)… tap to stop & send`) : allowed ? (unlimitedCredits ? 'Tap AI Mic and speak naturally (Unli Credits)' : 'Tap AI Mic and speak naturally (1 credit)') : 'Out of credits — tap to top up (Manual Cart is free)'}</p>
    </div>
    <VoiceMode mode={voiceMode} onChange={setVoiceMode} disabled={listening || busy} />
    <BuddyVoiceToggle />
    {transcript && <p className="bg-store-heard">“{transcript}”</p>}
    {notice && <p className="bg-ai-success" role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    <details className="bg-voice-help"><summary>AI voice tips &amp; privacy</summary>
    <p className="text-xs text-soft">Say one or more items, quantities and prices in one breath (1 credit per command/batch, max 15 seconds per recording). Isang Utos automatically sends after ~1 second of silence; Tuloy-tuloy lets you speak multiple items in one batch up to 15 seconds. Settings and stock/price edits open a Confirm pop-up before saving. “Gets Ko Boss!” with a rising beep means it was saved; “Paki-ulit Boss” with two low beeps means nothing changed and you should say it again.</p></details>
    <ConfirmVoiceModal pending={pendingConfirm} busy={confirmBusy} error={confirmError} onConfirm={confirmPending} onCancel={cancelPending} />
    <BuddyReply reply={reply} />
    <SmartAIUpgradeModal open={upgrade} onClose={() => setUpgrade(false)} onUpgrade={onUpgrade} />
  </section>
}
