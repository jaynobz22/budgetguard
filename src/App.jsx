import { prependCartItem, undoNewestItem } from './lib/cart-order.mjs'
import { mergeShoppingState, shelfTotal } from './lib/number-entry.mjs'
import { captureReferral } from './lib/referral.mjs'
import AffiliatePanel from './components/AffiliatePanel'
import { useState, useEffect, useRef } from 'react'
import BudgetGuardHeader from './components/Header'
import BudgetGuardrail from './components/BudgetGuardrail'
import VoiceInput from './components/VoiceInput'
import { OfflineNotice } from './components/OfflineHelp'
import ManualAdd from './components/ManualAdd'
import CartList from './components/CartList'
import ConfirmationBar from './components/ConfirmationBar'
import LandingPage from './components/LandingPage'
import SmartAIBanner from './components/SmartAIBanner'
import SmartAIScanner from './components/SmartAIScanner'
import SmartAIVoice from './components/SmartAIVoice'
import AuthView from './components/AuthView'
import BottomTabs from './components/BottomTabs'
import HelpPages, { HelpSubTabs, LegalSubTabs, useHelpPath, HelpFooter } from './components/HelpPages'
import PricesPanel from './components/PricesPanel'
import SubscriptionPanel, { PaymentAdmin } from './components/SubscriptionPanel'
import SettingsBar from './components/SettingsBar'
import ResellerPanel from './components/ResellerPanel'
import PurchaseHistory, { SavePurchase } from './components/PurchaseHistory'
import StorePanel, { StockFromCart } from './components/StorePanel'
import { DEFAULT_RESELLER } from './lib/reseller.mjs'
import { canUse } from '../payments/rules.mjs'
import { getActiveStore, setActiveStore, STORE_CHANGED_EVENT } from './lib/priceStore'
import authStore from './lib/authStore'
import { playDetectBeep } from './utils/feedbackSound'
import { useLocale } from './lib/LocaleContext'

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
  const { t, formatCurrency } = useLocale()
  // Every hook runs on every render, before any early return.
  const [activeTab, setActiveTab] = useState('cart')
  const [cartMode, setCartMode] = useState('shop')
  const [shoppingTool, setShoppingTool] = useState('voice')
  const [accountSubTab, setAccountSubTab] = useState('profile')
  const [authScreen, setAuthScreen] = useState(() => captureReferral() ? 'register' : 'landing')
  const [sessionUser, setSessionUser] = useState(() => authStore.getSessionUser())

  const [budget, setBudget] = useState(() => { const b = safeRead('budgetGuard').budget; return typeof b === 'number' ? b : BUDGET_DEFAULT })
  const [warningBuffer, setWarningBuffer] = useState(() => { const w = safeRead('budgetGuard').warningBuffer; return typeof w === 'number' ? w : WARNING_BUFFER_DEFAULT })
  const [activeStore, setActiveStoreState] = useState(getActiveStore)
  const [cart, setCart] = useState([])
  const [reseller, setReseller] = useState(() => ({ ...DEFAULT_RESELLER }))
  const [pending, setPending] = useState(null)
  const [requestedPlan, setRequestedPlan] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [cartSynced, setCartSynced] = useState(false)
  const syncTimer = useRef(null)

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
    const refresh = () => {
      if (!navigator.onLine) return;
      return authStore.refreshSession().then(u => { if (mounted) setSessionUser(u) }).catch(() => { if (mounted && navigator.onLine) setSessionUser(u => u ? {...u, plan: 'free'} : null) });
    };
    refresh(); window.addEventListener('focus', refresh); window.addEventListener('online', refresh);
    return () => { mounted = false; window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh) };
  }, [])

  // Persist only while signed in, so a signed-out render cannot wipe saved data
  useEffect(() => {
    if (!sessionUser) return
    mergeShoppingState(localStorage, { budget, warningBuffer, cart })
  }, [budget, warningBuffer, cart, sessionUser])

  const user = sessionUser
  const refreshSession = async () => {
    try { const refreshed = await authStore.refreshSession(); if (refreshed) setSessionUser(refreshed) } catch {}
  }
  // The signed-in cart also lives in Neon so AI and manual items survive a device change.
  useEffect(() => {
    let cancelled = false; setCartSynced(false)
    if (!sessionUser) return
    const token = localStorage.getItem('budgetGuard_token') || ''
    fetch('/api/cart', { cache: 'no-store', headers: { authorization: `Bearer ${token}` } })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Cart unavailable'); return data })
      .then(data => {
        if (cancelled) return
        setCart(local => {
          const merged = new Map((data.items || []).map(item => {
            const unitPrice = Number(item.unitPrice ?? item.price) || 0
            return [item.id, { ...item, unitPrice, subtotal: Math.round(Number(item.qty) * unitPrice * 100) / 100, fromServer: true }]
          }))
          local.forEach(item => merged.set(item.id, item))
          return [...local, ...[...merged.values()].filter(item => !local.some(existing => existing.id === item.id))]
        }); setCartSynced(true)
      }).catch(() => { if (!cancelled) setCartSynced(false) })
    return () => { cancelled = true }
  }, [sessionUser?.email])
  useEffect(() => {
    if (!sessionUser || !cartSynced) return
    const token = localStorage.getItem('budgetGuard_token') || ''
    clearTimeout(syncTimer.current)
    syncTimer.current = setTimeout(() => {
      const items = cart.filter(i => i.id && i.name && Number(i.qty) > 0 && Number(i.unitPrice ?? i.price) >= 0).map(i => ({ id: i.id, name: i.name, qty: Number(i.qty), price: Number(i.unitPrice ?? i.price), unit: i.unit || 'pcs' }))
      fetch('/api/cart', { method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ items }) }).catch(() => {})
    }, 350)
    return () => clearTimeout(syncTimer.current)
  }, [cart, sessionUser?.email, cartSynced])

  if (helpPath === '/payment-admin') return <PaymentAdmin user={user} />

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

  // A gated feature sends the shopper to Buy Credits with the selected pack pop-up.
  const upgrade = pack => { setRequestedPlan(pack || 'negosyo'); setAccountSubTab('profile'); setActiveTab('account') }
  const canVoice = canUse(user, 'voice')
  const canHistory = canUse(user, 'history')
  const canResell = canUse(user, 'reseller')
  const canStore = canUse(user, 'store')
  const aiAllowed = canUse(user, 'ai_voice')
  const inStore = activeTab === 'cart' && cartMode === 'store'
  // Items running low in the store go back on the shopping list at their last capital price.
  const restock = list => {
    setCart(prev => [...list.filter(i => !prev.some(it => it.name.toLowerCase() === i.name.toLowerCase()))
      .map(i => ({ id: crypto.randomUUID(), name: i.name, qty: 1, unitPrice: i.cost, unit: i.unit || 'pcs', subtotal: i.cost })), ...prev])
    setCartMode('shop')
  }
  // Reseller estimates stay off for anyone without Premium, even if it was on before the plan ended.
  const resellerSettings = canResell ? reseller : { ...reseller, enabled: false }
  const applyVoiceSettings = settings => {
    if (!settings) return
    if (settings.budget !== undefined) setBudget(settings.budget)
    if (settings.warningBuffer !== undefined) setWarningBuffer(settings.warningBuffer)
    if (settings.storeName !== undefined) setActiveStore(settings.storeName)
    if (canResell && (settings.resellerEnabled !== undefined || settings.cashMarkup !== undefined || settings.creditExtra !== undefined)) {
      setReseller(prev => ({
        ...prev,
        ...(settings.resellerEnabled !== undefined ? { enabled: settings.resellerEnabled } : {}),
        ...(settings.cashMarkup !== undefined ? { cashMarkup: settings.cashMarkup } : {}),
        ...(settings.creditExtra !== undefined ? { creditExtra: settings.creditExtra } : {}),
      }))
    }
  }

  const runningTotal = shelfTotal(cart)

  const hasBudget = budget > 0
  const progressColor =
    hasBudget && runningTotal >= budget
      ? 'red-500'
      : hasBudget && warningBuffer > 0 && runningTotal >= warningBuffer
        ? 'amber-500'
        : 'accent'

  // quiet: the voice buddy plays its own beep for this item
  const addItem = (name, qty, unitPrice, unit = 'pcs', quiet = false) => {
    const subtotal = Math.round(qty * unitPrice * 100) / 100
    const newItem = { id: crypto.randomUUID(), name, qty, unitPrice, unit, subtotal }
    if (!quiet) playDetectBeep('success')
    setCart(prev => prependCartItem(prev, newItem))
    setPending({ item: name, qty, unitPrice, unit, subtotal, newItem })
    setConfirming(true)

    const timer = setTimeout(() => {
      setConfirming(false)
      setPending(null)
    }, 3000)
    return () => clearTimeout(timer)
  }

  // Answers false when there was nothing to remove, so voice can say so.
  const removeLastItem = () => {
    const had = cart.length > 0
    setCart(undoNewestItem)
    return had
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
    <>
    <div className="w-full max-w-md mx-auto px-3.5 pb-44 overflow-x-hidden min-w-0 min-h-screen bg-app text-ink font-sans">
      <BudgetGuardHeader user={user} />
      <OfflineNotice />
      <SmartAIBanner user={user} onUpgrade={() => upgrade('negosyo')} />

      {activeTab === 'account' && (
        <section aria-label={t('Account settings')}>
          <h2 className="bg-panel-title">{t('Account')}</h2>
          <div className="bg-subtabs bg-subtabs-5 mb-4" role="tablist" aria-label={t('Account sections')}>
            {[
              ['profile', t('Buy Credits')],
              ['history', t('History')],
              ['affiliate', t('Affiliate')],
              ['settings', t('Settings')],
              ['help', t('Guide & FAQ')],
              ['legal', t('Legal')],
              ...(user.isPaymentAdmin === true ? [['admin', t('Admin Payments')]] : []),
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
                  <div className="text-xs text-soft">{t('Signed in as')}</div>
                  <div className="text-sm font-semibold text-ink truncate">{user.fullName}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-1 rounded-lg text-xs font-semibold border ${canVoice ? 'bg-panel text-accent-bright border-accent' : 'bg-inset text-soft border-edge'}`}>
                    {user?.unlimitedCredits ? t('UNLI CREDITS') : `${Number(user?.credits || 0).toLocaleString('en-PH')} ${t('CREDITS')}`}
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
                    {t('Logout')}
                  </button>
                </div>
              </div>
              <SubscriptionPanel user={user} onUser={setSessionUser} requestedPlan={requestedPlan} onRequestHandled={() => setRequestedPlan(null)} />
            </>
          )}

          {accountSubTab === 'history' && <PurchaseHistory isPro={canHistory} onUpgrade={() => upgrade('negosyo')} />}
          {accountSubTab === 'affiliate' && <AffiliatePanel user={user} onUpgrade={() => upgrade('starter')} />}
          {accountSubTab === 'admin' && <PaymentAdmin user={user} embedded />}
          {accountSubTab === 'settings' && <SettingsBar />}
          {accountSubTab === 'help' && <HelpSubTabs />}
          {accountSubTab === 'legal' && <LegalSubTabs />}
          <HelpFooter />
        </section>
      )}

      {activeTab === 'cart' && <div className="bg-subtabs bg-subtabs-2 mt-3" role="tablist" aria-label={t('Shopping tools')}>
        <button type="button" role="tab" aria-selected={cartMode === 'shop'} onClick={() => setCartMode('shop')}>{t('Shopping')}</button>
        <button type="button" role="tab" aria-selected={cartMode === 'store'} onClick={() => setCartMode('store')}>{t('My Store')}</button>
      </div>}
      {inStore && <StorePanel allowed={canStore} reseller={reseller} onUpgrade={() => upgrade('negosyo')} onRestock={restock} aiAllowed={aiAllowed} unlimitedCredits={user.unlimitedCredits === true} onAiUpgrade={() => upgrade('negosyo')} onUsage={refreshSession} />}

      {activeTab === 'cart' && cartMode === 'shop' && <>
      <BudgetGuardrail
        budget={budget}
        warningBuffer={warningBuffer}
        runningTotal={runningTotal}
        progressColor={progressColor}
        setBudget={setBudget}
        setWarningBuffer={setWarningBuffer}
        activeStore={activeStore}
      />

      <details className="bg-shopping-options">
        <summary>{t('Reseller selling prices')}</summary>
        <ResellerPanel settings={resellerSettings} onChange={setReseller} cart={cart} locked={!canResell} onUpgrade={() => upgrade('negosyo')} />
      </details>

      <div className="bg-shopping-workspace">
          <div className="bg-subtabs bg-subtabs-grid" role="tablist" aria-label={t('Shopping tools')}>
            {[['voice', t('Voice')], ['scan', t('Scan')], ['manual', t('Manual')]].map(([id, label]) => (
              <button key={id} type="button" role="tab" id={`tool-${id}`} aria-controls={`panel-${id}`}
                aria-selected={shoppingTool === id} onClick={() => setShoppingTool(id)}>{label}</button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${shoppingTool}`} aria-labelledby={`tool-${shoppingTool}`}>
            {shoppingTool === 'voice' && (
              <SmartAIVoice allowed={aiAllowed} unlimitedCredits={user.unlimitedCredits === true} mode="cart" reseller={resellerSettings} onUpgrade={() => upgrade('negosyo')} onUsage={refreshSession} onApplySettings={applyVoiceSettings} onCartItems={items => items.forEach(i => addItem(i.name, i.qty, i.unitPrice, i.unit, true))} />
            )}
            {shoppingTool === 'scan' && <>
            <SmartAIScanner allowed={canUse(user, 'ai_camera')} unlimitedCredits={user.unlimitedCredits === true} canStore={canStore} reseller={reseller}
              onUpgrade={() => upgrade('negosyo')} onUsage={refreshSession}
              onCartItems={items => items.forEach(i => addItem(i.name, i.qty, i.unitPrice, i.unit))} />
            <ManualAdd scanOnly onAdd={addItem} />
            </>}
            <div hidden={shoppingTool !== 'manual'}><ManualAdd onAdd={addItem} showBarcode={false} /></div>
          </div>

          <div className="space-y-4">
            <CartList
              cart={cart}
              reseller={resellerSettings}
              onDelete={deleteItem}
              onIncrement={incrementQty}
              onDecrement={decrementQty}
              onMultiply10={multiplyQty10}
            />
            <ConfirmationBar pending={pending} onSave={() => setConfirming(false)} onRetry={() => setPending(null)} />
            {canStore && <StockFromCart cart={cart} reseller={reseller} onOpenStore={() => setCartMode('store')} />}
            <SavePurchase
              cart={cart}
              total={runningTotal}
              isPro={canHistory}
              unlimitedCredits={user.unlimitedCredits === true}
              aiUsedInSession={user.aiUsedInSession === true}
              defaultStore={activeStore}
              onSaved={() => { setCart([]); refreshSession() }}
              onUpgrade={() => upgrade('negosyo')}
              onViewHistory={() => { setAccountSubTab('history'); setActiveTab('account') }}
            />
            <button
              onClick={clearCart}
              className="w-full bg-inset border border-edge text-danger py-2 rounded hover:bg-panel text-sm font-medium"
            >
              Clear Cart
            </button>
          </div>
      </div>

      </>}
      {activeTab === 'scan' && <div className="bg-shopping-panel"><ManualAdd scanOnly onAdd={addItem} /></div>}
      {activeTab === 'prices' && <PricesPanel />}

    </div>
    <footer className="bg-app-footer">
      {activeTab !== 'account' && !inStore && <div className="bg-total-dock" role="region" aria-label="Shopping totals">
        <div className="flex justify-between items-end gap-2">
          <div>
            <div className="text-xs text-soft font-medium">{t('Total:')}</div>
            <div className="text-lg font-bold tabular-nums text-accent-bright">{formatCurrency(runningTotal)}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-soft font-medium">{t('Remaining Budget:')}</div>
            <div className="text-lg font-bold tabular-nums">
              {!hasBudget ? <span className="text-soft">{t('Not set')}</span> : runningTotal >= budget ? <span className="text-danger">{formatCurrency(0)}</span> : <span className="text-ink">{formatCurrency(Math.max(0, budget - runningTotal))}</span>}
            </div>
          </div>
        </div>
      </div>}
      <BottomTabs active={activeTab} onChange={setActiveTab} />
    </footer>
    </>
  )
}

export default App
