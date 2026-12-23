import QuickShareQR from './QuickShareQR'
import React, { useState } from 'react'
import ShoppingHero from './ShoppingHero'
import { LandingTabs } from './BottomTabs'
import { FAQ, Guide, HelpFooter, LegalSubTabs } from './HelpPages'

export default function LandingPage({ onRegister, onLogin }) {
  const [tab, setTab] = useState('home')

  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-24 overflow-x-hidden min-w-0 min-h-screen bg-app text-ink font-sans">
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
        {tab !== 'home' && (
          <button
            type="button"
            onClick={onLogin}
            className="px-2.5 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-bold shrink-0"
          >
            Login
          </button>
        )}
        </div>
        <p className="mt-1 text-[11px] leading-4 whitespace-nowrap text-accent-bright">Your Smart Shopping &amp; Business Buddy</p>
      </header>

      <QuickShareQR onLogin={onLogin} />

      {tab === 'home' && <><ShoppingHero onRegister={onRegister} onLogin={onLogin} />
        <aside className="bg-landing-taste" aria-label="SMART AI Free Taste">
          <strong>New: SMART AI Free Taste</strong>
          <span>Every new account can try the hands-free AI Camera and natural Taglish, Bisaya and English voice for 3 days or 25 AI uses — no payment needed.</span>
        </aside>
        <HelpFooter /></>}

      {tab === 'guide' && (
        <section className="py-4 bg-help-embedded" aria-label="Shopping guide">
          <h1 className="bg-panel-title">How to use BudgetGuard</h1>
          <Guide />
          <HelpFooter />
        </section>
      )}

      {tab === 'faq' && (
        <section className="py-4 bg-help-embedded" aria-label="Frequently asked questions">
          <h1 className="bg-panel-title">FAQ &amp; Plans</h1>
          <FAQ />
          <HelpFooter />
        </section>
      )}

      {tab === 'legal' && (
        <section className="py-4" aria-label="Legal and support">
          <h1 className="bg-panel-title">Legal &amp; Support</h1>
          <LegalSubTabs />
        </section>
      )}

      <LandingTabs active={tab} onChange={setTab} />
    </div>
  )
}
