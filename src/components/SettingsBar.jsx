import { useState, useEffect } from 'react'

// Keys stored inside budgetGuard object
const SETTINGS_KEYS = ['language', 'currency', 'taxEnabled', 'taxRate']

export default function SettingsBar() {
  // Load from existing budgetGuard localStorage
  useEffect(() => {
    const stored = JSON.parse(localStorage.getItem('budgetGuard') || '{}')
    SETTINGS_KEYS.forEach((k) => {
      if (stored[k] !== undefined) {
        // ensure state reflects stored value; we manage state via onChange below
      }
    })
  }, [])

  const getStored = (key) => {
    const s = JSON.parse(localStorage.getItem('budgetGuard') || '{}')
    return s[key]
  }

  const storedLanguage = getStored('language') || 'taglish'
  const storedCurrency = getStored('currency') || 'PHP'
  const storedTaxEnabled = getStored('taxEnabled') === 'true' || false
  const storedTaxRate = parseFloat(getStored('taxRate')) || 0

  const [language, setLanguage] = useState(storedLanguage)
  const [currency, setCurrency] = useState(storedCurrency)
  const [taxEnabled, setTaxEnabledState] = useState(storedTaxEnabled)
  const [taxRate, setTaxRateState] = useState(storedTaxRate)
  const [soundEnabled, setSoundEnabled] = useState(localStorage.getItem('budgetGuard_soundEnabled') !== 'false')

  // Persist merged settings to budgetGuard
  const persistSettings = () => {
    const prev = JSON.parse(localStorage.getItem('budgetGuard') || '{}')
    const next = {
      ...prev,
      language,
      currency,
      taxEnabled: taxEnabled ? 'true' : 'false',
      taxRate: taxRate.toString(),
      soundEnabled,
    }
    localStorage.setItem('budgetGuard', JSON.stringify(next))
  }

  return (
    <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-3">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-emerald-700">Language:</span>
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value)
              persistSettings()
            }}
            className="bg-white border border-emerald-200 rounded px-2 py-1 text-sm text-emerald-800"
          >
            <option value="taglish">Taglish</option>
            <option value="english">English</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-emerald-700">Currency:</span>
          <select
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value)
              persistSettings()
            }}
            className="bg-white border border-emerald-200 rounded px-2 py-1 text-sm text-emerald-800"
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

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-emerald-700">Tax:</span>
          <input
            type="checkbox"
            checked={taxEnabled}
            onChange={(e) => {
              setTaxEnabledState(e.target.checked)
              persistSettings()
            }}
            className="h-5 w-5"
          />
          <input
            type="number"
            min="0"
            step="0.1"
            value={taxRate}
            onChange={(e) => {
              setTaxRateState(parseFloat(e.target.value) || 0)
              persistSettings()
            }}
            className="w-12 bg-white border border-emerald-200 rounded px-2 py-1 text-sm text-emerald-800"
          />
          <span className="text-xs text-emerald-700">%</span>
        </div>

        <div className="flex items-center gap-2 mt-2">
          <label className="text-xs font-semibold text-emerald-700">Sound:</label>
          <input
            type="checkbox"
            checked={soundEnabled}
            onChange={(e) => {
              setSoundEnabled(e.target.checked)
              localStorage.setItem('budgetGuard_soundEnabled', e.target.checked ? 'true' : 'false')
            }}
            className="h-4 w-4"
          />
        </div>
      </div>
    </div>
  )
}

