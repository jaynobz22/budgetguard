import { useEffect, useRef, useState } from 'react'
import { nonNegativeAmount } from './number-entry.mjs'

/** Preserve a decimal/empty draft while committing numeric budget calculations. */
export function useNumberDraft(value, onCommit) {
  const [draft, setDraft] = useState(() => value ? String(value) : '')
  const lastCommitted = useRef(value)
  useEffect(() => {
    if (value !== lastCommitted.current) {
      lastCommitted.current = value
      setDraft(value ? String(value) : '')
    }
  }, [value])
  function change(raw) {
    setDraft(raw)
    const amount = nonNegativeAmount(raw)
    lastCommitted.current = amount
    onCommit(amount)
  }
  function blur() {
    const amount = nonNegativeAmount(draft)
    setDraft(draft.trim() === '' ? '' : String(amount))
    lastCommitted.current = amount
    onCommit(amount)
  }
  return { draft, change, blur }
}
