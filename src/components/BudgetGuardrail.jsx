import { useState } from 'react'
import { getActiveStore, setActiveStore } from '../lib/priceStore'

const CURRENCY_SYMBOLS = { PHP: '₱', EUR: '€', GBP: '£', JPY: '¥', SGD: 'S$', AUD: 'A$', CAD: 'CA$' }

export default function BudgetGuardrail({
  budget,
  warningBuffer,
  runningTotal,
  progressColor,
  setBudget,
  setWarningBuffer,
  activeStore,
}) {

  const hasBudget = budget > 0
  const pct = hasBudget ? Math.min(100, Math.max(0, (runningTotal / budget) * 100)) : 0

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

  const [editingBudget, setEditingBudget] = useState(!hasBudget)

  const storePills = ['Palengke'].map((s) => (
    <button
      key={s}
      onClick={() => setActiveStore(s)}
      className={`shrink-0 px-2.5 py-1.2 rounded-full text-xs font-semibold border ${
        activeStore === s
          ? 'bg-accent text-on-accent border-accent'
          : 'bg-panel text-accent-bright border-edge hover:bg-inset'
      }`}
    >
      {s}
    </button>
  ))

  return (
    <section className="bg-panel rounded-2xl border border-edge shadow-sm p-3 min-w-0">
      <h2 className="text-sm font-semibold text-accent-bright mb-2.5">Budget Guardrail</h2>

      {/* Store selector: pills + compact editable input */}
      <div className="min-w-0 mb-3">
        <label className="block text-xs text-accent-bright mb-1.5 font-semibold">Active Store</label>
        <div className="flex flex-wrap gap-1.5 min-w-0">
          {storePills}
          <input
            type="text"
            placeholder="Type your store name"
            aria-label="Store name"
            value={activeStore}
            onChange={(e) => setActiveStore(e.target.value)}
            onBlur={(e) => e.target.value.trim() && setActiveStore(e.target.value.trim())}
            className="flex-1 min-w-[120px] bg-inset border border-edge rounded-lg px-3 py-1.5 text-xs text-ink focus:ring-2 focus:ring-accent focus:outline-none"
          />
        </div>
      </div>

      {/* Hero number: Remaining Budget */}
      <div className="mb-3">
        <div className="flex items-baseline justify-between gap-1 min-w-0">
          <span className="text-xs text-soft truncate min-w-0">Remaining Budget</span>
          <span className="text-3xl font-bold tabular-nums text-accent-bright shrink-0 min-w-0">
            {hasBudget ? `${symbol}${Math.max(0, budget - runningTotal).toFixed(2)}` : 'Not set'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1.5 text-xs text-soft">
          <span className="min-w-0">
            Running Total{' '}
            <span className={`${hasBudget && runningTotal >= budget ? 'text-red-400' : hasBudget && warningBuffer > 0 && runningTotal >= warningBuffer ? 'text-amber-400' : 'text-accent-bright'} font-bold`}>
              {symbol}{runningTotal.toFixed(2)}
            </span>
          </span>
          <span className="text-accent-bright font-bold shrink-0">
            {hasBudget ? `Budget Limit ${symbol}${budget.toFixed(2)}` : 'Set your budget below'}
          </span>
        </div>
      </div>

      {taxEnabled && (
        <div className="mt-2 pt-2 border-t border-edge min-w-0">
          <p className="text-xs text-accent-bright leading-tight">
            Estimated Tax ({taxRate}%): {symbol}{tax.toFixed(2)} &nbsp;|&nbsp;
            Estimated Checkout Total: {symbol}{checkoutTotal.toFixed(2)}
          </p>
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-3 mb-2 min-w-0">
        <div
          style={{ width: `${pct}%` }}
          className="h-3 rounded-full bg-gradient-to-r from-accent-bright via-accent transition-all duration-300 ease-in-out"
        />
      </div>

      {/* Collapsible Edit Budget section */}
      <div className="min-w-0">
        <button
          onClick={() => setEditingBudget((v) => !v)}
          className="flex items-center gap-1 text-xs font-semibold text-accent-bright hover:text-ink mb-2"
        >
          {editingBudget ? 'Collapse' : 'Edit Budget'}
        </button>
        {editingBudget && (
          <div className="mt-2 pt-2 border-t border-edge space-y-2 min-w-0">
            <div className="grid grid-cols-2 gap-2 min-w-0">
              <div>
                <label className="block text-xs text-accent-bright mb-1">Default Budget</label>
                <input
                  type="number"
                  min="0"
                  value={budget || ''}
                  placeholder="Enter amount"
                  aria-label="Budget amount"
                  onChange={(e) => setBudget(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-inset border border-edge rounded-lg px-2.5 py-1.5 text-xs text-ink focus:ring-2 focus:ring-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-accent-bright mb-1">Warning Buffer</label>
                <input
                  type="number"
                  min="0"
                  value={warningBuffer || ''}
                  placeholder="Optional"
                  aria-label="Warning buffer"
                  onChange={(e) => setWarningBuffer(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-inset border border-edge rounded-lg px-2.5 py-1.5 text-xs text-ink focus:ring-2 focus:ring-accent focus:outline-none"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {[1000, 3000, 5000, 10000].map((amount) => (
                <button
                  key={amount}
                  onClick={() => setBudget(amount)}
                  className="shrink-0 px-2 py-1.5 rounded-lg bg-panel border border-edge text-xs font-semibold text-accent-bright hover:bg-inset hover:text-ink"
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
