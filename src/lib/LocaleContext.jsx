import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  COUNTRIES,
  LOCALES,
  countrySupportsCheckout,
  countryForLocale,
  currencyForCountry,
  formatCurrency,
  intlLocale,
  readPreferences,
  translate,
} from './localization.mjs'

const LocaleContext = createContext(null)

export function LocaleProvider({ children }) {
  const [preferences, setPreferences] = useState(() => readPreferences({
    getItem: key => window.localStorage.getItem(key),
  }))

  useEffect(() => {
    try {
      window.localStorage.setItem('budgetGuard_preferences', JSON.stringify(preferences))
    } catch (error) {
      console.warn('Could not persist language and country preferences.', error)
    }
    document.documentElement.lang = intlLocale(preferences.locale)
    document.documentElement.dir = preferences.locale === 'ar' ? 'rtl' : 'ltr'
  }, [preferences])

  const value = useMemo(() => ({
    ...preferences,
    currency: currencyForCountry(preferences.country),
    checkoutAvailable: countrySupportsCheckout(preferences.country),
    locales: LOCALES,
    countries: COUNTRIES,
    setLocale: locale => setPreferences(current => ({
      ...current,
      locale,
      country: countryForLocale(locale, current.country),
    })),
    setCountry: country => setPreferences(current => ({ ...current, country })),
    t: key => translate(preferences.locale, key),
    formatCurrency: amount => formatCurrency(amount, currencyForCountry(preferences.country), preferences.locale),
  }), [preferences])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useLocale() {
  const context = useContext(LocaleContext)
  if (!context) throw new Error('useLocale must be used within LocaleProvider.')
  return context
}
