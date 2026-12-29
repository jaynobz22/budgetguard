import React, { useState } from 'react'
import authStore from '../lib/authStore'
import { HelpFooter, HelpLink } from './HelpPages'
import { useLocale } from '../lib/LocaleContext'

export default function AuthView({ initialMode = 'login', onSuccess, onBack }) {
  const { t } = useLocale()
  const [mode, setMode] = useState(initialMode === 'register' ? 'register' : 'login')
  const [form, setForm] = useState({ fullName: '', email: '', password: '', plan: 'free' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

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
    const { fullName, email, password, plan } = form
    setLoading(true)
    setError('')
    try {
      if (mode === 'register') {
        await authStore.registerUser({ fullName, email, password, plan })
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
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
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

        <form onSubmit={handleSubmit} className="space-y-3 min-w-0">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Full Name')}</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                  placeholder={t('Enter your full name')}
                />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Email')}</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent"
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Password')}</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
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
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full bg-inset border border-edge rounded px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent" placeholder="email@example.com" />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">{t('Password')}</label>
                <div className="relative">
                  <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full bg-inset border border-edge rounded pl-3 pr-12 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent" placeholder={t('Enter your password')} aria-label={t('Password')} autoComplete="current-password" />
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
