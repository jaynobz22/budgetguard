import { useLocale } from '../lib/LocaleContext'

const appPaths = {
  cart: <><path d="M3 3h2l3 12h10l3-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  scan: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 8v8m3-8v8m4-8v8m3-8v8"/></>,
  prices: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M10 7v6m-2-4h4"/></>,
  account: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>
}

const appLabels = {
  cart: 'Cart',
  scan: 'Scan',
  prices: 'Prices',
  account: 'Account'
}

export default function BottomTabs({ active, onChange }) {
  const { t } = useLocale()
  return (
    <nav className="bg-bottom-tabs" aria-label={t('Shopping navigation')}>
      {['cart', 'scan', 'prices', 'account'].map(tab => (
        <button
          key={tab}
          type="button"
          aria-current={active === tab ? 'page' : undefined}
          onClick={() => onChange(tab)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {appPaths[tab]}
          </svg>
          <span>{t(appLabels[tab])}</span>
        </button>
      ))}
    </nav>
  )
}
const landingPaths = {
  home: <><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></>,
  guide: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M8 7h8M8 11h8"/></>,
  faq: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8"/><circle cx="12" cy="16.5" r=".6" fill="currentColor"/></>,
  legal: <><path d="M12 3 4 6v6c0 5 3.5 8.5 8 9.5 4.5-1 8-4.5 8-9.5V6l-8-3z"/><path d="m9 12 2 2 4-4"/></>
}

const landingLabels = {
  home: 'Home',
  guide: 'Guide',
  faq: 'FAQ',
  legal: 'Legal'
}

export function LandingTabs({ active, onChange }) {
  const { t } = useLocale()
  return (
    <nav className="bg-bottom-tabs" aria-label={t('Homepage navigation')}>
      {['home', 'guide', 'faq', 'legal'].map(tab => (
        <button
          key={tab}
          type="button"
          aria-current={active === tab ? 'page' : undefined}
          onClick={() => onChange(tab)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {landingPaths[tab]}
          </svg>
          <span>{t(landingLabels[tab])}</span>
        </button>
      ))}
    </nav>
  )
}
