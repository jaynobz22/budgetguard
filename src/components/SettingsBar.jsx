import { useState } from 'react'
import { useLocale } from '../lib/LocaleContext'
import { countryName } from '../lib/localization.mjs'

export default function SettingsBar() {
  const { locale, country, locales, countries, setLocale, setCountry, t } = useLocale()
  const [soundEnabled, setSoundEnabled] = useState(localStorage.getItem('budgetGuard_soundEnabled') !== 'false')

  return (
    <div className="bg-inset border-b border-edge px-4 py-3">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-accent-bright">{t('Language')}:</span>
          <select
            aria-label={t('Language')}
            value={locale}
            onChange={event => setLocale(event.target.value)}
            className="bg-panel border border-edge rounded px-2 py-1 text-sm text-ink"
          >
            {locales.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-accent-bright">{t('Country')}:</span>
          <select
            aria-label={t('Country')}
            value={country}
            onChange={event => setCountry(event.target.value)}
            className="bg-panel border border-edge rounded px-2 py-1 text-sm text-ink"
          >
            {countries.map(item => <option key={item.id} value={item.id}>{countryName(item.id, locale)} ({item.currency})</option>)}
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
            }}
            className="h-4 w-4"
          />
        </div>
      </div>
    </div>
  )
}

