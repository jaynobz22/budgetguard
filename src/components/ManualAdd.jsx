import { useState } from 'react'
import { manualQuantity } from '../lib/number-entry.mjs'
import ScannerModal from './ScannerModal'
import { getActiveStore, setActiveStore, lookupPrice, savePrice } from '../lib/priceStore'
import { playDetectBeep } from '../utils/feedbackSound'
import { useLocale } from '../lib/LocaleContext'

export default function ManualAdd({ onAdd, scanOnly = false, showBarcode = true }) {
  const { currency, formatCurrency, t } = useLocale()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [price, setPrice] = useState('')
  const [showScanner, setShowScanner] = useState(false)
  const activeStore = getActiveStore()
  const [unit, setUnit] = useState('pcs')

  const handleAdd = () => {
    if (!name.trim()) return
    const unitPrice = parseFloat(price) || 0
    onAdd(name.trim(), manualQuantity(qty), unitPrice, unit)
    setName('')
    setQty('1')
    setPrice('')
    setShowScanner(false)
    setUnit('pcs')
  }

  const handleScan = async (barcode) => {
    let activeStore = getActiveStore().trim()
    if (!activeStore) {
      activeStore = (prompt('Which store are you shopping at? Prices are saved per store.') || '').trim()
      if (!activeStore) { setShowScanner(false); return }
      setActiveStore(activeStore)
    }
    const found = await lookupPrice(activeStore, barcode)
    if (found) {
      // Item already priced: quick-add sheet
      const itemName = found.itemName || 'Item'
      const unitPrice = Number(found.unitPrice) || 0
      // prompt qty
      const confirmed = window.confirm(
        `${t('Add')} "${itemName}" × 1 ${t('at')} ${formatCurrency(unitPrice)}? ${t('Subtotal:')} ${formatCurrency(unitPrice)}`
      )
      if (confirmed) {
        onAdd(itemName, 1, unitPrice)
        // optionally save price again
        savePrice({ barcode, storeName: activeStore, itemName, unitPrice })
      }
    } else {
      // Not found yet: prompt user to enter details
      const itemName = prompt('Enter item name:') || 'Unknown item'
      const unitPrice = prompt(`${t('Enter unit price')} (${currency}):`)
      const qty = prompt('Enter quantity:', '1')
      if (itemName && typeof unitPrice === 'string' && itemName && unitPrice.trim() !== '') {
        const parsedPrice = parseFloat(unitPrice)
        if (!isNaN(parsedPrice)) {
          savePrice({ barcode, storeName: activeStore, itemName, unitPrice: parsedPrice })
          onAdd(itemName, parseInt(qty) || 1, parsedPrice)
        }
      }
    }
    setShowScanner(false)
  }

  return (
    <section className="bg-panel rounded-2xl border border-edge shadow-sm p-3 min-w-0">
      {!scanOnly && <>
      <h3 className="text-sm font-semibold text-accent-bright mb-3">{t('Manual Add')}</h3>
      {/* Row 1: full-width Item Name */}
      <input
        type="text"
        aria-label={t('Item name')}
        placeholder={t('Item name')}
        value={name}
        onChange={e => setName(e.target.value)}
        className="w-full bg-inset border border-edge rounded-lg px-3 py-2 text-sm text-ink focus:ring-2 focus:ring-accent focus:outline-none mb-2 min-w-0"
      />
      {/* Row 2: Qty, Unit (pcs/kg/lb), Price */}
      <div className="grid grid-cols-3 gap-2 mb-2.5 min-w-0">
        <input
          type="number"
          min="1"
          aria-label={t('Quantity')}
          value={qty}
          onChange={e => setQty(e.target.value)}
          onFocus={e => e.currentTarget.select()}
          className="w-full min-w-0 bg-inset border border-edge rounded-lg px-2.5 py-2 text-sm text-ink focus:ring-2 focus:ring-accent focus:outline-none"
        />
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          className="w-full min-w-0 bg-inset border border-edge rounded-lg px-2.5 py-2 text-sm text-ink focus:ring-2 focus:ring-accent focus:outline-none"
        >
          <option value="pcs">pcs</option>
          <option value="kg">kg</option>
          <option value="lb">lb</option>
        </select>
        <input
          type="number"
          min="0"
          step="0.01"
          aria-label={`${t('Unit price')} (${currency})`}
          placeholder={`${t('Unit price')} (${currency})`}
          value={price}
          onChange={e => setPrice(e.target.value)}
          className="w-full min-w-0 bg-inset border border-edge rounded-lg px-2.5 py-2 text-sm text-ink focus:ring-2 focus:ring-accent focus:outline-none"
        />
      </div>
      {/* Row 3: full-width Idagdag sa Cart */}
      <button
        onClick={handleAdd}
        className="w-full bg-accent text-on-accent py-2 rounded-lg text-sm font-semibold hover:bg-accent-deep transition min-h-[46px]"
      >
        {t('Add to Cart')}
      </button>
      </>}
      {scanOnly && <><h2 className="bg-panel-title">{t('Scan an item')}</h2><p className="bg-panel-description">{t('Scan a barcode to look up its price')}{activeStore ? ` ${t('at')} ${activeStore}` : ''}. {t('You can enter a price if it is not saved yet.')}</p></>}
      {showBarcode && <button
        className="mt-2 text-sm text-accent-bright w-full font-medium hover:underline min-h-[38px]"
        onClick={() => setShowScanner(true)}
      >
        {t('Scan Barcode')}
      </button>}
      <ScannerModal isOpen={showScanner} onScan={handleScan} onClose={() => setShowScanner(false)} />
    </section>
  )
}

