import { useEffect, useState } from 'react'
import { getActiveStore, setActiveStore, listStorePrices, syncWithApi } from '../lib/priceStore'
import { useLocale } from '../lib/LocaleContext'
export default function PricesPanel() {
  const { formatCurrency, t } = useLocale()
  const [store, setStore] = useState(getActiveStore)
  const [search, setSearch] = useState('')
  const [records, setRecords] = useState(() => listStorePrices(store))
  useEffect(() => { let live = true; syncWithApi().then(() => { if (live) setRecords(listStorePrices(store)) }); return () => { live = false } }, [store])
  const filtered = records.filter(p => `${p.itemName} ${p.barcode}`.toLowerCase().includes(search.toLowerCase()))
  return <section className="bg-shopping-panel"><h2 className="bg-panel-title">{t('Branch prices')}</h2><p className="bg-panel-description">{t('Find saved item prices for your grocery branch.')}</p><label className="bg-field">{t('Store / branch')}<input placeholder={t('Type your store name')} value={store} onChange={e => { setStore(e.target.value); setActiveStore(e.target.value) }} /></label><label className="bg-field">{t('Search prices')}<input placeholder={t('Item name or barcode')} value={search} onChange={e => setSearch(e.target.value)} /></label>{filtered.length ? <ul className="bg-price-list">{filtered.map(p => <li key={`${p.storeName}-${p.barcode}`}><div><strong>{p.itemName}</strong><small>{p.barcode}</small></div><strong>{formatCurrency(Number(p.unitPrice))}</strong></li>)}</ul> : <p className="bg-empty">{t('No saved prices found. Scan an item to get started.')}</p>}</section>
}
