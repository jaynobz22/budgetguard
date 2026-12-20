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

  const toggleOrderMode = () => setOrderMode(m => m === 'qtyPrice' ? 'priceQty' : 'qtyPrice')

  const toggleLang = () => {
    const idx = availableLangs.indexOf(lang)
    const nextIdx = (idx + 1) % availableLangs.length
    setLang(availableLangs[nextIdx])
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Order-mode toggle pill (Item · Qty · Price | Item · Price · Qty) */}
      <div className="flex gap-2">
        <button
          onClick={() => setOrderMode('qtyPrice')}
          className={`px-3 py-1 rounded-full text-xs font-semibold border ${orderMode === 'qtyPrice' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-emerald-700 border-emerald-200'}`}
        >
          Item · Qty · Price
        </button>
        <button
          onClick={() => setOrderMode('priceQty')}
          className={`px-3 py-1 rounded-full text-xs font-semibold border ${orderMode === 'priceQty' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-emerald-700 border-emerald-200'}`}
        >
          Item · Price · Qty
        </button>
      </div>

      <div className="flex items-center gap-4">
        <button
          className="w-24 h-24 rounded-full bg-emerald-500 text-white font-bold text-xl border-2 border-white shadow-xl flex items-center justify-center"
          disabled={listening}
          onClick={startListening}
        >
          {listening ? '🔴' : '🎤'}
        </button>
        <button
          className="p-3 rounded bg-gray-100 text-emerald-700 font-semibold"
          onClick={toggleLang}
        >
          {lang === 'en-PH' ? 'Fil' : 'Eng'}
        </button>
        <div className="flex-1 bg-gray-100 rounded px-3 py-2 text-sm flex items-center gap-2">
          {listening && <span className="text-emerald-500 animate-pulse">🔴 nakikinig...</span>}
          {transcript && <span className="font-mono">{transcript}</span>}
        </div>
      </div>
    </div>
  )
}
