import React, { useEffect, useRef, useState } from 'react'
import authStore from '../lib/authStore'
import {
  requestAuthVoiceParse,
} from '../lib/auth-voice.mjs'
import { blobBase64 } from '../lib/smartAi'
import { watchSpeechPause } from '../lib/voice-silence.mjs'
import { MAX_VOICE_COMMAND_MS } from '../lib/voice-session.mjs'
import { playDetectBeep } from '../utils/feedbackSound'
import { HelpFooter, HelpLink } from './HelpPages'
import { useLocale } from '../lib/LocaleContext'

export default function AuthView({ initialMode = 'login', onSuccess, onBack }) {
  const { t, locale } = useLocale()
  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login')
  const [form, setForm] = useState({ fullName: '', email: '', password: '', plan: 'free' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [voiceListening, setVoiceListening] = useState(false)
  const [voiceProcessing, setVoiceProcessing] = useState(false)
  const [voiceStatus, setVoiceStatus] = useState('')
  const [voiceGuided, setVoiceGuided] = useState(false)
  const [voiceStep, setVoiceStep] = useState(initialMode === 'register' ? 'name' : 'email')
  const [voiceTicket, setVoiceTicket] = useState('')
  const pendingVoiceSubmitRef = useRef(false)
  const formRef = useRef(null)
  const recognitionRef = useRef(null)
  const registrationRecorderRef = useRef(null)
  const registrationStreamRef = useRef(null)
  const registrationChunksRef = useRef([])
  const registrationPauseCleanupRef = useRef(null)
  const registrationTimeoutRef = useRef(null)
  const voiceSessionActiveRef = useRef(false)
  const fullNameRef = useRef(null)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const voiceStepRef = useRef(initialMode === 'register' ? 'name' : 'email')
  const updateVoiceStep = step => {
    voiceStepRef.current = step
    setVoiceStep(step)
  }
  const signInWithVoice = async (targetEmail = '') => {
    const email = String(targetEmail || emailRef.current?.value || form.email).trim()
    const password = passwordRef.current?.value || form.password
    if (!email || !password) {
      const message = t(!email
        ? 'Say what you want to do and the email account to log into.'
        : 'Your browser did not fill both login fields. Choose a saved password or type your email and password. Never speak your password.')
      setError(message)
      setVoiceStatus(message)
      if (!email) emailRef.current?.focus()
      else {
        updateVoiceStep('login')
        passwordRef.current?.focus()
      }
      return
    }

    voiceSessionActiveRef.current = false
    recognitionRef.current?.stop()
    setForm(current => ({ ...current, email, password }))
    setLoading(true)
    setError('')
    setVoiceStatus(t('Voice confirmed. Submitting…'))
    try {
      const user = await authStore.loginUser({ email, password })
      if (onSuccess) onSuccess(user)
    } catch (err) {
      setError(err.message || 'Authentication failed.')
      setVoiceStatus(err.message || 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  const releaseRegistrationStream = () => {
    clearTimeout(registrationTimeoutRef.current)
    registrationTimeoutRef.current = null
    registrationPauseCleanupRef.current?.()
    registrationPauseCleanupRef.current = null
    registrationStreamRef.current?.getTracks().forEach(track => track.stop())
    registrationStreamRef.current = null
  }

  const cancelRegistrationCapture = () => {
    const recorder = registrationRecorderRef.current
    registrationRecorderRef.current = null
    if (recorder) {
      recorder.ondataavailable = null
      recorder.onstop = null
      if (recorder.state !== 'inactive') {
        try { recorder.stop() } catch {}
      }
    }
    registrationChunksRef.current = []
    releaseRegistrationStream()
    setVoiceListening(false)
  }

  const stopRegistrationCapture = () => {
    clearTimeout(registrationTimeoutRef.current)
    registrationTimeoutRef.current = null
    registrationPauseCleanupRef.current?.()
    registrationPauseCleanupRef.current = null
    const recorder = registrationRecorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    else if (!recorder) releaseRegistrationStream()
    setVoiceListening(false)
  }

  const processRegistrationAudio = async audio => {
    setVoiceProcessing(true)
    setError('')
    setVoiceStatus(t('Understanding your signup details…'))
    try {
      if (!audio.size) {
        throw Object.assign(new Error('No speech was captured.'), { status: 422 })
      }
      if (audio.size > 1_400_000) {
        throw Object.assign(new Error('The recording is too large.'), { status: 422 })
      }
      const parsed = await requestAuthVoiceParse('details', {
        audioBase64: await blobBase64(audio),
        audioMime: audio.type.split(';')[0] || 'audio/webm',
      })
      playDetectBeep('success')
      const currentName = String(fullNameRef.current?.value || form.fullName).trim()
      const currentEmail = String(emailRef.current?.value || form.email).trim()
      const fullName = parsed.fullName || currentName
      const email = parsed.email || currentEmail
      setForm(current => ({ ...current, fullName, email }))
      if (parsed.email) setVoiceTicket(parsed.voiceTicket || '')

      const hasName = Boolean(fullName)
      const hasEmail = Boolean(email)
      if (hasName && hasEmail) {
        updateVoiceStep('register')
        if (parsed.registerIntent) {
          if (passwordRef.current?.value) {
            voiceSessionActiveRef.current = false
            setVoiceStatus(t('Voice confirmed. Submitting…'))
            pendingVoiceSubmitRef.current = true
            return
          }
          const message = t('Type your password manually before voice confirmation.')
          setVoiceStatus(message)
          passwordRef.current?.focus()
        } else {
          setVoiceStatus(t('Details added. Type your password, then say when you are ready to register.'))
        }
      } else if (hasName) {
        updateVoiceStep('email')
        setVoiceStatus(t('Name added. Now say your email.'))
      } else if (hasEmail) {
        updateVoiceStep('name')
        setVoiceStatus(t('Email added. Now say your full name.'))
      } else {
        updateVoiceStep('name')
        setVoiceStatus(t('Say your full name and email naturally, in any order.'))
      }
    } catch (error) {
      const message = error.status === 429
        ? t('Too many voice attempts. Wait a few minutes or type the field instead.')
        : error.status === 422 || error.status === 400
          ? t('Voice AI could not confidently understand that. Try again or type manually.')
          : error.message || t('Voice AI is unavailable right now. Type the field manually or try again later.')
      setError(message)
      setVoiceStatus(message)
    } finally {
      setVoiceProcessing(false)
      if (voiceSessionActiveRef.current && mode === 'register') {
        window.setTimeout(() => {
          if (voiceSessionActiveRef.current && mode === 'register') void beginRegistrationCapture()
        }, 150)
      }
    }
  }

  const beginRegistrationCapture = async () => {
    if (!voiceSessionActiveRef.current || mode !== 'register') return
    const Recorder = window.MediaRecorder
    if (!navigator.mediaDevices?.getUserMedia || !Recorder) {
      voiceSessionActiveRef.current = false
      const message = t('Voice recognition is unavailable. You can still type manually.')
      setError(message)
      setVoiceStatus(message)
      return
    }

    setError('')
    setVoiceStatus(t('Listening…'))
    setVoiceListening(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      if (!voiceSessionActiveRef.current || mode !== 'register') {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      registrationStreamRef.current = stream
      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find(type => Recorder.isTypeSupported?.(type))
      const recorder = mimeType ? new Recorder(stream, { mimeType }) : new Recorder(stream)
      registrationRecorderRef.current = recorder
      registrationChunksRef.current = []
      recorder.ondataavailable = event => {
        if (event.data.size) registrationChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        const chunks = registrationChunksRef.current
        registrationChunksRef.current = []
        registrationRecorderRef.current = null
        releaseRegistrationStream()
        setVoiceListening(false)
        const audio = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || 'audio/webm' })
        void processRegistrationAudio(audio)
      }
      recorder.start(250)
      registrationPauseCleanupRef.current = watchSpeechPause(stream, stopRegistrationCapture)
      registrationTimeoutRef.current = window.setTimeout(stopRegistrationCapture, MAX_VOICE_COMMAND_MS)
      playDetectBeep('start')
    } catch (error) {
      voiceSessionActiveRef.current = false
      cancelRegistrationCapture()
      const message = error.name === 'NotAllowedError'
        ? t('Microphone access was denied. You can still type manually.')
        : t('Voice recognition is unavailable. You can still type manually.')
      setError(message)
      setVoiceStatus(message)
    }
  }

  useEffect(() => {
    if (!voiceGuided) return
    if (voiceStep === 'name' || voiceStep === 'processing-name') fullNameRef.current?.focus()
    else if (voiceStep === 'email' || voiceStep === 'processing-email') emailRef.current?.focus()
    else passwordRef.current?.focus()
  }, [voiceGuided, voiceStep])

  useEffect(() => {
    if (!pendingVoiceSubmitRef.current) return
    pendingVoiceSubmitRef.current = false
    formRef.current?.requestSubmit()
  }, [form])

  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) {
        voiceSessionActiveRef.current = false
        recognitionRef.current?.abort()
        cancelRegistrationCapture()
      }
    }
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden)
      const recognition = recognitionRef.current
      voiceSessionActiveRef.current = false
      recognitionRef.current = null
      cancelRegistrationCapture()
      if (recognition) {
        recognition.onresult = null
        recognition.onerror = null
        recognition.onend = null
        recognition.abort()
      }
    }
  }, [])

  const startVoice = () => {
    if (loading || voiceProcessing) return
    if (voiceListening) {
      voiceSessionActiveRef.current = false
      if (mode === 'register') stopRegistrationCapture()
      else recognitionRef.current?.stop()
      return
    }

    const step = voiceGuided ? voiceStepRef.current : mode === 'register' ? 'name' : 'email'
    if (!voiceGuided) {
      setVoiceGuided(true)
      updateVoiceStep(step)
    }

    if (mode === 'register') {
      voiceSessionActiveRef.current = true
      void beginRegistrationCapture()
      return
    }

    if (step === 'login' && !form.password) {
      setVoiceStatus(t('Type your password manually before voice confirmation.'))
      passwordRef.current?.focus()
      return
    }

    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      setVoiceStatus(t('Voice recognition is unavailable. You can still type manually.'))
      return
    }

    const recognition = new Recognition()
    recognition.lang = locale === 'taglish'
      ? 'fil-PH'
      : locale === 'en'
        ? 'en-US'
        : document.documentElement.lang || 'en-US'
    recognition.continuous = step !== 'register' && step !== 'login'
    if (mode === 'register') recognition.continuous = true
    recognition.interimResults = false
    recognitionRef.current = recognition
    voiceSessionActiveRef.current = true
    setVoiceListening(true)
    setError('')
    setVoiceStatus(t(step === 'name'
      ? 'Listening for your full name…'
      : step === 'email'
        ? 'Listening for your email…'
        : 'Listening for confirmation…'))

    const processWithAi = async transcript => {
      updateVoiceStep('processing-login')
      setVoiceProcessing(true)
      setError('')
      setVoiceStatus(t('Understanding your login request…'))
      try {
        const parsed = await requestAuthVoiceParse('login', transcript)
        playDetectBeep('success')
        const currentEmail = String(emailRef.current?.value || form.email).trim()
        const targetEmail = parsed.email || currentEmail
        if (!targetEmail) {
          updateVoiceStep('email')
          const message = t('Say what you want to do and the email account to log into.')
          setError(message)
          setVoiceStatus(message)
          return
        }
        if (parsed.email && parsed.email.toLowerCase() !== currentEmail.toLowerCase()) {
          setForm(current => ({ ...current, email: parsed.email, password: '' }))
          updateVoiceStep('login')
          setError('')
          setVoiceStatus(t('Email selected. Choose the saved password for this account, then say “log me in”.'))
          return
        }
        setForm(current => ({ ...current, email: targetEmail }))
        updateVoiceStep('login')
        setError('')
        await signInWithVoice(targetEmail)
      } catch (error) {
        updateVoiceStep('login')
        const message = error.status === 429
          ? t('Too many voice attempts. Wait a few minutes or type the field instead.')
          : error.status === 422 || error.status === 400
            ? t('Voice AI could not confidently understand that. Try again or type manually.')
            : t('Voice AI is unavailable right now. Type the field manually or try again later.')
        setError(message)
        setVoiceStatus(message)
      } finally {
        setVoiceProcessing(false)
      }
    }

    recognition.onresult = event => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map(result => result[0]?.transcript || '')
        .join(' ')
        .trim()
      const activeStep = voiceStepRef.current

      if (activeStep === 'email') {
        void processWithAi(transcript)
        return
      }

      if (activeStep === 'login') {
        void processWithAi(transcript)
      }
    }

    recognition.onerror = event => {
      if (event.error === 'aborted') return
      if (event.error === 'no-speech') return
      voiceSessionActiveRef.current = false
      const message = t(event.error === 'not-allowed'
        ? 'Microphone access was denied. You can still type manually.'
        : 'Voice recognition is unavailable. You can still type manually.')
      setError(message)
      setVoiceStatus(message)
    }
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return
      setVoiceListening(false)
      if (voiceSessionActiveRef.current && (mode === 'register' || mode === 'login')) {
        try {
          recognition.start()
          setVoiceListening(true)
          return
        } catch {
          voiceSessionActiveRef.current = false
          setVoiceStatus(t('Voice recognition is unavailable. You can still type manually.'))
        }
      }
      recognitionRef.current = null
    }

    try {
      recognition.start()
    } catch {
      voiceSessionActiveRef.current = false
      recognitionRef.current = null
      setVoiceListening(false)
      setVoiceStatus(t('Voice recognition is unavailable. You can still type manually.'))
    }
  }

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword(v => !v)}
      aria-label={t(showPassword ? 'Hide password' : 'Show password')}
      aria-pressed={showPassword}
      className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-accent-bright rounded-r"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
        {showPassword && <path d="M4 4l16 16" />}
      </svg>
    </button>
  )

  const handleSubmit = async (e) => {
    e.preventDefault()
    voiceSessionActiveRef.current = false
    recognitionRef.current?.stop()
    if (mode === 'register') cancelRegistrationCapture()
    const { fullName, email, password, plan } = form
    setLoading(true)
    setError('')
    try {
      if (mode === 'register') {
        await authStore.registerUser({ fullName, email, password, plan, voiceTicket })
      } else {
        await authStore.loginUser({ email, password })
      }
      const user = authStore.getSessionUser()
      if (onSuccess) onSuccess(user)
    } catch (err) {
      setError(err.message || 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-28 overflow-x-hidden min-w-0 min-h-screen bg-app text-ink font-sans">
      <header className="bg-panel border-b border-edge py-2 px-3 flex items-center justify-between min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button type="button" onClick={onBack} className="px-2 py-1 rounded-lg bg-inset border border-edge text-accent-bright text-xs font-semibold shrink-0" aria-label={t('Back to home')}>
              ←
            </button>
          )}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#BE123C" strokeWidth="2" className="shrink-0">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <h1 className="text-lg font-bold text-accent-bright truncate">BudgetGuard</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            voiceSessionActiveRef.current = false
            recognitionRef.current?.abort()
            cancelRegistrationCapture()
            setVoiceListening(false)
            setVoiceStatus('')
            setError('')
            setVoiceGuided(false)
            setVoiceTicket('')
            const nextMode = mode === 'login' ? 'register' : 'login'
            updateVoiceStep(nextMode === 'register' ? 'name' : 'email')
            setMode(nextMode)
          }}
          disabled={loading || voiceProcessing}
          className="px-2.5 py-1.5 rounded-lg bg-panel border border-edge text-accent-bright text-xs font-semibold"
        >
          {t(mode === 'login' ? 'Register' : 'Login')}
        </button>
      </header>

      <main className="px-3.5 py-6">
        <h2 className="text-2xl font-bold text-accent-bright mb-4">
          {t(mode === 'login' ? 'Login' : 'Create Account')}
        </h2>
        {error && <p className="text-sm text-danger mb-2">{error}</p>}

        <section className="mb-5 rounded-xl border border-edge bg-inset p-3" aria-label={t('Voice sign-up and login')}>
          <p className="text-sm font-semibold text-accent-bright">
            {t(mode === 'register'
              ? 'Tap the mic once and say your full name and email naturally, in any order. Type your password; never say it aloud. Say when you are ready to register.'
              : 'Speak naturally and say which email account to log into. Never speak your password.')}
          </p>
          <div className="bg-mic-wrap py-2">
            <button
              type="button"
              className={`bg-mic ${voiceListening ? 'is-recording' : 'is-ready'}`}
              aria-pressed={voiceListening}
              aria-label={t(voiceListening ? 'Listening…' : 'Tap the green mic to speak')}
              disabled={loading || voiceProcessing}
              onClick={startVoice}
            >
              <span className="bg-mic-ring" aria-hidden="true" />
              <span className="bg-mic-ring bg-mic-ring-late" aria-hidden="true" />
              <span className="bg-mic-core">
                {voiceListening ? (
                  <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="2.5" width="6" height="12" rx="3" fill="currentColor" />
                    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v4M8.5 21.5h7" />
                  </svg>
                )}
              </span>
            </button>
            <p className="bg-mic-label" aria-live="polite">
              {voiceStatus || t(voiceListening ? 'Listening…' : 'Tap the green mic to speak')}
            </p>
          </div>
          {mode === 'register' && (
            <p className="mt-2 text-xs text-soft">{t('Voice signup uses 1 of the 25 Free Credits after successful registration; manual signup keeps all 25.')}</p>
          )}
        </section>

        <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 min-w-0">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Full Name')}</label>
                <input
                  ref={fullNameRef}
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  aria-current={voiceGuided && (voiceStep === 'name' || voiceStep === 'processing-name') ? 'step' : undefined}
                  className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'name' || voiceStep === 'processing-name') ? 'ring-2 ring-accent' : ''}`}
                  placeholder={t('Enter your full name')}
                />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Email')}</label>
                <input
                  ref={emailRef}
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value })
                    setVoiceTicket('')
                  }}
                  aria-current={voiceGuided && (voiceStep === 'email' || voiceStep === 'processing-email') ? 'step' : undefined}
                  className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'email' || voiceStep === 'processing-email') ? 'ring-2 ring-accent' : ''}`}
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Password')}</label>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full bg-inset border border-edge rounded pl-3 pr-12 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                    placeholder={t('Create a password')}
                    aria-label={t('Password')}
                    autoComplete="new-password"
                  />
                  {passwordToggle}
                </div>
              </div>
              <p className="text-sm text-soft">{t('Start with 25 Free Trial Credits to try SMART AI, with no time expiration and no payment needed. Manual Cart is always free. Top up from PHP 100 (250 credits) in Account > Buy Credits.')}</p>
            </>
          )}

          {mode === 'login' && (
            <>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Email')}</label>
                <input ref={emailRef} name="email" type="email" autoComplete="username" required value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setVoiceTicket('') }} aria-current={voiceGuided && (voiceStep === 'email' || voiceStep === 'processing-email') ? 'step' : undefined} className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'email' || voiceStep === 'processing-email') ? 'ring-2 ring-accent' : ''}`} placeholder="email@example.com" />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Password')}</label>
                <div className="relative">
                  <input ref={passwordRef} name="password" type={showPassword ? 'text' : 'password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full bg-inset border border-edge rounded pl-3 pr-12 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent" placeholder={t('Enter your password')} aria-label={t('Password')} autoComplete="current-password" />
                  {passwordToggle}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading || voiceProcessing}
            className="w-full bg-accent text-on-accent py-2.5 rounded-lg text-sm font-semibold min-h-[46px]"
          >
            {loading ? t('Please wait…') : mode === 'login' ? t('Login') : t('Create Account')}
          </button>
        </form>
        <p className="bg-auth-notice">{t('By continuing, you agree to our')} <HelpLink to="/terms">{t('Terms & Conditions')}</HelpLink> {t('and')} <HelpLink to="/privacy">{t('Privacy Policy')}</HelpLink>.</p>
      </main>
      <HelpFooter />
    </div>
  )
}
