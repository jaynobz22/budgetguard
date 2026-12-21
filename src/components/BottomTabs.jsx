const paths = {
  cart: <><path d="M3 3h2l3 12h10l3-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></>,
  scan: <><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 8v8m3-8v8m4-8v8m3-8v8"/></>,
  prices: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M10 7v6m-2-4h4"/></>,
  account: <><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>
}
export default function BottomTabs({ active, onChange }) {
  return <nav className="bg-bottom-tabs" aria-label="Shopping navigation">{['cart', 'scan', 'prices', 'account'].map(tab => <button key={tab} aria-current={active === tab ? 'page' : undefined} onClick={() => onChange(tab)}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[tab]}</svg><span>{tab[0].toUpperCase() + tab.slice(1)}</span></button>)}</nav>
}
