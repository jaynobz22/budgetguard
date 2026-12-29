import React, { useState } from 'react'
import ShoppingHero from './ShoppingHero'
import { LandingTabs } from './BottomTabs'
import { FAQ, Guide, HelpFooter, LegalSubTabs } from './HelpPages'
import { useLocale } from '../lib/LocaleContext'
import { countryName } from '../lib/localization.mjs'

const localeFlags = {
  taglish: '🇵🇭',
  en: '🇬🇧',
  es: '🇪🇸',
  fr: '🇫🇷',
  ar: '🇸🇦',
  hi: '🇮🇳',
  id: '🇮🇩',
  th: '🇹🇭',
  ja: '🇯🇵',
  zh: '🇨🇳',
  vi: '🇻🇳',
}

function countryFlag(countryCode) {
  return String.fromCodePoint(...countryCode.split('').map(char => 127397 + char.charCodeAt(0)))
}

export default function LandingPage({ onRegister, onLogin }) {
  const [tab, setTab] = useState('home')
  const { t, locale, country, locales, countries, setLocale, setCountry } = useLocale()
  const selectedLocale = locales.find(item => item.id === locale)
  const selectedCountry = countries.find(item => item.id === country)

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
        <div className="flex items-center gap-1 shrink-0">
          <label className="sr-only" htmlFor="bg-language">{t('Language')}</label>
          <select
            id="bg-language"
            aria-label={`${t('Language')}: ${selectedLocale?.label || locale}`}
            title={`${t('Language')}: ${selectedLocale?.label || locale}`}
            value={locale}
            onChange={event => setLocale(event.target.value)}
            className="w-12 rounded-lg border border-edge bg-inset px-1 py-1.5 text-center text-sm text-ink"
          >
            {locales.map(item => <option key={item.id} value={item.id}>{localeFlags[item.id]}</option>)}
          </select>
          <label className="sr-only" htmlFor="bg-country">{t('Country')}</label>
          <select
            id="bg-country"
            aria-label={`${t('Country')}: ${countryName(country, locale)} (${selectedCountry?.currency || ''})`}
            title={`${t('Country')}: ${countryName(country, locale)} (${selectedCountry?.currency || ''})`}
            value={country}
            onChange={event => setCountry(event.target.value)}
            className="w-12 rounded-lg border border-edge bg-inset px-1 py-1.5 text-center text-sm text-ink"
          >
            {countries.map(item => <option key={item.id} value={item.id}>{countryFlag(item.id)}</option>)}
          </select>
        </div>
        {tab !== 'home' && (
          <button
            type="button"
            onClick={onLogin}
            className="px-2.5 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-bold shrink-0"
          >
            {t('Login')}
          </button>
        )}
        </div>
        <p className="mt-1 text-[11px] leading-4 whitespace-nowrap text-accent-bright">{t('Your Smart Shopping & Business Buddy')}</p>
      </header>

      {tab === 'home' && <><ShoppingHero onRegister={onRegister} onLogin={onLogin} />
        <aside className="bg-landing-taste" aria-label="SMART AI Free Taste">
          <strong>{t('New: 25 Free Credits · No Expiration')}</strong>
          <span>{t('Every new account gets 25 free credits to try AI Camera, natural Taglish/Bisaya/English AI Voice, Purchase History & My Store — no expiration and no payment needed. Manual Cart is always 100% free!')}</span>
        </aside>
        <HelpFooter /></>}

      {tab === 'guide' && (
        <section className="py-4 bg-help-embedded" aria-label="Shopping guide">
          <h1 className="bg-panel-title">{t('How to use BudgetGuard')}</h1>
          <Guide />
          <HelpFooter />
        </section>
      )}

      {tab === 'faq' && (
        <section className="py-4 bg-help-embedded" aria-label="Frequently asked questions">
          <h1 className="bg-panel-title">{t('FAQ & Plans')}</h1>
          <FAQ />
          <HelpFooter />
        </section>
      )}

      {tab === 'legal' && (
        <section className="py-4" aria-label="Legal and support">
          <h1 className="bg-panel-title">{t('Legal & Support')}</h1>
          <LegalSubTabs />
        </section>
      )}

      <LandingTabs active={tab} onChange={setTab} />
    </div>
  )
}
