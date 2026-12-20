import React, { useState } from 'react'
import authStore from '../lib/authStore'

export default function AuthView({ onSuccess }) {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [form, setForm] = useState({ fullName: '', email: '', password: '', plan: 'free' })

  const handleSubmit = async (e) => {
    e.preventDefault()
    const { fullName, email, password, plan } = form
    try {
      if (mode === 'register') {
        await authStore.registerUser({ fullName, email, password, plan })
      } else {
        await authStore.loginUser({ email, password })
      }
      const user = authStore.getSessionUser()
      if (onSuccess) onSuccess(user)
      window.location.hash = '#/dashboard'
    } catch (err) {
      alert(err.message || 'Authentication failed.')
    }
  }

  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-28 overflow-x-hidden min-w-0 min-h-screen bg-emerald-50/70 text-emerald-950 font-sans">
      <header className="bg-emerald-100 border-b border-emerald-200 py-2 px-3 flex items-center justify-between min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" className="shrink-0">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <h1 className="text-lg font-bold text-emerald-700 truncate">BudgetGuard</h1>
        </div>
        <button
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs font-semibold"
        >
          {mode === 'login' ? 'Mag‑register' : 'Mag-login'}
        </button>
      </header>
