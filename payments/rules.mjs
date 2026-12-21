export const PRO_PRICE = 150;
export function isProActive(proUntil, now = Date.now()) { return !!proUntil && Date.parse(proUntil) > now; }
export function publicUser(row, now = Date.now()) {
  return { id: row.id, fullName: row.full_name, email: row.email,
    plan: isProActive(row.pro_until, now) ? 'paid' : 'free',
    proUntil: row.pro_until || null, createdAt: row.created_at };
}
export function paymentInput(body, now = new Date()) {
  const reference = typeof body?.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  const paidOn = typeof body?.paidOn === 'string' ? body.paidOn : '';
  if (!/^[A-Z0-9][A-Z0-9-]{5,79}$/.test(reference)) throw new Error('Enter the payment reference (6–80 letters, numbers or hyphens).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)) || new Date(paidOn).toISOString().slice(0,10) !== paidOn || paidOn > new Date(now.getTime() + 8*3600000).toISOString().slice(0,10)) throw new Error('Enter a valid payment date, not a future date.');
  return { reference, paidOn };
}
