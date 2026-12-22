import { useEffect, useRef, useState } from 'react'
import { playDetectBeep } from '../utils/feedbackSound'

// Keeps listening through pauses until the owner taps Stop. Hands over everything said so far
// each time the phone finishes a phrase. No audio is recorded or saved.
export function useDictation({ lang = 'fil-PH', onText }) {
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [error, setError] = useState('')
  const recognitionRef = useRef(null)
  const wantedRef = useRef(false)
  const timerRef = useRef(null)
  const saidRef = useRef('')
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  const stop = (message = '') => {
    if (wantedRef.current) playDetectBeep('stop')
    wantedRef.current = false
    clearTimeout(timerRef.current)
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
        if (recognitionRef.current !== recognition) return
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          const spoken = result[0].transcript
          if (!result.isFinal) { setTranscript(`${saidRef.current} ${spoken}`.trim()); continue }
          if (handled.has(i)) continue
          handled.add(i)
          saidRef.current = `${saidRef.current} ${spoken}`.trim()
          setTranscript(saidRef.current)
          if (onTextRef.current?.(saidRef.current)) playDetectBeep('success')
        }
      }
      recognition.onerror = event => {
        if (!wantedRef.current || event.error === 'no-speech') return
        wantedRef.current = false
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
  }

  return { listening, transcript, error, start, stop: () => stop(), clear: () => { setTranscript(''); setError('') } }
}
