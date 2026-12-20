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

      <main className="px-3.5 py-6">
        <h2 className="text-2xl font-bold text-emerald-700 mb-4">
          {mode === 'login' ? 'Mag‑login' : 'Mag‑register'}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-3 min-w-0">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  placeholder="Enter your full name"
                />
              </div>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Password</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  placeholder="Create a password"
                />
              </div>
              <div className="flex gap-2">
                <label className="flex items-center gap-1">
                  <input type="radio" name="reg-plan" value="free" checked={form.plan === 'free'} onChange={(e) => setForm({ ...form, plan: e.target.value })} className="rounded w-4 h-4" />
                  Free
                </label>
                <label className="flex items-center gap-1">
                  <input type="radio" name="reg-plan" value="paid" checked={form.plan === 'paid'} onChange={(e) => setForm({ ...form, plan: e.target.value })} className="rounded w-4 h-4" />
                  Paid (Pro demo)
                </label>
              </div>
            </>
          )}

          {mode === 'login' && (
            <>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400" placeholder="email@example.com" />
              </div>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Password</label>
                <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400" placeholder="Enter your password" />
              </div>
            </>
          )}

          <button type="submit" className="w-full bg-emerald-600 text-white py-2.5 rounded-lg text-sm font-semibold min-h-[46px]">
            {mode === 'login' ? 'Mag‑login' : 'Gumawa ng Account'}
          </button>
        </form>
      </main>
    </div>
  )
}
