import { useState } from 'react'
import { getActiveStore, setActiveStore } from '../lib/priceStore'

const CURRENCY_SYMBOLS = { PHP: '₱', EUR: '€', GBP: '£', JPY: '¥', SGD: 'S$', AUD: 'A$', CAD: 'CA$', USD: '$' }

export default function BudgetGuardrail({
  budget,
  warningBuffer,
  runningTotal,
  progressColor,
  setBudget,
  setWarningBuffer,
  activeStore,
}) {

  const pct = Math.min(100, Math.max(0, (runningTotal / budget) * 100))

  // Read currency/tax from localStorage (no context dependency changes)
  const stored = (() => {
    try {
      const raw = localStorage.getItem('budgetGuard')
      if (!raw) return {}
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  })()

  const symbol = CURRENCY_SYMBOLS[stored.currency] || CURRENCY_SYMBOLS.PHP
  const taxEnabled = stored.taxEnabled === 'true'
  const taxRate = parseFloat(stored.taxRate) || 0
  const tax = taxEnabled ? runningTotal * (taxRate / 100) : 0
  const checkoutTotal = taxEnabled ? runningTotal + tax : 0

  const [editingBudget, setEditingBudget] = useState(false)

  const storePills = ['Gaisano Calinan', 'Palengke'].map((s) => (
    <button
      key={s}
      onClick={() => setActiveStore(s)}
      className={`shrink-0 px-2.5 py-1.2 rounded-full text-xs font-semibold border ${
        activeStore === s
          ? 'bg-emerald-500 text-white border-emerald-500'
          : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
      }`}
    >
      {s}
    </button>
  ))

  return (
    <section className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-3 min-w-0">
      <h2 className="text-sm font-semibold text-emerald-700 mb-2.5">Budget Guardrail</h2>

      {/* Store selector: pills + compact editable input */}
      <div className="min-w-0 mb-3">
        <label className="block text-xs text-emerald-600 mb-1.5 font-semibold">Active Store</label>
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {storePills}
          <input
            type="text"
            placeholder="Custom store"
            value={activeStore}
            onChange={(e) => setActiveStore(e.target.value)}
            onBlur={(e) => e.target.value.trim() && setActiveStore(e.target.value.trim())}
            className="flex-1 min-w-[120px] bg-white border border-emerald-200 rounded-lg px-3 py-1.5 text-xs text-emerald-800 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Hero number: Remaining Budget */}
      <div className="mb-3">
        <div className="flex items-baseline justify-between gap-1 min-w-0">
          <span className="text-xs text-slate-600 truncate min-w-0">Remaining Budget</span>
          <span className="text-3xl font-bold tabular-nums text-emerald-700 shrink-0 min-w-0">
            {symbol}{Math.max(0, budget - runningTotal).toFixed(2)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5 text-xs text-slate-600">
          <span className="min-w-0">
            Running Total{' '}
            <span className={`text-${runningTotal >= budget ? 'red' : runningTotal >= warningBuffer ? 'amber' : 'green'}-600 font-bold`}>
              {symbol}{runningTotal.toFixed(2)}
            </span>
          </span>
          <span className="text-emerald-600 font-bold shrink-0">
            Budget Limit {symbol}{budget.toFixed(2)}
          </span>
        </div>
      </div>

      {taxEnabled && (
        <div className="mt-2 pt-2 border-t border-emerald-100 min-w-0">
          <p className="text-xs text-emerald-700 leading-tight">
            Estimated Tax ({taxRate}%): {symbol}{tax.toFixed(2)} &nbsp;|&nbsp;
            Estimated Checkout Total: {symbol}{checkoutTotal.toFixed(2)}
          </p>
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-3 mb-2 min-w-0">
        <div
          style={{ width: `${pct}%` }}
          className="h-3 rounded-full bg-gradient-to-r from-emerald-400 via-emerald-500 transition-all duration-300 ease-in-out"
        />
      </div>

      {/* Collapsible Edit Budget section */}
      <div className="min-w-0">
        <button
          onClick={() => setEditingBudget((v) => !v)}
          className="flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 mb-2"
        >
          {editingBudget ? 'Collapse' : 'Edit Budget'}
        </button>
        {editingBudget && (
          <div className="mt-2 pt-2 border-t border-emerald-100 space-y-2 min-w-0">
            <div className="grid grid-cols-2 gap-2 min-w-0">
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Default Budget</label>
                <input
                  type="number"
                  min="0"
                  value={budget}
                  onChange={(e) => setBudget(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-emerald-800 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-emerald-600 mb-1">Warning Buffer</label>
                <input
                  type="number"
                  min="0"
                  value={warningBuffer}
                  onChange={(e) => setWarningBuffer(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-emerald-800 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {[1000, 3000, 5000, 10000].map((amount) => (
                <button
                  key={amount}
                  onClick={() => setBudget(amount)}
                  className="shrink-0 px-2 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {amount}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

    </section>
  )
}
