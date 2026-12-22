import { useState } from 'react'
import { mergeShoppingState } from '../lib/number-entry.mjs'

export default function SettingsBar() {
  const getStored = (key) => {
    try { return JSON.parse(localStorage.getItem('budgetGuard') || '{}')?.[key] }
    catch { return undefined }
  }

  const storedLanguage = getStored('language') || 'taglish'
  const storedCurrency = getStored('currency') || 'PHP'
  const [language, setLanguage] = useState(storedLanguage)
  const [currency, setCurrency] = useState(storedCurrency)
  const [soundEnabled, setSoundEnabled] = useState(localStorage.getItem('budgetGuard_soundEnabled') !== 'false')

  // Persist merged settings to budgetGuard
  const persistSettings = patch => mergeShoppingState(localStorage, {
    language, currency, soundEnabled, ...patch,
  })

  return (
    <div className="bg-inset border-b border-edge px-4 py-3">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-accent-bright">Language:</span>
          <select
            aria-label="Language"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value)
              persistSettings({ language: e.target.value })
            }}
            className="bg-panel border border-edge rounded px-2 py-1 text-sm text-ink"
          >
            <option value="taglish">Taglish</option>
            <option value="english">English</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-accent-bright">Currency:</span>
          <select
            aria-label="Currency"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value)
              persistSettings({ currency: e.target.value })
            }}
            className="bg-panel border border-edge rounded px-2 py-1 text-sm text-ink"
          >
            <option value="PHP">₱</option>
            <option value="EUR">€</option>
            <option value="GBP">£</option>
            <option value="JPY">¥</option>
            <option value="SGD">S$</option>
            <option value="AUD">A$</option>
            <option value="CAD">CA$</option>
          </select>
        </div>

        <div className="flex items-center gap-2 mt-2">
          <label className="text-xs font-semibold text-accent-bright">Sound:</label>
          <input
            type="checkbox"
            aria-label="Sound"
            checked={soundEnabled}
            onChange={(e) => {
              setSoundEnabled(e.target.checked)
              localStorage.setItem('budgetGuard_soundEnabled', e.target.checked ? 'true' : 'false')
              persistSettings({ soundEnabled: e.target.checked })
            }}
            className="h-4 w-4"
          />
        </div>
      </div>
    </div>
  )
}

