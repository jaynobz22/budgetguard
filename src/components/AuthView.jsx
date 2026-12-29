import React, { useEffect, useRef, useState } from 'react'
import authStore from '../lib/authStore'
import {
  isAuthVoiceConfirmation,
  isAuthVoiceFieldConfirmation,
  isAuthVoiceLoginIntent,
  requestAuthVoiceParse,
} from '../lib/auth-voice.mjs'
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
  const formRef = useRef(null)
  const recognitionRef = useRef(null)
  const voiceSessionActiveRef = useRef(false)
  const fullNameRef = useRef(null)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const voiceStepRef = useRef(initialMode === 'register' ? 'name' : 'email')
  const updateVoiceStep = step => {
    voiceStepRef.current = step
    setVoiceStep(step)
  }
  const signInWithVoice = async () => {
    const email = String(emailRef.current?.value || form.email).trim()
    const password = passwordRef.current?.value || form.password
    voiceSessionActiveRef.current = false
    recognitionRef.current?.stop()
    if (!email || !password) {
      const message = t('Your browser did not fill both login fields. Choose the saved password for this site or type the email and password; Gemini never receives them.')
      setError(message)
      setVoiceStatus(message)
      if (!email) emailRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }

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

  useEffect(() => {
    if (!voiceGuided) return
    if (voiceStep === 'name' || voiceStep === 'confirm-name' || voiceStep === 'processing-name') fullNameRef.current?.focus()
    else if (voiceStep === 'email' || voiceStep === 'confirm-email' || voiceStep === 'processing-email') emailRef.current?.focus()
    else passwordRef.current?.focus()
  }, [voiceGuided, voiceStep])

  useEffect(() => {
    const stopWhenHidden = () => {
      if (document.hidden) {
        voiceSessionActiveRef.current = false
        recognitionRef.current?.abort()
      }
    }
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden)
      const recognition = recognitionRef.current
      voiceSessionActiveRef.current = false
      recognitionRef.current = null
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
      recognitionRef.current?.stop()
      return
    }

    const step = voiceGuided ? voiceStepRef.current : mode === 'register' ? 'name' : 'email'
    if (!voiceGuided) {
      setVoiceGuided(true)
      updateVoiceStep(step)
    }

    if ((step === 'register' || step === 'login') && !form.password) {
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

    const processWithAi = async (stage, transcript) => {
      updateVoiceStep(`processing-${stage}`)
      setVoiceProcessing(true)
      setError('')
      setVoiceStatus(t(stage === 'name' ? 'Understanding your name…' : 'Understanding your email…'))
      try {
        const parsed = await requestAuthVoiceParse(stage, transcript)
        if (stage === 'name') {
          setForm(current => ({ ...current, fullName: parsed.fullName }))
          setVoiceTicket('')
          if (mode === 'register') {
            updateVoiceStep('email')
            setVoiceStatus(t('Name added. Now say your email.'))
          } else {
            updateVoiceStep('confirm-name')
            setVoiceStatus(`${t('I heard your name. Check the Full Name field, then say “okay” or repeat your name.')} ${t('Tap the green mic to speak')}`)
          }
        } else {
          setForm(current => ({ ...current, email: parsed.email }))
          setVoiceTicket(parsed.voiceTicket || '')
          if (mode === 'register') {
            updateVoiceStep('register')
            setVoiceStatus(t('Email added. Type your password, then say “register” or “sign up”.'))
          } else {
            updateVoiceStep('confirm-email')
            setVoiceStatus(`${t('I heard your email. Check the Email field, then say “okay” or repeat your email.')} ${t('Tap the green mic to speak')}`)
          }
        }
      } catch (error) {
        updateVoiceStep(stage)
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

      if (mode === 'login' && isAuthVoiceLoginIntent(transcript)) {
        void signInWithVoice()
        return
      }

      if (activeStep === 'confirm-name' || activeStep === 'confirm-email') {
        if (isAuthVoiceFieldConfirmation(transcript)) {
          setError('')
          if (activeStep === 'confirm-name') {
            updateVoiceStep('email')
            setVoiceStatus(`${t('Name confirmed. Now say your email.')} ${t('Tap the green mic to speak')}`)
          } else {
            const submitStep = mode === 'register' ? 'register' : 'login'
            updateVoiceStep(submitStep)
            setVoiceStatus(t(mode === 'register'
              ? 'Email confirmed. Type your password, then say “register”.'
              : 'Email confirmed. Type your password, then say “login”.'))
            recognition.stop()
          }
          return
        }

        void processWithAi(activeStep === 'confirm-name' ? 'name' : 'email', transcript)
        return
      }

      if (activeStep === 'name') {
        void processWithAi('name', transcript)
        return
      }

      if (activeStep === 'email') {
        void processWithAi('email', transcript)
        return
      }

      if (activeStep === 'register' || activeStep === 'login') {
        if (mode === 'login' && isAuthVoiceLoginIntent(transcript)) {
          void signInWithVoice()
        } else if (isAuthVoiceConfirmation(transcript, mode)) {
          setVoiceStatus(t('Voice confirmed. Submitting…'))
          formRef.current?.requestSubmit()
        } else {
          const message = t(mode === 'register'
            ? 'Email added. Type your password, then say “register” or “sign up”.'
            : 'Say “login” to sign in.')
          setError(message)
          setVoiceStatus(message)
        }
      }
    }

    recognition.onerror = event => {
      if (event.error === 'aborted') return
      if (mode === 'register' && event.error === 'no-speech') return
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
      if (voiceSessionActiveRef.current && mode === 'register') {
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
            {t(mode === 'register' ? 'Tap the mic once, say your full name, then say your email when its field activates. Type your password and say “register” or “sign up”.' : 'Say “log me in” to use your browser-filled login, or speak your email address.')}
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
          <p className="m-0 text-xs text-soft">{t(mode === 'register'
            ? 'During voice signup, recognized name/email text is sent to Google Gemini; your browser may process audio externally. Never speak your password.'
            : 'Your browser’s speech service may process audio outside this app. Speak only your email and confirmation; never your password.')}</p>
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
                  aria-current={voiceGuided && (voiceStep === 'name' || voiceStep === 'confirm-name' || voiceStep === 'processing-name') ? 'step' : undefined}
                  className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'name' || voiceStep === 'confirm-name' || voiceStep === 'processing-name') ? 'ring-2 ring-accent' : ''}`}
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
                  aria-current={voiceGuided && (voiceStep === 'email' || voiceStep === 'confirm-email' || voiceStep === 'processing-email') ? 'step' : undefined}
                  className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'email' || voiceStep === 'confirm-email' || voiceStep === 'processing-email') ? 'ring-2 ring-accent' : ''}`}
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
              <p className="text-sm text-soft">{t('Start with 25 Free Credits (SMART AI Free Taste), with no time expiration and no payment needed. Manual Cart is always free. Top up from PHP 100 (250 credits) in Account > Buy Credits.')}</p>
            </>
          )}

          {mode === 'login' && (
            <>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Email')}</label>
                <input ref={emailRef} name="email" type="email" autoComplete="username" required value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value }); setVoiceTicket('') }} aria-current={voiceGuided && (voiceStep === 'email' || voiceStep === 'confirm-email') ? 'step' : undefined} className={`w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent ${voiceGuided && (voiceStep === 'email' || voiceStep === 'confirm-email') ? 'ring-2 ring-accent' : ''}`} placeholder="email@example.com" />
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
            disabled={loading}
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
