export default function ConfirmationBar({ pending, onSave, onRetry }) {
  if (!pending) return null

  let stored = {}
  try {
    const raw = localStorage.getItem('budgetGuard')
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') stored = parsed
    }
  } catch {
    stored = {}
  }
  const symbols = { PHP: '₱', EUR: '€', GBP: '£', JPY: '¥', SGD: 'S$', AUD: 'A$', CAD: 'CA$' }
  const symbol = symbols[stored.currency] || symbols.PHP


  return (
    <div className="bg-inset border-b border-edge py-3 px-4 rounded-lg shadow-sm">
      <p className="text-accent-bright font-medium mb-3">
        Add "{pending.item}" x {pending.qty} {pending.unit || 'pcs'} @ {symbol}{pending.unitPrice.toFixed(2)}? Subtotal: {symbol}{pending.subtotal.toFixed(2)}
      </p>
      <div className="flex gap-3 flex-col sm:flex-row">
        <button
          onClick={onSave}
          className="flex-1 bg-accent text-on-accent py-2 rounded hover:bg-accent-deep text-sm font-semibold"
        >
          Save
        </button>
        <button
          onClick={onRetry}
          className="flex-1 bg-amber-700 text-white py-2 rounded hover:bg-amber-800 text-sm font-semibold"
        >
          Retry
        </button>
        <button
          className="flex-1 bg-edge text-ink py-2 rounded hover:bg-edge/70 text-sm font-semibold"
        >
          Edit
        </button>
      </div>
    </div>
  )
}

