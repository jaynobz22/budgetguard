export default function ConfirmationBar({ pending, onSave, onRetry }) {
  if (!pending) return null

  return (
    <div className="bg-emerald-50 border-b border-emerald-200 py-3 px-4 rounded-lg shadow-sm">
      <p className="text-emerald-700 font-medium mb-3">
        Add "{pending.item}" x {pending.qty} @ ₱{pending.unitPrice.toFixed(2)}? Subtotal: ₱{pending.subtotal.toFixed(2)}
      </p>
      <div className="flex gap-3 flex-col sm:flex-row">
        <button
          onClick={onSave}
          className="flex-1 bg-green-600 text-white py-2 rounded hover:bg-green-700 text-sm font-semibold"
        >
          Save
        </button>
        <button
          onClick={onRetry}
          className="flex-1 bg-amber-500 text-white py-2 rounded hover:bg-amber-600 text-sm font-semibold"
        >
          Retry
        </button>
        <button
          className="flex-1 bg-slate-200 text-slate-700 py-2 rounded hover:bg-slate-300 text-sm font-semibold"
        >
          Edit
        </button>
      </div>
    </div>
  )
}
