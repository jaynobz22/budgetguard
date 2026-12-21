import { useState, useEffect } from 'react'
import BudgetGuardHeader from './components/Header'
import BudgetGuardrail from './components/BudgetGuardrail'
import VoiceInput from './components/VoiceInput'
import ManualAdd from './components/ManualAdd'
import CartList from './components/CartList'
import ConfirmationBar from './components/ConfirmationBar'
import LandingPage from './components/LandingPage'
import AuthView from './components/AuthView'
import { getActiveStore } from './lib/priceStore'
import authStore from './lib/authStore'
import { playDetectBeep } from './utils/feedbackSound'

const BUDGET_DEFAULT = 3000
const WARNING_BUFFER_DEFAULT = 2900

// Safe read of budgetGuard localStorage (handles missing/invalid data gracefully)
function safeRead(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function App() {
  // Every hook runs on every render, before any early return.
  const [authScreen, setAuthScreen] = useState('landing')
  const [sessionUser, setSessionUser] = useState(() => authStore.getSessionUser())

  const [budget, setBudget] = useState(BUDGET_DEFAULT)
  const [warningBuffer, setWarningBuffer] = useState(WARNING_BUFFER_DEFAULT)
  const [cart, setCart] = useState([])
  const [pending, setPending] = useState(null)
  const [confirming, setConfirming] = useState(false)

  // Load saved state from localStorage
  useEffect(() => {
    const saved = safeRead('budgetGuard')
    if (typeof saved.budget === 'number') setBudget(saved.budget)
    if (typeof saved.warningBuffer === 'number') setWarningBuffer(saved.warningBuffer)
    if (Array.isArray(saved.cart)) setCart(saved.cart)
  }, [])

  // Sync session user from authStore
  useEffect(() => {
    setSessionUser(authStore.getSessionUser())
  }, [])

  // Persist only while signed in, so a signed-out render cannot wipe saved data
  useEffect(() => {
    if (!sessionUser) return
    localStorage.setItem('budgetGuard', JSON.stringify({ budget, warningBuffer, cart }))
  }, [budget, warningBuffer, cart, sessionUser])

  const user = sessionUser

  if (!user) {
    switch (authScreen) {
      case 'login':
        return <AuthView initialMode="login" onSuccess={() => setSessionUser(authStore.getSessionUser())} />
      case 'register':
        return <AuthView initialMode="register" onSuccess={() => setSessionUser(authStore.getSessionUser())} />
      default:
        return (
          <LandingPage
            onRegister={() => setAuthScreen('register')}
            onLogin={() => setAuthScreen('login')}
          />
        )
    }
  }

  const runningTotal = cart.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0)

  // Ensure correct precedence: subtotal + (taxEnabled ? subtotal * (taxRate / 100) : 0)
  const taxEnabled = false
  const taxRate = 0
  const subtotal = runningTotal
  const totalWithTax = subtotal + (taxEnabled ? subtotal * (taxRate / 100) : 0)

  const progressColor =
    runningTotal >= budget
      ? 'red-500'
      : runningTotal >= warningBuffer
        ? 'amber-500'
        : 'green-500'

  const addItem = (name, qty, unitPrice, unit = 'pcs') => {
    const subtotal = Math.round(qty * unitPrice * 100) / 100
    const newItem = { id: Date.now(), name, qty, unitPrice, unit, subtotal }
    playDetectBeep('success')
    setCart(prev => [...prev, newItem])
    setPending({ item: name, qty, unitPrice, unit, subtotal, newItem })
    setConfirming(true)

    const timer = setTimeout(() => {
      setConfirming(false)
      setPending(null)
    }, 3000)
    return () => clearTimeout(timer)
  }

  const removeLastItem = () => {
    setCart(prev => prev.slice(0, -1))
  }

  const deleteItem = id => setCart(prev => prev.filter(it => it.id !== id))
  const incrementQty = id => {
    setCart(
      prev =>
        prev.map(it =>
          it.id === id ? { ...it, qty: it.qty + 1, subtotal: Math.round((it.qty + 1) * it.unitPrice * 100) / 100 } : it
        )
    )
  }
  const decrementQty = id => {
    setCart(
      prev =>
        prev.map(it =>
          it.id === id && it.qty > 0.1
            ? { ...it, qty: Math.round((it.qty - 1) * 100) / 100, subtotal: Math.round((it.qty - 1) * it.unitPrice * 100) / 100 }
            : it
        )
    )
  }
  const multiplyQty10 = id => {
    setCart(
      prev =>
        prev.map(it =>
          it.id === id ? { ...it, qty: it.qty * 10, subtotal: Math.round((it.qty * 10) * it.unitPrice * 100) / 100 } : it
        )
    )
  }

  const clearCart = () => {
    if (window.confirm('Clear all items from cart?')) {
      setCart([])
    }
  }

  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-28 overflow-x-hidden min-w-0 min-h-screen bg-emerald-50/70 text-emerald-950 font-sans">
      <BudgetGuardHeader />

      {/* Member bar with plan badge, upgrade and logout */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-2xl border border-emerald-100 shadow-sm p-2 mb-3 min-w-0">
        <div className="min-w-0">
          <div className="text-xs text-slate-600">Signed in as</div>
          <div className="text-sm font-semibold text-emerald-950 truncate">{user.fullName}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-2 py-1 rounded-lg text-xs font-semibold border ${user.plan === 'paid' ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-emerald-50 text-slate-600 border-emerald-200'}`}>
            {user.plan === 'paid' ? 'PAID · PRO' : 'FREE'}
          </span>
          {user.plan !== 'paid' && (
            <button
              onClick={() => authStore.updateUserPlan('paid')}
              className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Upgrade to Pro
            </button>
          )}
          <button
            onClick={async () => {
              await authStore.logoutUser()
              setSessionUser(null)
              setAuthScreen('landing')
            }}
            className="px-2 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs font-semibold"
          >
            Logout
          </button>
        </div>
      </div>

      <BudgetGuardrail
        budget={budget}
        warningBuffer={warningBuffer}
        runningTotal={runningTotal}
        progressColor={progressColor}
        setBudget={setBudget}
        setWarningBuffer={setWarningBuffer}
        activeStore={getActiveStore()}
      />

      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <VoiceInput onAddItem={addItem} onUndo={removeLastItem} plan={user?.plan || 'free'} />
            <ManualAdd onAdd={addItem} />
          </div>

          <div className="space-y-4">
            <ConfirmationBar pending={pending} onSave={() => setConfirming(false)} onRetry={() => setPending(null)} />
            <CartList
              cart={cart}
              onDelete={deleteItem}
              onIncrement={incrementQty}
              onDecrement={decrementQty}
              onMultiply10={multiplyQty10}
            />
            <button
              onClick={clearCart}
              className="w-full bg-red-100 text-red-800 py-2 rounded hover:bg-red-200 text-sm font-medium"
            >
              Clear Cart
            </button>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-sm border-t border-emerald-100 p-3 shadow-sm z-40 min-w-0">
        <div className="flex justify-between items-end gap-2">
          <div>
            <div className="text-xs text-slate-600 font-medium">Total:</div>
            <div className="text-lg font-bold tabular-nums text-emerald-700">₱{runningTotal.toFixed(2)}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-600 font-medium">Remaining Budget:</div>
            <div className="text-lg font-bold tabular-nums">
              {runningTotal >= budget ? <span className="text-red-600">₱0.00</span> : <span className="text-emerald-700">₱{Math.max(0, budget - runningTotal).toFixed(2)}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
