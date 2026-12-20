const CURRENCY_SYMBOLS = { PHP: '₱', EUR: '€', GBP: '£', JPY: '¥', SGD: 'S$', AUD: 'A$', CAD: 'CA$', USD: '$' }

function getCurrencySymbol() {
  try {
    const raw = localStorage.getItem('budgetGuard')
    if (!raw) return CURRENCY_SYMBOLS.PHP
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.currency in CURRENCY_SYMBOLS) {
      return CURRENCY_SYMBOLS[parsed.currency]
    }
  } catch {}
  return CURRENCY_SYMBOLS.PHP
}

export default function CartList({ cart, onDelete, onIncrement, onDecrement, onMultiply10 }) {
  const symbol = getCurrencySymbol()

  return (
    <section className="space-y-3 min-w-0">
      {cart.map((it) => (
        <div
          key={it.id}
          className="bg-white rounded-2xl border border-emerald-100 shadow-sm p-3 min-w-0 flex flex-col gap-1.5"
        >
          {/* Top line: name + subtotal */}
          <div className="flex items-start justify-between gap-2 min-w-0">
            <span className="text-emerald-950 font-semibold truncate min-w-0">{it.name}</span>
            <span className="text-emerald-700 font-bold tabular-nums shrink-0">
              {symbol}{it.subtotal.toFixed(2)}
            </span>
          </div>
          {/* Bottom line: qty/unit × price (left) + compact buttons (right) */}
          <div className="flex items-center justify-between gap-2 min-w-0 flex-wrap">
            <span className="text-xs text-slate-600 truncate min-w-0">
              {it.qty} {it.unit || 'pcs'} × {symbol}{it.unitPrice.toFixed(2)}
            </span>
            <div className="flex flex-wrap gap-1.5 min-w-0 justify-end">
              <button
                onClick={() => onDecrement(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs"
              >
                -1
              </button>
              <button
                onClick={() => onIncrement(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs"
              >
                +1
              </button>
              <button
                onClick={() => onMultiply10(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white border border-emerald-200 text-emerald-700 text-xs"
              >
                ×10
              </button>
              <button
                onClick={() => onDelete(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-white border border-red-200 text-red-600 text-xs"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ))}
      {cart.length === 0 && (
        <p className="text-slate-600 text-sm py-4">Cart is empty.</p>
      )}
    </section>
  )
}

