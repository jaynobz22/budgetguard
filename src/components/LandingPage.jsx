import React from 'react'
import authStore from '../lib/authStore'

export default function LandingPage({ onRegister, onLogin }) {
  const handleRegister = async () => {
    const fullName = document.getElementById('reg-fullname').value.trim()
    const email = document.getElementById('reg-email').value.trim()
    const password = document.getElementById('reg-password').value.trim()
    const plan = document.querySelector('input[name="reg-plan"]:checked')?.value || 'free'
    if (!fullName || !email || !password) {
      alert('Please fill all fields.')
      return
    }
    try {
      await authStore.registerUser({ fullName, email, password, plan })
      window.location.hash = '#/dashboard'
    } catch (e) {
      alert(e.message || 'Registration failed.')
    }
  }

  const handleLogin = async () => {
    const email = document.getElementById('login-email').value.trim()
    const password = document.getElementById('login-password').value.trim()
    if (!email || !password) {
      alert('Enter email and password.')
      return
    }
    try {
      await authStore.loginUser({ email, password })
      window.location.hash = '#/dashboard'
    } catch (e) {
      alert(e.message || 'Login failed.')
    }
  }

  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-28 overflow-x-hidden min-w-0 min-h-screen bg-emerald-50/70 text-emerald-950 font-sans">
      <header className="bg-emerald-100 border-b border-emerald-200 py-2 px-3 flex items-center justify-between min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/budgetguard-icon.svg" alt="" className="w-9 h-9 shrink-0" />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-extrabold tracking-tight">
              <span className="text-[#1852D6]">Budget</span>
              <span className="text-[#05A86B]">Guard</span>
            </span>
            <p className="text-xs text-emerald-600">Check Before You Pay</p>
          </div>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" className="shrink-0">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <h1 className="text-lg font-bold text-emerald-700 truncate">BudgetGuard</h1>
        </div>
      </header>

      <main className="px-3.5 py-6">
        <h2 className="text-2xl font-bold text-emerald-700">Your smart budget companion</h2>
        <p className="text-sm text-emerald-600 mt-1">Scan or say the total before checkout.</p>
      </main>

      {/* Free vs Paid (Pro) comparison */}
      <div className="px-3.5 space-y-4">
        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-4 min-w-0">
          <h3 className="text-sm font-semibold text-emerald-700 mb-2">Free (₱0)</h3>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li>Barcode price scan</li>
            <li>Branch price memory</li>
            <li>Manual item & qty entry (pcs / kg / lb)</li>
            <li>Budget guardrail bar</li>
            <li>Live beep feedback</li>
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-4 min-w-0">
          <h3 className="text-sm font-semibold text-emerald-700 mb-2">Paid / Pro (₱149 one‑time)</h3>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li>All of the Free features</li>
            <li>Hands‑free Voice‑to‑Cart (Item · Qty · Price at Item · Price · Qty Palengke mode)</li>
          </ul>
        </div>
      </div>

      {/* CTA Buttons */}
      <div className="px-3.5 pt-4 space-y-2.5">
        <button
          type="button"
          onClick={handleRegister}
          className="w-full bg-emerald-600 text-white py-2.5 rounded-lg text-sm font-semibold min-h-[46px]"
        >
          Create Account
        </button>
        <button
          type="button"
          onClick={handleLogin}
          className="w-full bg-white border border-emerald-300 text-emerald-700 py-2.5 rounded-lg text-sm font-semibold min-h-[46px]"
        >
          Login
        </button>
      </div>
    </div>
  )
}
