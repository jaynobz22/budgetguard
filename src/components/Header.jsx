import { useState } from 'react'
import SettingsBar from './SettingsBar'

export default function BudgetGuardHeader() {
  const [showSettings, setShowSettings] = useState(false)

  return (
    <header className="bg-panel border-b border-edge py-2 px-3 min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/budgetguard-icon.svg" alt="" className="w-9 h-9 shrink-0" />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-extrabold tracking-tight">
              <span className="text-ink">Budget</span>
              <span className="text-accent">Guard</span>
            </span>
          </div>
        </div>
        <button
          onClick={() => setShowSettings((v) => !v)}
          className="p-2 rounded-lg bg-panel border border-edge text-accent-bright min-h-[38px] min-w-[38px]"
          aria-label="Settings"
          aria-expanded={showSettings}
        >
          ⚙
        </button>
      </div>
      <p className="mt-1 text-[11px] leading-4 whitespace-nowrap text-accent-bright">Your Smart Shopping &amp; Business Buddy</p>
      {showSettings && <SettingsBar />}
    </header>
  )
}
