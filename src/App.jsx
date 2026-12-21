import { useState, useEffect } from 'react'
import BudgetGuardHeader from './components/Header'
import BudgetGuardrail from './components/BudgetGuardrail'
import VoiceInput from './components/VoiceInput'
import ManualAdd from './components/ManualAdd'
import CartList from './components/CartList'
import ConfirmationBar from './components/ConfirmationBar'
import LandingPage from './components/LandingPage'
import AuthView from './components/AuthView'
import BottomTabs from './components/BottomTabs'
import HelpPages, { HelpSubTabs, LegalSubTabs, useHelpPath } from './components/HelpPages'
import PricesPanel from './components/PricesPanel'
import SubscriptionPanel, { PaymentAdmin } from './components/SubscriptionPanel'
import SettingsBar from './components/SettingsBar'
import ResellerPanel from './components/ResellerPanel'
import PurchaseHistory, { SavePurchase } from './components/PurchaseHistory'
import { DEFAULT_RESELLER } from './lib/reseller.mjs'
import { canUse } from '../payments/rules.mjs'
import { getActiveStore, STORE_CHANGED_EVENT } from './lib/priceStore'
import authStore from './lib/authStore'
import { playDetectBeep } from './utils/feedbackSound'

// No preset budget: 0 means the shopper has not set one yet
const BUDGET_DEFAULT = 0
const WARNING_BUFFER_DEFAULT = 0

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
  const helpPath = useHelpPath()
  // Every hook runs on every render, before any early return.
  const [activeTab, setActiveTab] = useState('cart')
  const [accountSubTab, setAccountSubTab] = useState('profile')
  const [authScreen, setAuthScreen] = useState('landing')
  const [sessionUser, setSessionUser] = useState(() => authStore.getSessionUser())

  const [budget, setBudget] = useState(() => { const b = safeRead('budgetGuard').budget; return typeof b === 'number' ? b : BUDGET_DEFAULT })
  const [warningBuffer, setWarningBuffer] = useState(() => { const w = safeRead('budgetGuard').warningBuffer; return typeof w === 'number' ? w : WARNING_BUFFER_DEFAULT })
  const [activeStore, setActiveStoreState] = useState(getActiveStore)
  const [cart, setCart] = useState([])
  const [reseller, setReseller] = useState(() => ({ ...DEFAULT_RESELLER }))
  const [pending, setPending] = useState(null)
  const [requestedPlan, setRequestedPlan] = useState(null)
  const [confirming, setConfirming] = useState(false)

  // Load saved state from localStorage
  useEffect(() => {
    const saved = safeRead('budgetGuard')
    if (typeof saved.budget === 'number') setBudget(saved.budget)
    if (typeof saved.warningBuffer === 'number') setWarningBuffer(saved.warningBuffer)
    if (Array.isArray(saved.cart)) setCart(saved.cart)
  }, [])

  // Keep the store name current wherever it is typed (Cart, Scan or Prices)
  useEffect(() => {
    const sync = () => setActiveStoreState(getActiveStore())
    window.addEventListener(STORE_CHANGED_EVENT, sync)
    return () => window.removeEventListener(STORE_CHANGED_EVENT, sync)
  }, [])

  // Sync session user from authStore
  useEffect(() => {
    let mounted = true;
    const refresh = () => authStore.refreshSession().then(u => { if (mounted) setSessionUser(u) }).catch(() => { if (mounted) setSessionUser(u => u ? {...u, plan: 'free'} : null) });
    refresh(); window.addEventListener('focus', refresh);
    return () => { mounted = false; window.removeEventListener('focus', refresh) };
  }, [])

  // Persist only while signed in, so a signed-out render cannot wipe saved data
  useEffect(() => {
    if (!sessionUser) return
    localStorage.setItem('budgetGuard', JSON.stringify({ budget, warningBuffer, cart }))
  }, [budget, warningBuffer, cart, sessionUser])

  const user = sessionUser

  if (helpPath === '/payment-admin') return <PaymentAdmin />

  if (helpPath !== '/') return <HelpPages path={helpPath} />

  if (!user) {
    switch (authScreen) {
      case 'login':
        return <AuthView initialMode="login" onSuccess={() => setSessionUser(authStore.getSessionUser())} onBack={() => setAuthScreen('landing')} />
      case 'register':
        return <AuthView initialMode="register" onSuccess={() => setSessionUser(authStore.getSessionUser())} onBack={() => setAuthScreen('landing')} />
      default:
        return (
          <LandingPage
            onRegister={() => setAuthScreen('register')}
            onLogin={() => setAuthScreen('login')}
          />
        )
    }
  }

  // A locked feature sends the shopper to Plans with the payment pop-up for that plan.
  const upgrade = plan => { setRequestedPlan(plan); setAccountSubTab('profile'); setActiveTab('account') }
  const canVoice = canUse(user.plan, 'voice')
  const canHistory = canUse(user.plan, 'history')
  const canResell = canUse(user.plan, 'reseller')
  // Reseller estimates stay off for anyone without Premium, even if it was on before the plan ended.
  const resellerSettings = canResell ? reseller : { ...reseller, enabled: false }

  const runningTotal = cart.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0)

  // Ensure correct precedence: subtotal + (taxEnabled ? subtotal * (taxRate / 100) : 0)
  const taxEnabled = false
  const taxRate = 0
  const subtotal = runningTotal
  const totalWithTax = subtotal + (taxEnabled ? subtotal * (taxRate / 100) : 0)

  const hasBudget = budget > 0
  const progressColor =
    hasBudget && runningTotal >= budget
      ? 'red-500'
      : hasBudget && warningBuffer > 0 && runningTotal >= warningBuffer
        ? 'amber-500'
        : 'accent'

  const addItem = (name, qty, unitPrice, unit = 'pcs') => {
    const subtotal = Math.round(qty * unitPrice * 100) / 100
    const newItem = { id: crypto.randomUUID(), name, qty, unitPrice, unit, subtotal }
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
    <div className="w-full max-w-md mx-auto px-3.5 pb-44 overflow-x-hidden min-w-0 min-h-screen bg-app text-ink font-sans">
      <BudgetGuardHeader />

      {activeTab === 'account' && (
        <section aria-label="Account settings">
          <h2 className="bg-panel-title">Account</h2>
          <div className="bg-subtabs bg-subtabs-5 mb-4" role="tablist" aria-label="Account sections">
            {[
              ['profile', 'Plans'],
              ['history', 'History'],
              ['settings', 'Settings'],
              ['help', 'Guide & FAQ'],
              ['legal', 'Legal'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={accountSubTab === id}
                onClick={() => setAccountSubTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {accountSubTab === 'profile' && (
            <>
              <div className="flex items-center justify-between gap-2 bg-panel rounded-2xl border border-edge shadow-sm p-3 mb-3 min-w-0">
                <div className="min-w-0">
                  <div className="text-xs text-soft">Signed in as</div>
                  <div className="text-sm font-semibold text-ink truncate">{user.fullName}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-1 rounded-lg text-xs font-semibold border ${canVoice ? 'bg-panel text-accent-bright border-accent' : 'bg-inset text-soft border-edge'}`}>
                    {user.plan === 'premium' ? 'PREMIUM' : user.plan === 'pro' ? 'PRO' : 'FREE'}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await authStore.logoutUser()
                      setSessionUser(null)
                      setAuthScreen('landing')
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-panel border border-edge text-accent-bright text-xs font-semibold"
                  >
                    Logout
                  </button>
                </div>
              </div>
              <SubscriptionPanel user={user} onUser={setSessionUser} requestedPlan={requestedPlan} onRequestHandled={() => setRequestedPlan(null)} />
            </>
          )}

          {accountSubTab === 'history' && <PurchaseHistory isPro={canHistory} onUpgrade={() => upgrade('pro')} />}
          {accountSubTab === 'settings' && <SettingsBar />}
          {accountSubTab === 'help' && <HelpSubTabs />}
          {accountSubTab === 'legal' && <LegalSubTabs />}
        </section>
      )}

      {activeTab === 'cart' && <>
      <BudgetGuardrail
        budget={budget}
        warningBuffer={warningBuffer}
        runningTotal={runningTotal}
        progressColor={progressColor}
        setBudget={setBudget}
        setWarningBuffer={setWarningBuffer}
        activeStore={activeStore}
      />

      <ResellerPanel settings={resellerSettings} onChange={setReseller} cart={cart} locked={!canResell} onUpgrade={() => upgrade('premium')} />

      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <VoiceInput onAddItem={addItem} onUndo={removeLastItem} allowed={canVoice} onUpgrade={() => upgrade('pro')} />
            <ManualAdd onAdd={addItem} />
          </div>

          <div className="space-y-4">
            <ConfirmationBar pending={pending} onSave={() => setConfirming(false)} onRetry={() => setPending(null)} />
            <CartList
              cart={cart}
              reseller={resellerSettings}
              onDelete={deleteItem}
              onIncrement={incrementQty}
              onDecrement={decrementQty}
              onMultiply10={multiplyQty10}
            />
            <SavePurchase
              cart={cart}
              total={runningTotal}
              isPro={canHistory}
              defaultStore={activeStore}
              onSaved={() => setCart([])}
              onUpgrade={() => upgrade('pro')}
              onViewHistory={() => { setAccountSubTab('history'); setActiveTab('account') }}
            />
            <button
              onClick={clearCart}
              className="w-full bg-red-500/15 text-red-300 py-2 rounded hover:bg-red-500/25 text-sm font-medium"
            >
              Clear Cart
            </button>
          </div>
        </div>
      </div>

      </>}
      {activeTab === 'scan' && <div className="bg-shopping-panel"><ManualAdd scanOnly onAdd={addItem} /></div>}
      {activeTab === 'prices' && <PricesPanel />}

      {activeTab !== 'account' && <div className="bg-total-dock fixed bottom-0 left-0 right-0 bg-panel/95 backdrop-blur-sm border-t border-edge p-3 shadow-sm z-40 min-w-0">
        <div className="flex justify-between items-end gap-2">
          <div>
            <div className="text-xs text-soft font-medium">Total:</div>
            <div className="text-lg font-bold tabular-nums text-accent-bright">₱{runningTotal.toFixed(2)}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-soft font-medium">Remaining Budget:</div>
            <div className="text-lg font-bold tabular-nums">
              {!hasBudget ? <span className="text-soft">Not set</span> : runningTotal >= budget ? <span className="text-red-400">₱0.00</span> : <span className="text-accent-bright">₱{Math.max(0, budget - runningTotal).toFixed(2)}</span>}
            </div>
          </div>
        </div>
      </div>}
      <BottomTabs active={activeTab} onChange={setActiveTab} />
    </div>
  )
}

export default App
