import { useState } from 'react'
import { isProActive } from '../../payments/rules.mjs'
import { parseSpeech } from '../utils/parseSpeech'
import { playDetectBeep } from '../utils/feedbackSound'

export default function VoiceInput({ onAddItem, onUndo, plan = 'free', proUntil, onUpgrade }) {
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

  const startListening = () => {
    if (plan !== 'paid' || !isProActive(proUntil)) {
      setShowUpgrade(true)
      return
    }
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      alert('Web Speech API not supported in this browser')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new Recognition()
    recognition.lang = lang
    recognition.interimResults = false
    recognition.continuous = false

    setListening(true)
    setTranscript('')
    recognition.start()

    recognition.onresult = (event) => {
      const spoken = event.results[0][0].transcript
      setTranscript(spoken)
      const parsed = parseSpeech(spoken, orderMode)
      if (!parsed) return
      if (parsed.action === 'undo') {
        onUndo?.()
        playDetectBeep('success')
      } else if (parsed.action === 'add') {
        onAddItem?.(parsed.item, parsed.qty, parsed.unitPrice, parsed.unit)
        playDetectBeep('success')
      }
    }

    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
  }

  const closeUpgrade = () => setShowUpgrade(false)

  const upgradeCard = (
    <div className="bg-panel rounded-2xl border border-edge shadow-sm p-3 min-w-0 mt-2">
      <h3 className="text-xs font-semibold text-accent-bright mb-1.5">Upgrade to Pro (Paid)</h3>
      <p className="text-xs text-soft mb-3">Hindi pa available ang Voice-to-Cart sa free plan. Isa ito sa paid version.</p>
      <button
        onClick={() => { onUpgrade?.(); closeUpgrade() }}
        className="w-full bg-accent text-on-accent py-2 rounded-lg text-xs font-semibold min-h-[40px]"
      >
        Subscribe · ₱150/month
      </button>
      <button onClick={closeUpgrade} className="mt-2 text-xs text-accent-bright underline">Close</button>
    </div>
  )

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* Order-mode segmented toggle (Item · Qty · Price | Item · Price · Qty) */}
      <div className="grid grid-cols-2 gap-1 bg-inset p-1 rounded-xl min-w-0">
        <button
          onClick={() => setOrderMode('qtyPrice')}
          className={`px-2 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] truncate ${
            orderMode === 'qtyPrice' ? 'bg-accent text-on-accent' : 'text-accent-bright'
          }`}
        >
          Item · Qty · Price
        </button>
        <button
          onClick={() => setOrderMode('priceQty')}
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
            onClick={() => setLang(l)}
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

      {/* Side-by-side primary action buttons: Mic + Barcode Scan */}
      <div className="grid grid-cols-2 gap-2.5 min-w-0">
        <button
          className="min-h-[52px] rounded-xl bg-accent text-on-accent font-semibold"
          disabled={listening}
          onClick={startListening}
        >
          {listening ? '🔴 Listening' : '🎤 Mic'}
        </button>
        <button className="min-h-[52px] rounded-xl bg-panel border border-accent text-accent-bright font-semibold">
          📷 Barcode Scan
        </button>
      </div>

      {/* Transcript */}
      <div className="bg-inset rounded-lg px-3 py-2 text-sm flex items-center gap-2 min-w-0">
        {listening && <span className="text-accent-bright animate-pulse">🔴 Listening...</span>}
        {transcript && <span className="font-mono truncate">{transcript}</span>}
      </div>

      {showUpgrade && upgradeCard}
    </div>
  )
}
