import { useState } from 'react'
import { parseSpeech } from '../utils/parseSpeech'

export default function VoiceInput({ onAddItem, onUndo }) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [lang, setLang] = useState('en-PH')

  const startListening = () => {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      alert('Web Speech API not supported in this browser')
      return
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new Recognition()
    recognition.lang = lang === 'en-PH' ? 'en-PH' : 'fil-PH'
    recognition.interimResults = false
    recognition.continuous = false

    setListening(true)
    setTranscript('')
    recognition.start()

    recognition.onresult = (event) => {
      const spoken = event.results[0][0].transcript
      setTranscript(spoken)
      const parsed = parseSpeech(spoken)
      if (!parsed) return
      if (parsed.action === 'undo') {
        onUndo?.()
      } else if (parsed.action === 'add') {
        onAddItem?.(parsed.item, parsed.qty, parsed.unitPrice)
      }
    }

    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
  }

  return (
    <div className="flex flex-col gap-4 p-4">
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
          onClick={() => setLang(l => l === 'en-PH' ? 'fil-PH' : 'en-PH')}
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
