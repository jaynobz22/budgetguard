import VoiceMode from './VoiceMode'
import { SINGLE_COMMAND_MS, shouldStopVoice } from '../lib/voice-session.mjs'
import { useState, useEffect, useRef } from 'react'
import { parseSpeechBatch } from '../utils/parseSpeech'
import { isBuddySpeaking, playDetectBeep } from '../utils/feedbackSound'
import OfflineHelp, { useOnlineStatus } from './OfflineHelp'
import BuddyReply, { BuddyVoiceToggle, useBuddy } from './BuddyReply'
import { UNCLEAR_AFTER_MS, cartVoiceReply, currencySymbol, unclearReply } from '../lib/buddyReply.mjs'

function savedSymbol() {
  try { return currencySymbol(JSON.parse(localStorage.getItem('budgetGuard') || '{}')?.currency) } catch { return currencySymbol() }
}

export default function VoiceInput({ onAddItem, onUndo, allowed = false, onUpgrade }) {
  const [mode, setMode] = useState('single')
  const sessionRef = useRef(null)
  const finish = () => { wantedRef.current = false; clearTimeout(timerRef.current); clearTimeout(unclearRef.current); clearTimeout(sessionRef.current); recognitionRef.current?.abort(); setListening(false) }
  const online = useOnlineStatus()
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [orderMode, setOrderMode] = useState('qtyPrice') // 'qtyPrice' | 'priceQty'
  const [lang, setLang] = useState('en-PH')
  const [showUpgrade, setShowUpgrade] = useState(false)

  // Language options based on current mode
  const LANG_GROUPS = {
    taglish: ['en-PH', 'fil-PH'],
    english: ['en-GB', 'en-CA', 'en-AU'],
  }
  const languageMode = lang.startsWith('fil') || lang === 'en-PH' ? 'taglish' : 'english'
  const availableLangs = LANG_GROUPS[languageMode]

  const [error, setError] = useState('')
  const recognitionRef = useRef(null)
  const wantedRef = useRef(false)
  const timerRef = useRef(null)
  const pendingRef = useRef('')
  const unclearRef = useRef(null)
  const [reply, say] = useBuddy()
  // An unfinished phrase gets a few seconds to be completed; after that the buddy asks for it again.
  const askAgain = () => {
    clearTimeout(unclearRef.current)
    const heard = pendingRef.current
    if (!heard) return
    pendingRef.current = ''
    setError('')
    if (mode === 'single') finish()
    say(unclearReply(heard))
  }
  const armUnclear = () => { clearTimeout(unclearRef.current); unclearRef.current = setTimeout(askAgain, UNCLEAR_AFTER_MS) }
  const callbacksRef = useRef({ onAddItem, onUndo })
  callbacksRef.current = { onAddItem, onUndo }

  const stopListening = () => {
    const unfinished = pendingRef.current
    if (wantedRef.current && !unfinished) playDetectBeep('stop')
    wantedRef.current = false
    clearTimeout(timerRef.current)
    clearTimeout(sessionRef.current)
    clearTimeout(unclearRef.current)
    recognitionRef.current?.stop()
    setListening(false)
    pendingRef.current = ''
    if (unfinished) {
      say(unclearReply(unfinished))
      setError('Incomplete item not added. Say the item, quantity and price together, or use Manual Add.')
    }
  }

  useEffect(() => {
    const onHidden = () => { if (document.hidden) stopListening() }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      wantedRef.current = false
      clearTimeout(timerRef.current)
    clearTimeout(sessionRef.current)
      clearTimeout(unclearRef.current)
      const recognition = recognitionRef.current
      if (recognition) {
        recognition.onresult = recognition.onend = recognition.onerror = null
        recognition.abort()
      }
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [])

  useEffect(() => {
    if (!online && wantedRef.current) {
      stopListening()
      setError('Connection lost. Voice has stopped. Use Manual Add, then tap Mic again when online.')
    }
  }, [online])

  const startListening = () => {
    if (wantedRef.current) return
    if (!allowed) { setShowUpgrade(true); return }
    if (!navigator.onLine) {
      setError('Voice needs internet in this version. Use Manual Add while offline. Open the phone speech setup guide below for more help.')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) { setError('Voice recognition is not supported in this browser. Use Manual Add.'); return }
    wantedRef.current = true
    pendingRef.current = ''
    playDetectBeep('start')
    setListening(true)
    setTranscript('')
    setError('')
    const begin = () => {
      if (!wantedRef.current) return
      const recognition = new Recognition()
      recognitionRef.current = recognition
      recognition.lang = lang
      recognition.continuous = true
      recognition.interimResults = true
      const handled = new Set()
      recognition.onresult = event => {
        if (recognitionRef.current !== recognition || !wantedRef.current) return
        if (pendingRef.current) armUnclear() // still talking: keep waiting
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (!wantedRef.current) break
          const result = event.results[i]
          const spoken = result[0].transcript
          setTranscript(spoken)
          if (!result.isFinal || handled.has(i)) continue
          handled.add(i)
          if (isBuddySpeaking()) continue // the mic heard the buddy's own answer
          const batch = parseSpeechBatch(`${pendingRef.current} ${spoken}`, orderMode)
          pendingRef.current = batch.pending
          setError(batch.pending ? 'Waiting for a complete item, quantity and price…' : '')
          let removed = true
          for (const parsed of batch.actions) {
            if (parsed.action === 'undo') removed = callbacksRef.current.onUndo?.() !== false
            else callbacksRef.current.onAddItem?.(parsed.item, parsed.qty, parsed.unitPrice, parsed.unit)
          }
          if (shouldStopVoice(mode, batch.actions.length > 0)) { pendingRef.current = ''; finish() }
          // The buddy answers with a pop-up and its own beep once the items are in the cart
          say(cartVoiceReply(batch.actions, { symbol: savedSymbol(), removed }))
          if (wantedRef.current && batch.pending) armUnclear()
          else clearTimeout(unclearRef.current)
          if (!wantedRef.current) break
        }
      }
      recognition.onerror = event => {
        if (!wantedRef.current || event.error === 'no-speech') return
        wantedRef.current = false
        clearTimeout(sessionRef.current)
        clearTimeout(unclearRef.current)
        pendingRef.current = ''
        setListening(false)
        setError(event.error === 'network'
          ? 'Speech service could not connect. Use Manual Add or reconnect, then tap Mic again.'
          : 'Microphone or speech service stopped. Check permission and connection, then tap Mic again.')
      }
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return
        if (wantedRef.current) timerRef.current = setTimeout(begin, 250)
        else setListening(false)
      }
      try { recognition.start() }
      catch {
        wantedRef.current = false
        setListening(false)
        setError('Could not start the microphone. Try again or use Manual Add.')
      }
    }
    begin()
    if (mode === 'single' && wantedRef.current) sessionRef.current = setTimeout(() => { const heard = pendingRef.current; pendingRef.current = ''; finish(); say(unclearReply(heard)) }, SINGLE_COMMAND_MS)
  }

  const closeUpgrade = () => setShowUpgrade(false)

  const upgradeCard = (
    <div className="bg-panel rounded-2xl border border-edge shadow-sm p-3 min-w-0 mt-2">
      <h3 className="text-xs font-semibold text-accent-bright mb-1.5">Voice needs Pro or Premium</h3>
      <p className="text-xs text-soft mb-3">Voice recording of item, price and quantity is not in the Free plan. It is included in Pro and Premium.</p>
      <button
        onClick={() => { onUpgrade?.(); closeUpgrade() }}
        className="w-full bg-accent text-on-accent py-2 rounded-lg text-xs font-semibold min-h-[40px]"
      >
        Get Pro · ₱150/month
      </button>
      <button onClick={closeUpgrade} className="mt-2 text-xs text-accent-bright underline">Close</button>
    </div>
  )

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* Order-mode segmented toggle (Item · Qty · Price | Item · Price · Qty) */}
      <div className="grid grid-cols-2 gap-1 bg-inset p-1 rounded-xl min-w-0">
        <button
          disabled={listening} onClick={() => setOrderMode('qtyPrice')}
          className={`px-2 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] truncate ${
            orderMode === 'qtyPrice' ? 'bg-accent text-on-accent' : 'text-accent-bright'
          }`}
        >
          Item · Qty · Price
        </button>
        <button
          disabled={listening} onClick={() => setOrderMode('priceQty')}
          className={`px-2 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] truncate ${
            orderMode === 'priceQty' ? 'bg-accent text-on-accent' : 'text-accent-bright'
          }`}
        >
          Item · Price · Qty
        </button>
      </div>

      {/* Compact locale pills */}
      <div className="flex flex-wrap gap-1 min-w-0">
        {availableLangs.map((l) => (
          <button
            key={l}
            disabled={listening} onClick={() => setLang(l)}
            className={`px-2 py-1 rounded-lg text-xs font-semibold border ${
              lang === l
                ? 'bg-accent text-on-accent border-accent'
                : 'bg-panel text-accent-bright border-edge'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {/* Big round mic: breathes when ready, ripples while recording */}
      <div className="bg-mic-wrap">
        <button
          type="button"
          className={`bg-mic ${listening ? 'is-recording' : 'is-ready'}`}
          aria-pressed={listening}
          aria-label={listening ? 'Stop Recording' : 'Mic'}
          onClick={listening ? stopListening : startListening}
        >
          <span className="bg-mic-ring" aria-hidden="true" />
          <span className="bg-mic-ring bg-mic-ring-late" aria-hidden="true" />
          <span className="bg-mic-core">
            {listening ? (
              <svg viewBox="0 0 24 24" width="60" height="60" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" />
              </svg>
            )}
          </span>
        </button>
        <p className="bg-mic-label" aria-live="polite">{listening ? 'Listening… tap to stop' : 'Tap the mic to speak'}</p>
      </div>

      <VoiceMode mode={mode} onChange={setMode} disabled={listening} />
      <BuddyVoiceToggle />

      {/* Transcript */}
      {transcript && (
        <div className="bg-inset rounded-lg px-3 py-2 text-sm text-center min-w-0">
          <span className="font-mono break-words min-w-0">{transcript}</span>
        </div>
      )}

      <details className="bg-voice-help">
        <summary>Voice tips & offline help</summary>
      <p className="text-xs text-soft">Tap the Mic and wait for the beep, then say your item, quantity and price. Isang Utos stops after one understood command; tap again for the next command. Tuloy-tuloy keeps listening until you tap Stop. “Gets Ko Boss!” with a rising beep means the item is in your cart; “Paki-ulit Boss” with two low beeps means say it again. Use “tapos” or “next” between items. In Isang Utos, unclear speech or no command stops the mic and asks you to try again. Review every entry.</p>
      <p className="text-xs text-soft">Voice creates text for your cart; this app does not save an audio recording. Leaving Cart or hiding the page stops the mic.</p>
      <OfflineHelp />
      </details>
      {error && <p role="status" className="text-xs text-accent-bright">{error}</p>}
      {showUpgrade && upgradeCard}
      <BuddyReply reply={reply} />
    </div>
  )
}
