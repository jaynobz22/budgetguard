import { useState } from 'react'
import QuickShareQR from './QuickShareQR'
import SettingsBar from './SettingsBar'
import { useLocale } from '../lib/LocaleContext'

export default function BudgetGuardHeader({ user }) {
  const { t } = useLocale()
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
        <div className="flex items-center gap-1.5 shrink-0">
          {user && <QuickShareQR user={user} />}
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="rounded-lg bg-panel border border-edge text-accent-bright w-[38px] h-[38px] inline-flex items-center justify-center shrink-0"
            aria-label={t('Settings')}
            aria-expanded={showSettings}
          >
            ⚙
          </button>
        </div>
      </div>
      <p className="mt-1 text-[11px] leading-4 whitespace-nowrap text-accent-bright">{t('Your Smart Shopping & Business Buddy')}</p>
      {showSettings && <SettingsBar />}
    </header>
  )
}
