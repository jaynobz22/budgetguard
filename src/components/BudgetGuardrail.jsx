import { useState } from 'react'
import { getActiveStore, setActiveStore } from '../lib/priceStore'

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

  return (
    <section className="bg-emerald-50 border-b border-emerald-200 py-4 rounded-lg shadow-sm">
      <h2 className="text-lg font-bold text-emerald-700 mb-3">Budget Guardrail</h2>

      <div className="mb-3">
        <label className="block text-xs text-emerald-600 mb-1">Active Store</label>
        <div className="flex flex-wrap gap-2 mb-2">
          {['Gaisano Calinan', 'Palengke'].map((s) => (
            <button
              key={s}
              onClick={() => setActiveStore(s)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${activeStore === s ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-emerald-700 border-emerald-200'}`}
            >
              {s}
            </button>
          ))}
        </div>
        <select
          value={activeStore}
          onChange={e => setActiveStore(e.target.value)}
          className="bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:ring-2 focus:ring-emerald-400"
        >
          <option value="Gaisano Calinan">Gaisano Calinan</option>
          <option value="Palengke">Palengke</option>
          <option value="SM City">SM City</option>
          <option value="Robinsons">Robinsons</option>
        </select>
        <input
          type="text"
          placeholder="Custom store name"
          defaultValue={activeStore}
          onBlur={(e) => e.target.value.trim() && setActiveStore(e.target.value.trim())}
          className="mt-2 w-full bg-white border border-emerald-200 rounded px-3 py-2 text-sm text-emerald-800 focus:ring-2 focus:ring-emerald-400"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-xs text-emerald-600 mb-1">Default Budget</label>
          <input
            type="number"
            min="0"
            value={budget}
            onChange={e => setBudget(Math.max(0, parseFloat(e.target.value) || 0))}
            className="bg-white border border-emerald-200 rounded px-3 py-2 text-emerald-800 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs text-emerald-600 mb-1">Warning Buffer</label>
          <input
            type="number"
            min="0"
            value={warningBuffer}
            onChange={e => setWarningBuffer(Math.max(0, parseFloat(e.target.value) || 0))}
            className="bg-white border border-emerald-200 rounded px-3 py-2 text-emerald-800 focus:ring-2 focus:ring-emerald-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="mb-2 flex justify-between text-xs font-semibold text-emerald-700">
        <span>Running Total:</span>
        <span className={`font-bold ${runningTotal >= budget ? 'text-red-600' : runningTotal >= warningBuffer ? 'text-amber-600' : 'text-green-600'}`}>
          ₱{runningTotal.toFixed(2)}
        </span>
      </div>

      <div className="w-full bg-gray-200 rounded h-4 overflow-hidden mb-3">
        <div
          className={`
            h-full transition-all duration-300 ease-in-out 
            bg-gradient-to-r from-emerald-400 via-emerald-500 to-${progressColor} 
            style={{ width: `${pct}%` }}
          `}
        />
      </div>

      <div className="flex justify-between text-sm text-emerald-700">
        <span>Remaining Budget:</span>
        <span className="font-bold">
          ₱{Math.max(0, budget - runningTotal).toFixed(2)}
        </span>
      </div>
    </section>
  )
}
