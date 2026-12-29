import { ItemResale } from './ResellerPanel'
import { useLocale } from '../lib/LocaleContext'

export default function CartList({ cart, onDelete, onIncrement, onDecrement, onMultiply10, reseller }) {
  const { formatCurrency, t } = useLocale()

  return (
    <section className="space-y-3 min-w-0" aria-label={t('Cart items')}>
      {cart.map((it) => (
        <div
          key={it.id}
          className="bg-panel rounded-2xl border border-edge shadow-sm p-3 min-w-0 flex flex-col gap-1.5"
        >
          {/* Top line: name + subtotal */}
          <div className="flex items-start justify-between gap-2 min-w-0">
            <span className="text-ink font-semibold truncate min-w-0">{it.name}</span>
            <span className="text-accent-bright font-bold tabular-nums shrink-0">
              {formatCurrency(it.subtotal)}
            </span>
          </div>
          <ItemResale item={it} settings={reseller} />
          {/* Bottom line: qty/unit × price (left) + compact buttons (right) */}
          <div className="flex items-center justify-between gap-2 min-w-0 flex-wrap">
            <span className="text-xs text-soft truncate min-w-0">
              {it.qty} {it.unit || 'pcs'} × {formatCurrency(it.unitPrice)}
            </span>
            <div className="flex flex-wrap gap-1.5 min-w-0 justify-end">
              <button
                onClick={() => onDecrement(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-panel border border-edge text-accent-bright text-xs"
              >
                -1
              </button>
              <button
                onClick={() => onIncrement(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-panel border border-edge text-accent-bright text-xs"
              >
                +1
              </button>
              <button
                onClick={() => onMultiply10(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-panel border border-edge text-accent-bright text-xs"
              >
                ×10
              </button>
              <button
                onClick={() => onDelete(it.id)}
                className="min-h-[38px] px-2.5 rounded-lg bg-panel border border-edge text-danger text-xs"
              >
                {t('Delete')}
              </button>
            </div>
          </div>
        </div>
      ))}
      {cart.length === 0 && (
        <p className="text-soft text-sm py-4">{t('Cart is empty.')}</p>
      )}
    </section>
  )
}

