import { SINGLE_COMMAND_MS, shouldStopVoice } from './voice-session.mjs'
import { useEffect, useRef, useState } from 'react'
import { isBuddySpeaking, playDetectBeep } from '../utils/feedbackSound'
import { UNCLEAR_AFTER_MS } from './buddyReply.mjs'

// Single-command by default; continuous mode keeps listening until Stop. Hands over everything said so far
// each time the phone finishes a phrase. No audio is recorded or saved.
// onText answers true when it understood (and gives its own feedback); onUnclear is told when a phrase
// stayed not understood for a few seconds or until Stop.
export function useDictation({ lang = 'fil-PH', onText, onUnclear, mode = 'single' }) {
  const sessionRef = useRef(null)
  const finish = () => { wantedRef.current = false; clearTimeout(timerRef.current); clearTimeout(unclearRef.current); clearTimeout(sessionRef.current); recognitionRef.current?.abort(); setListening(false) }
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState('')
  const recognitionRef = useRef(null)
  const wantedRef = useRef(false)
  const timerRef = useRef(null)
  const saidRef = useRef('')
  const onTextRef = useRef(onText)
  onTextRef.current = onText
  const onUnclearRef = useRef(onUnclear)
  onUnclearRef.current = onUnclear
  const unclearRef = useRef(null)
  const lostRef = useRef('')
  const askAgain = () => {
    clearTimeout(unclearRef.current)
    const heard = lostRef.current
    lostRef.current = ''
    if (mode === 'single') finish()
    if (heard) onUnclearRef.current?.(heard)
  }

  const stop = (message = '') => {
    if (wantedRef.current && !lostRef.current) playDetectBeep('stop')
    wantedRef.current = false
    clearTimeout(timerRef.current)
    clearTimeout(sessionRef.current)
    askAgain()
    recognitionRef.current?.stop()
    setListening(false)
    if (message) setError(message)
  }

  useEffect(() => {
    const onHidden = () => { if (document.hidden) stop() }
    const onOffline = () => { if (wantedRef.current) stop('Connection lost. Voice has stopped. Tap the items instead, then tap Mic again when online.') }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('offline', onOffline)
    return () => {
      wantedRef.current = false
      clearTimeout(timerRef.current)
    clearTimeout(sessionRef.current)
      clearTimeout(unclearRef.current)
      const recognition = recognitionRef.current
      if (recognition) { recognition.onresult = recognition.onend = recognition.onerror = null; recognition.abort() }
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const start = () => {
    if (wantedRef.current) return
    if (!navigator.onLine) { setError('Voice needs internet. Tap the items below instead.'); return }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) { setError('Voice recognition is not supported in this browser. Tap the items below instead.'); return }
    wantedRef.current = true
    saidRef.current = ''
    lostRef.current = ''
    playDetectBeep('start')
    setListening(true); setTranscript(''); setError('')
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
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (!wantedRef.current) break
          const result = event.results[i]
          const spoken = result[0].transcript
          if (!result.isFinal) { setTranscript(`${saidRef.current} ${spoken}`.trim()); continue }
          if (handled.has(i)) continue
          handled.add(i)
          if (isBuddySpeaking()) continue // the mic heard the buddy's own answer
          saidRef.current = `${saidRef.current} ${spoken}`.trim()
          setTranscript(saidRef.current)
          clearTimeout(unclearRef.current)
          if (onTextRef.current?.(saidRef.current)) { lostRef.current = ''; if (shouldStopVoice(mode, true)) finish() }
          else { lostRef.current = spoken.trim() || saidRef.current; unclearRef.current = setTimeout(askAgain, UNCLEAR_AFTER_MS) }
          if (!wantedRef.current) break
        }
      }
      recognition.onerror = event => {
        if (!wantedRef.current || event.error === 'no-speech') return
        wantedRef.current = false
        clearTimeout(sessionRef.current)
        clearTimeout(unclearRef.current); lostRef.current = ''
        setListening(false)
        setError(event.error === 'network'
          ? 'Speech service could not connect. Tap the items instead, or reconnect and tap Mic again.'
          : 'Microphone or speech service stopped. Check permission and connection, then tap Mic again.')
      }
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return
        if (wantedRef.current) timerRef.current = setTimeout(begin, 250)
        else setListening(false)
      }
      try { recognition.start() }
      catch { wantedRef.current = false; setListening(false); setError('Could not start the microphone. Try again or tap the items below.') }
    }
    begin()
    if (mode === 'single' && wantedRef.current) sessionRef.current = setTimeout(() => { const heard = lostRef.current || saidRef.current; lostRef.current = ''; finish(); onUnclearRef.current?.(heard) }, SINGLE_COMMAND_MS)
  }

  return { listening, transcript, error, start, stop: () => stop(), clear: () => { setTranscript(''); setError('') } }
}
