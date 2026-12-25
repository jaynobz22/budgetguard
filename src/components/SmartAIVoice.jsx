import VoiceMode from './VoiceMode'
import { SPEECH_PAUSE_MS, watchSpeechPause } from '../lib/voice-silence.mjs'
import { SINGLE_COMMAND_MS } from '../lib/voice-session.mjs'
import { useEffect, useRef, useState } from 'react'
import { smartAiApi, blobBase64 } from '../lib/smartAi'
import { playDetectBeep } from '../utils/feedbackSound'
import SmartAIUpgradeModal from './SmartAIUpgradeModal'
import BuddyReply, { BuddyVoiceToggle, useBuddy } from './BuddyReply'
import { aiVoiceReply, failReply, unclearReply } from '../lib/buddyReply.mjs'

export default function SmartAIVoice({ allowed, mode = 'cart', onUpgrade, onCartItems, onStoreSaved, onUsage, onBeforeStart }) {
  const [voiceMode, setVoiceMode] = useState('single')
  const silence = useRef(null), pauseCleanup = useRef(null), stopping = useRef(false), finishRecognition = useRef(null)
  const [listening, setListening] = useState(false), [busy, setBusy] = useState(false)
  const [lang, setLang] = useState('fil-PH'), [transcript, setTranscript] = useState('')
  const [notice, setNotice] = useState(''), [error, setError] = useState(''), [upgrade, setUpgrade] = useState(false)
  const recorder = useRef(null), recognition = useRef(null), stream = useRef(null), chunks = useRef([]), audio = useRef(null)
  const [reply, say] = useBuddy()
  const requestId = useRef(''), words = useRef(''), wanted = useRef(false), timeout = useRef(null)

  const cleanup = () => {
    clearTimeout(silence.current); clearTimeout(timeout.current); pauseCleanup.current?.(); pauseCleanup.current = null; stopping.current = false; finishRecognition.current?.(); finishRecognition.current = null; stream.current?.getTracks().forEach(track => track.stop()); stream.current = null
    recognition.current?.abort(); recognition.current = null;
    const current = recorder.current
    if (current) { current.onstop = null; current.ondataavailable = null; if (current.state !== 'inactive') current.stop() }
    recorder.current = null; audio.current = null
    setListening(false); wanted.current = false
  }
  useEffect(() => {
    const hidden = () => { if (document.hidden && (wanted.current || stopping.current)) { cleanup(); setBusy(false); setError('AI voice stopped. No command was sent.') } }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); cleanup() }
  }, [])

  const submit = async () => {
    setBusy(true); setError(''); setNotice('Understanding your command…')
    try {
      const body = { requestId: requestId.current, mode, transcript: words.current.trim() }
      if (audio.current?.size > 0 && audio.current.size <= 1400000) {
        body.audioBase64 = await blobBase64(audio.current); body.audioMime = audio.current.type || 'audio/webm'
      }
      if (!body.audioBase64 && !body.transcript) { setNotice(''); setError('I did not hear a command. Nothing was saved.'); say(unclearReply('', '', mode)); return }
      const result = await smartAiApi('/api/ai/voice', body)
      if (result.saved) {
        setNotice(result.message)
        if (result.items) onCartItems?.(result.items)
        if (mode === 'store') onStoreSaved?.()
      } else { setNotice(''); setError(result.message || 'Please clarify the command. Nothing was saved.') }
      say(aiVoiceReply(result, mode))
      onUsage?.()
    } catch (e) {
      setNotice(''); setError(e.message); if (e.upgrade) setUpgrade(true); else say(failReply(e.message))
    } finally { setBusy(false); audio.current = null; cleanup() }
  }

  const stop = async () => {
    if (!wanted.current || stopping.current) return
    stopping.current = true; wanted.current = false; setListening(false); setBusy(true)
    setNotice('Understanding your command…')
    clearTimeout(timeout.current); clearTimeout(silence.current)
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
      timeout.current = setTimeout(stop, voiceMode === 'single' ? SINGLE_COMMAND_MS : 60000)
    } catch (e) { cleanup(); setBusy(false); setError(e.message || 'Microphone unavailable. Check permission and try again.') }
  }

  return <section className={`bg-ai-voice ${mode === 'store' ? 'is-store' : ''}`} aria-label={mode === 'store' ? 'SMART AI Store Voice' : 'SMART AI Voice'}>
    <p className="bg-ai-kicker">PATTERN-FREE AI VOICE</p>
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
      <p className="bg-mic-label" aria-live="polite">{busy ? 'Processing with SMART AI…' : listening ? (voiceMode === 'single' ? 'Listening… pause to analyze automatically' : 'Listening… tap to stop and send') : 'Tap AI Mic and speak naturally'}</p>
    </div>
    <VoiceMode mode={voiceMode} onChange={setVoiceMode} disabled={listening || busy} />
    <BuddyVoiceToggle />
    {transcript && <p className="bg-store-heard">“{transcript}”</p>}
    {notice && <p className="bg-ai-success" role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    <details className="bg-voice-help"><summary>AI voice tips & privacy</summary>
    <p className="text-xs text-soft">Say the item, quantity and price for Shopping, or the sale, customer and utang details for My Store. Isang Utos automatically sends your command after about one second of silence. No second tap is needed, even when the phone has no live transcript if local audio detection is supported. Say the complete item, quantity and price before pausing. Tap Stop only if you want to send sooner; a 12-second limit is the fallback when a pause cannot be detected. Tuloy-tuloy allows up to 60 seconds and sends when you stop. Audio or its transcript is sent only after recording stops. “Gets Ko Boss!” with a rising beep means it was saved; “Paki-ulit Boss” with two low beeps means nothing changed and you should say it again. Maximum 60 seconds per command.</p></details>
    <BuddyReply reply={reply} />
    <SmartAIUpgradeModal open={upgrade} onClose={() => setUpgrade(false)} onUpgrade={onUpgrade} />
  </section>
}
