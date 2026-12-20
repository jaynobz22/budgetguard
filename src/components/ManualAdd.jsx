import { useState } from 'react'
import ScannerModal from './ScannerModal'
import { getActiveStore, lookupPrice, savePrice } from '../lib/priceStore'

export default function ManualAdd({ onAdd }) {
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const [price, setPrice] = useState('')
  const [showScanner, setShowScanner] = useState(false)
  const activeStore = getActiveStore()
  const [unit, setUnit] = useState('pcs')

  const handleAdd = () => {
    if (!name.trim()) return
    const unitPrice = parseFloat(price) || 0
    onAdd(name.trim(), Math.max(1, qty), unitPrice, unit)
    setName('')
    setQty(1)
    setPrice('')
    setShowScanner(false)
    setUnit('pcs')
  }

  const handleScan = async (barcode) => {
    const found = await lookupPrice(activeStore, barcode)
    if (found) {
      // Item already priced: quick-add sheet
      const itemName = found.itemName || 'Item'
      const unitPrice = Number(found.unitPrice) || 0
      // prompt qty
      const confirmed = window.confirm(
        `Add "${itemName}" x 1 at ₱${unitPrice.toFixed(2)}? Subtotal: ₱${unitPrice.toFixed(2)}`
      )
      if (confirmed) {
        onAdd(itemName, 1, unitPrice)
        // optionally save price again
        savePrice({ barcode, storeName: activeStore, itemName, unitPrice })
      }
    } else {
      // Not found yet: prompt user to enter details
      const itemName = prompt('Enter item name:') || 'Unknown item'
      const unitPrice = prompt('Enter unit price (₱):')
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
    <section className="bg-mint-50 rounded-lg p-4 border border-emerald-100">
      <h3 className="text-emerald-700 font-semibold mb-3">Manual Add</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <input
          type="text"
          placeholder="Item name"
          value={name}
          onChange={e => setName(e.target.value)}
          className="bg-white border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
        />
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="1"
            value={qty}
            onChange={e => setQty(Math.max(1, parseInt(e.target.value) || 1))}
            className="bg-white border border-gray-200 rounded px-3 py-2 text-sm w-20 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="bg-white border border-emerald-200 rounded px-2 py-1 text-sm w-24 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            <option value="pcs">pcs</option>
            <option value="kg">kg</option>
            <option value="lb">lb</option>
          </select>
        </div>
        <input
          type="number"
          min="0"
          step="0.01"
          placeholder="Unit price (₱)"
          value={price}
          onChange={e => setPrice(e.target.value)}
          className="bg-white border border-gray-200 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
        />
      </div>
      <button
        onClick={handleAdd}
        className="w-full bg-emerald-600 text-white py-2 rounded hover:bg-emerald-700 text-sm font-semibold transition"
      >
        Add to Cart
      </button>
      <button
        className="mt-2 text-sm text-emerald-600 w-full font-medium hover:underline"
        onClick={() => setShowScanner(true)}
      >
        Scan Barcode
      </button>
      <ScannerModal onScan={handleScan} onClose={() => setShowScanner(false)} />
    </section>
  )
}

