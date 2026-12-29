import { useLocale } from '../lib/LocaleContext'

export default function ConfirmationBar({ pending, onSave, onRetry }) {
  const { formatCurrency, t } = useLocale()
  if (!pending) return null

  return (
    <div className="bg-inset border-b border-edge py-3 px-4 rounded-lg shadow-sm">
      <p className="text-accent-bright font-medium mb-3">
        {t('Add')} "{pending.item}" × {pending.qty} {pending.unit || 'pcs'} @ {formatCurrency(pending.unitPrice)}? {t('Subtotal:')} {formatCurrency(pending.subtotal)}
      </p>
      <div className="flex gap-3 flex-col sm:flex-row">
        <button
          onClick={onSave}
          className="flex-1 bg-accent text-on-accent py-2 rounded hover:bg-accent-deep text-sm font-semibold"
        >
          {t('Save')}
        </button>
        <button
          onClick={onRetry}
          className="flex-1 bg-amber-700 text-white py-2 rounded hover:bg-amber-800 text-sm font-semibold"
        >
          {t('Retry')}
        </button>
        <button
          className="flex-1 bg-edge text-ink py-2 rounded hover:bg-edge/70 text-sm font-semibold"
        >
          {t('Edit')}
        </button>
      </div>
    </div>
  )
}

