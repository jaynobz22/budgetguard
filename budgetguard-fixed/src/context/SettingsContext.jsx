import { createContext, useContext, useState, useEffect } from 'react';

const SettingsContext = createContext(null);

const CURRENCY_OPTIONS = [
  { code: 'PHP', symbol: '₱' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
  { code: 'SGD', symbol: 'S$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'CAD', symbol: 'CA$' },
];

const LANGUAGE_OPTIONS = [
  { code: 'taglish', label: 'Taglish' },
  { code: 'english', label: 'English' },
];

export function getCurrencySymbol(currency) {
  const opt = CURRENCY_OPTIONS.find((o) => o.code === currency);
  return opt ? opt.symbol : '₱';
}

export function SettingsProvider({ children }) {
  const stored = JSON.parse(localStorage.getItem('budgetGuard') || '{}');

  const [language, setLanguage] = useState(stored.language || 'taglish');
  const [currency, setCurrency] = useState(stored.currency || 'PHP');
  const [taxEnabled, setTaxEnabled] = useState(stored.taxEnabled === 'true' || false);
  const [taxRate, setTaxRate] = useState(
    stored.taxRate !== undefined ? parseFloat(stored.taxRate) : 0
  );

  useEffect(() => {
    localStorage.setItem(
      'budgetGuard',
      JSON.stringify({
        language,
        currency,
        taxEnabled,
        taxRate,
      })
    );
  }, [language, currency, taxEnabled, taxRate]);

  return (
    <SettingsContext.Provider value={{
      language,
      currency,
      taxEnabled,
      taxRate,
      setLanguage,
      setCurrency,
      setTax: setTaxEnabled,
      setTaxRate,
      LANGUAGE_OPTIONS,
      CURRENCY_OPTIONS,
      getCurrencySymbol,
    }}>
      {children}
    </SettingsContext.Provider>
  );
}

export const useSettings = () => useContext(SettingsContext);

