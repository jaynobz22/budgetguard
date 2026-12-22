import { referralCode } from '../../affiliates/rules.mjs'
const KEY = 'budgetGuard_referral'
export function captureReferral() {
  const code = referralCode(new URLSearchParams(window.location.search).get('ref'))
  if (!code) return false
  try { localStorage.setItem(KEY, JSON.stringify({code, expires: Date.now()+30*86400000})) } catch {}
  return true
}
export function savedReferral() {
  try { const saved=JSON.parse(localStorage.getItem(KEY) || 'null'); return saved?.expires > Date.now() ? referralCode(saved.code) : null } catch { return null }
}
export function clearReferral() { try { localStorage.removeItem(KEY) } catch {} }
