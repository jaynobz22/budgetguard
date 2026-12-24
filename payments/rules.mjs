// Plans and what each one unlocks. Prices are in PHP and are always set by the server.
export const PLANS = Object.freeze({
  pro: Object.freeze({ id: 'pro', label: 'Pro', price: 150, period: 'month', billingPeriod: 'month' }),
  premium: Object.freeze({ id: 'premium', label: 'Premium', price: 1500, period: 'year', billingPeriod: 'year' }),
  smart_ai: Object.freeze({ id: 'smart_ai', label: 'SMART AI', price: 2990, period: 'year', billingPeriod: 'year' }),
});
export const PRO_PRICE = PLANS.pro.price;
export const PREMIUM_PRICE = PLANS.premium.price;
export const SMART_AI_PRICE = PLANS.smart_ai.price;
export const TRIAL_AI_LIMIT = 25;
export const DAILY_AI_LIMIT = 100;
// SMART AI is the top tier. Its Free Taste adds AI only, never free paid-store/history access.
const FEATURES = Object.freeze({
  voice: ['pro', 'premium', 'smart_ai'], history: ['pro', 'premium', 'smart_ai'],
  reseller: ['premium', 'smart_ai'], store: ['premium', 'smart_ai'],
  ai_camera: ['smart_ai', 'smart_ai_trial'], ai_voice: ['smart_ai', 'smart_ai_trial'],
});
export function canUse(plan, feature) { return !!FEATURES[feature] && FEATURES[feature].includes(plan); }
export function isProActive(until, now = Date.now()) { return !!until && Date.parse(until) > now; }
export function basePlanOf(row, now = Date.now()) {
  if (isProActive(row?.premium_until, now)) return 'premium';
  if (isProActive(row?.pro_until, now)) return 'pro';
  return 'free';
}
export function trialActive(row, now = Date.now()) {
  const used = Math.max(0, Number(row?.trial_ai_uses) || 0);
  return isProActive(row?.smart_ai_trial_expires_at, now) && used < TRIAL_AI_LIMIT;
}
export function planOf(row, now = Date.now()) {
  if (isProActive(row?.smart_ai_until, now)) return 'smart_ai';
  const base = basePlanOf(row, now);
  if (base === 'free' && trialActive(row, now)) return 'smart_ai_trial';
  return base;
}
export function publicUser(row, now = Date.now()) {
  const plan = planOf(row, now), basePlan = basePlanOf(row, now), aiTrial = trialActive(row, now);
  const trialUses = Math.max(0, Number(row?.trial_ai_uses) || 0);
  const dailyAiUses = Math.max(0, Number(row?.daily_ai_uses) || 0);
  return { isPaymentAdmin: row.is_payment_admin === true, id: row.id, fullName: row.full_name, referralCode: row.referral_code || null, email: row.email, plan, basePlan,
    planUntil: plan === 'smart_ai' ? row.smart_ai_until : plan === 'smart_ai_trial' ? row.smart_ai_trial_expires_at : plan === 'premium' ? row.premium_until : plan === 'pro' ? row.pro_until : null,
    proUntil: row.pro_until || null, premiumUntil: row.premium_until || null, smartAiUntil: row.smart_ai_until || null,
    aiTrial, trialStartedAt: row.smart_ai_trial_started_at || null, trialEndsAt: row.smart_ai_trial_expires_at || null,
    trialUses, trialUsesRemaining: Math.max(0, TRIAL_AI_LIMIT - trialUses), dailyAiUses,
    dailyAiRemaining: plan === 'smart_ai' ? Math.max(0, DAILY_AI_LIMIT - dailyAiUses) : 0,
    createdAt: row.created_at };
}
export function paymentInput(body, now = new Date()) {
  // Older app versions send no plan; they only ever offered Pro.
  const plan = body?.plan === undefined ? 'pro' : body.plan;
  if (!Object.hasOwn(PLANS, plan)) throw new Error('Choose Pro, Premium or SMART AI Yearly.');
  const reference = typeof body?.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  const paidOn = typeof body?.paidOn === 'string' ? body.paidOn : '';
  if (!/^[A-Z0-9][A-Z0-9-]{5,79}$/.test(reference)) throw new Error('Enter the payment reference (6–80 letters, numbers or hyphens).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)) || new Date(paidOn).toISOString().slice(0,10) !== paidOn || paidOn > new Date(now.getTime() + 8*3600000).toISOString().slice(0,10)) throw new Error('Enter a valid payment date, not a future date.');
  return { plan, billingPeriod: PLANS[plan].billingPeriod, amount: PLANS[plan].price, reference, paidOn };
}
