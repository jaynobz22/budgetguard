import { useState } from 'react'

export default function CartList({ cart, onDelete, onIncrement, onDecrement, onMultiply10 }) {
  return (
    <section className="space-y-3">
      {cart.map(it => (
        <div key={it.id} className="bg-gray-50 rounded-lg p-3 flex items-center justify-between gap-3">
          <div className="flex-1">
            <div className="flex justify-between items-center">
              <span className="text-emerald-700 font-medium">{it.name}</span>
              <span className="text-gray-600 text-sm">{it.qty} {it.unit || 'pcs'} x ₱{it.unitPrice.toFixed(2)}</span>
            </div>
            <span className="text-emerald-600 font-mono text-sm">Subtotal: ₱{it.subtotal.toFixed(2)}</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => onDecrement(it.id)} className="bg-white border border-gray-200 rounded px-2 py-1 text-xs hover:bg-gray-100">-1</button>
            <button onClick={() => onIncrement(it.id)} className="bg-white border border-gray-200 rounded px-2 py-1 text-xs hover:bg-gray-100">+1</button>
            <button onClick={() => onMultiply10(it.id)} className="bg-white border border-gray-200 rounded px-2 py-1 text-xs hover:bg-gray-100">x10</button>
            <button onClick={() => onDelete(it.id)} className="text-red-500 hover:text-red-700 text-sm">x</button>
          </div>
        </div>
      ))}
      {cart.length === 0 && <p className="text-gray-500 text-sm py-4">Cart is empty.</p>}
    </section>
  )
}
