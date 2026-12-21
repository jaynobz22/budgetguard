import React from 'react'
import ShoppingHero from './ShoppingHero'
import { HelpFooter, HelpLink } from './HelpPages'

export default function LandingPage({ onRegister, onLogin }) {
  return (
    <div className="w-full max-w-md mx-auto px-3.5 pb-8 overflow-x-hidden min-w-0 min-h-screen bg-app text-ink font-sans">
      <header className="bg-panel border-b border-edge py-2 px-3 flex items-center justify-between min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <img src="/budgetguard-icon.svg" alt="" className="w-9 h-9 shrink-0" />
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-extrabold tracking-tight">
              <span className="text-[#FFFFFF]">Budget</span>
              <span className="text-[#00B4D8]">Guard</span>
            </span>
            <p className="text-xs text-accent-bright">Check Before You Pay</p>
          </div>
        </div>
        
      </header>

      <ShoppingHero onRegister={onRegister} onLogin={onLogin} />

      <div className="bg-landing-help"><HelpLink to="/guide">New here? Follow the shopping guide →</HelpLink></div>
      <HelpFooter />


    </div>
  )
}
