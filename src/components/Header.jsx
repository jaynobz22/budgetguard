import { useState } from 'react'
import SettingsBar from './SettingsBar'

export default function BudgetGuardHeader() {
  const [showSettings, setShowSettings] = useState(false)

  return (
    <header className="bg-emerald-100 border-b border-emerald-200 py-2 px-3 min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <img src="/budgetguard-icon.svg" alt="" className="w-9 h-9 shrink-0" />
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-extrabold tracking-tight">
            <span className="text-[#1852D6]">Budget</span>
            <span className="text-[#05A86B]">Guard</span>
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {/* Emerald shield icon */}
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2" className="shrink-0">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <h1 className="text-lg font-bold text-emerald-700 truncate">BudgetGuard</h1>
        </div>
      </div>
      <button
        onClick={() => setShowSettings((v) => !v)}
        className="p-2 rounded-lg bg-white border border-emerald-200 text-emerald-700 min-h-[38px] min-w-[38px]"
        aria-label="Settings"
      >
        ⚙
      </button>
    </header>
  )
}

