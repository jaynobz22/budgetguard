import { useState } from 'react'
import { parseSpeech } from '../utils/parseSpeech'

export default function VoiceInput({ onAddItem, onUndo }) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [orderMode, setOrderMode] = useState('qtyPrice') // 'qtyPrice' | 'priceQty'
  const [lang, setLang] = useState('en-PH')

  // Language options based on current mode
  const LANG_GROUPS = {
    taglish: ['en-PH', 'fil-PH'],
    english: ['en-GB', 'en-CA', 'en-AU'],
  }
  const languageMode = lang.startsWith('fil') || lang === 'en-PH' ? 'taglish' : 'english'
  const availableLangs = LANG_GROUPS[languageMode]

  const startListening = () => {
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
      } else if (parsed.action === 'add') {
        onAddItem?.(parsed.item, parsed.qty, parsed.unitPrice, parsed.unit)
      }
    }

    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
  }

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* Order-mode segmented toggle (Item · Qty · Price | Item · Price · Qty) */}
      <div className="grid grid-cols-2 gap-1 bg-emerald-50 p-1 rounded-xl min-w-0">
        <button
          onClick={() => setOrderMode('qtyPrice')}
          className={`px-2 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] truncate ${
            orderMode === 'qtyPrice' ? 'bg-emerald-500 text-white' : 'text-emerald-700'
          }`}
        >
          Item · Qty · Price
        </button>
        <button
          onClick={() => setOrderMode('priceQty')}
          className={`px-2 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] truncate ${
            orderMode === 'priceQty' ? 'bg-emerald-500 text-white' : 'text-emerald-700'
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
                ? 'bg-emerald-500 text-white border-emerald-500'
                : 'bg-white text-emerald-700 border-emerald-200'
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {/* Side-by-side primary action buttons: Mic + Barcode Scan */}
      <div className="grid grid-cols-2 gap-2.5 min-w-0">
        <button
          className="min-h-[52px] rounded-xl bg-emerald-600 text-white font-semibold"
          disabled={listening}
          onClick={startListening}
        >
          {listening ? '🔴 Listening' : '🎤 Mic'}
        </button>
        <button className="min-h-[52px] rounded-xl bg-white border border-emerald-300 text-emerald-700 font-semibold">
          📷 Barcode Scan
        </button>
      </div>

      {/* Transcript */}
      <div className="bg-gray-50 rounded-lg px-3 py-2 text-sm flex items-center gap-2 min-w-0">
        {listening && <span className="text-emerald-500 animate-pulse">🔴 nakikinig...</span>}
        {transcript && <span className="font-mono truncate">{transcript}</span>}
      </div>
    </div>
  )
}
