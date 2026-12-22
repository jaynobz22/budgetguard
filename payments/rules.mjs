// Plans and what each one unlocks. Prices are in PHP and are always set by the server.
export const PLANS = Object.freeze({
  pro: Object.freeze({ id: 'pro', label: 'Pro', price: 150, period: 'month' }),
  premium: Object.freeze({ id: 'premium', label: 'Premium', price: 1500, period: 'year' }),
});
export const PRO_PRICE = PLANS.pro.price;
export const PREMIUM_PRICE = PLANS.premium.price;
// Free: scan and manual entry. Pro adds voice and purchase history. Premium adds reseller pricing and My Store.
const FEATURES = Object.freeze({ voice: ['pro', 'premium'], history: ['pro', 'premium'], reseller: ['premium'], store: ['premium'] });
export function canUse(plan, feature) { return !!FEATURES[feature] && FEATURES[feature].includes(plan); }
export function isProActive(until, now = Date.now()) { return !!until && Date.parse(until) > now; }
export function planOf(row, now = Date.now()) {
  if (isProActive(row?.premium_until, now)) return 'premium';
  if (isProActive(row?.pro_until, now)) return 'pro';
  return 'free';
}
export function publicUser(row, now = Date.now()) {
  const plan = planOf(row, now);
  return { isPaymentAdmin: row.is_payment_admin === true, id: row.id, fullName: row.full_name, email: row.email, plan,
    planUntil: plan === 'premium' ? row.premium_until : plan === 'pro' ? row.pro_until : null,
    proUntil: row.pro_until || null, premiumUntil: row.premium_until || null, createdAt: row.created_at };
}
export function paymentInput(body, now = new Date()) {
  // Older app versions send no plan; they only ever offered Pro.
  const plan = body?.plan === undefined ? 'pro' : body.plan;
  if (plan !== 'pro' && plan !== 'premium') throw new Error('Choose Pro or Premium.');
  const reference = typeof body?.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  const paidOn = typeof body?.paidOn === 'string' ? body.paidOn : '';
  if (!/^[A-Z0-9][A-Z0-9-]{5,79}$/.test(reference)) throw new Error('Enter the payment reference (6–80 letters, numbers or hyphens).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)) || new Date(paidOn).toISOString().slice(0,10) !== paidOn || paidOn > new Date(now.getTime() + 8*3600000).toISOString().slice(0,10)) throw new Error('Enter a valid payment date, not a future date.');
  return { plan, amount: PLANS[plan].price, reference, paidOn };
}
