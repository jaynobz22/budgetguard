// Pay-As-You-Go Credit Packs and feature entitlements. Prices and credits are always set by the server.
export const FREE_TASTE_CREDITS = 25;
export const CREDIT_COSTS = Object.freeze({
  manual: 0,
  voice: 1,
  scan: 2,
  save_purchase: 1,
});

export const CREDIT_PACKS = Object.freeze({
  starter: Object.freeze({
    id: 'starter',
    label: 'Starter Pack',
    price: 100,
    baseCredits: 250,
    bonusCredits: 0,
    credits: 250,
    perCredit: '₱0.40/credit',
    badge: '',
    idealFor: 'Ideal for ~1.5 to 2 months of weekly grocery/palengke trips.',
    period: '250 credits',
    billingPeriod: 'topup',
    paypalPrice: 119.05,
  }),
  sulit: Object.freeze({
    id: 'sulit',
    label: 'Sulit Shopper Pack',
    price: 250,
    baseCredits: 625,
    bonusCredits: 125,
    credits: 750,
    perCredit: '₱0.33/credit',
    badge: '',
    idealFor: 'Ideal for ~4 to 6 months of regular family shopping.',
    period: '750 credits',
    billingPeriod: 'topup',
    paypalPrice: 274.33,
  }),
  negosyo: Object.freeze({
    id: 'negosyo',
    label: 'Negosyo / Store Pack',
    price: 500,
    baseCredits: 1250,
    bonusCredits: 400,
    credits: 1650,
    perCredit: '₱0.30/credit',
    badge: 'Most Popular',
    idealFor: 'Ideal for ~1 to 2 months of daily sari-sari store or reseller use.',
    period: '1,650 credits',
    billingPeriod: 'topup',
    paypalPrice: 533.13,
  }),
  pakyaw: Object.freeze({
    id: 'pakyaw',
    label: 'Pakyaw / Pro Pack',
    price: 1000,
    baseCredits: 2500,
    bonusCredits: 1000,
    credits: 3500,
    perCredit: '₱0.28/credit',
    badge: 'Best Value',
    idealFor: 'Lasts ~2–3 months for busy stores, or up to 2–3 years for weekly shoppers.',
    period: '3,500 credits',
    billingPeriod: 'topup',
    paypalPrice: 1050.72,
  }),
});

export const PLANS = CREDIT_PACKS;
export const TRIAL_AI_LIMIT = FREE_TASTE_CREDITS;
export const DAILY_AI_LIMIT = 10000;
export const SMART_AI_PRICE = CREDIT_PACKS.pakyaw.price;
// All Pro & Store features unlock automatically when the user has available credits (or an active legacy plan).
// Saved Purchase History & My Store records remain viewable (read-only) even at 0 credits.
const FEATURES = Object.freeze({
  manual: ['free', 'free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  history_view: ['free', 'free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  store_view: ['free', 'free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  voice: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  history: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  reseller: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  store: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  ai_camera: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
  ai_voice: ['free_taste', 'credits', 'unlimited', 'pro', 'premium', 'smart_ai', 'smart_ai_trial'],
});
export function isUnlimitedCredits(row) {
  return row?.unlimited_credits === true || row?.unlimitedCredits === true;
}
export function canUse(planOrUser, feature) {
  if (typeof planOrUser === 'object' && planOrUser !== null) {
    if (feature === 'manual' || feature === 'history_view' || feature === 'store_view') return true;
    if (isUnlimitedCredits(planOrUser) || planOrUser.plan === 'unlimited') return true;
    return (Number(planOrUser.credits) || 0) > 0 || ['pro', 'premium', 'smart_ai'].includes(planOrUser.plan);
  }
  return !!FEATURES[feature] && FEATURES[feature].includes(planOrUser);
}
export function isProActive(until, now = Date.now()) { return !!until && Date.parse(until) > now; }
export function creditsOf(row) { return Math.max(0, Number(row?.credits) || 0); }
export function basePlanOf(row, now = Date.now()) {
  if (isProActive(row?.smart_ai_until, now)) return 'smart_ai';
  if (isProActive(row?.premium_until, now)) return 'premium';
  if (isProActive(row?.pro_until, now)) return 'pro';
  if (isUnlimitedCredits(row)) return 'unlimited';
  if (row?.has_paid_topup === true && creditsOf(row) > 0) return 'credits';
  return 'free';
}
export function trialActive(row) {
  return !isUnlimitedCredits(row) && creditsOf(row) > 0 && row?.has_paid_topup !== true;
}
export function planOf(row, now = Date.now()) {
  if (isUnlimitedCredits(row)) return 'unlimited';
  const credits = creditsOf(row);
  if (credits > 0) return row?.has_paid_topup === true ? 'credits' : 'free_taste';
  if (isProActive(row?.smart_ai_until, now)) return 'smart_ai';
  if (isProActive(row?.premium_until, now)) return 'premium';
  if (isProActive(row?.pro_until, now)) return 'pro';
  return 'free';
}
export function publicUser(row, now = Date.now()) {
  const unlimitedCredits = isUnlimitedCredits(row);
  const credits = creditsOf(row);
  const plan = planOf(row, now);
  const basePlan = basePlanOf(row, now);
  const hasPaidTopup = row?.has_paid_topup === true;
  const aiTrial = !unlimitedCredits && credits > 0 && !hasPaidTopup;
  const trialUses = Math.max(0, Number(row?.trial_ai_uses) || 0);
  const dailyAiUses = Math.max(0, Number(row?.daily_ai_uses) || 0);
  const aiUsedInSession = row?.ai_used_in_session === true;
  return {
    isPaymentAdmin: row?.is_payment_admin === true,
    id: row?.id,
    fullName: row?.full_name,
    referralCode: row?.referral_code || null,
    email: row?.email,
    plan,
    basePlan,
    credits,
    unlimitedCredits,
    hasCredits: unlimitedCredits || credits > 0,
    hasPaidTopup,
    aiUsedInSession,
    planUntil: plan === 'smart_ai' ? row?.smart_ai_until : plan === 'premium' ? row?.premium_until : plan === 'pro' ? row?.pro_until : null,
    proUntil: row?.pro_until || null,
    premiumUntil: row?.premium_until || null,
    smartAiUntil: row?.smart_ai_until || null,
    aiTrial,
    trialStartedAt: row?.smart_ai_trial_started_at || null,
    trialEndsAt: null,
    trialUses,
    trialUsesRemaining: credits,
    dailyAiUses,
    dailyAiRemaining: credits,
    createdAt: row?.created_at,
  };
}
export function paymentInput(body, now = new Date()) {
  const packId = body?.pack ?? body?.plan ?? '';
  if (!Object.hasOwn(CREDIT_PACKS, packId)) {
    throw new Error('Choose Starter (₱100), Sulit Shopper (₱250), Negosyo / Store (₱500), or Pakyaw / Pro (₱1,000).');
  }
  const pack = CREDIT_PACKS[packId];
  const reference = typeof body?.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  const paidOn = typeof body?.paidOn === 'string' ? body.paidOn : '';
  if (!/^[A-Z0-9][A-Z0-9-]{5,79}$/.test(reference)) throw new Error('Enter the payment reference (6–80 letters, numbers or hyphens).');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)) || new Date(paidOn).toISOString().slice(0,10) !== paidOn || paidOn > new Date(now.getTime() + 8*3600000).toISOString().slice(0,10)) throw new Error('Enter a valid payment date, not a future date.');
  return {
    plan: pack.id,
    pack: pack.id,
    billingPeriod: pack.billingPeriod,
    amount: pack.price,
    creditsGranted: pack.credits,
    reference,
    paidOn,
  };
}
export function paypalPaymentInput(body, now = new Date()) {
  const packId = body?.pack ?? body?.plan ?? 'starter';
  if (!Object.hasOwn(CREDIT_PACKS, packId)) {
    throw new Error('Invalid credit pack selected.');
  }
  const pack = CREDIT_PACKS[packId];
  const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
  if (!orderId) throw new Error('PayPal order ID is required.');
  return {
    plan: pack.id,
    pack: pack.id,
    billingPeriod: pack.billingPeriod,
    amount: pack.price,
    chargedAmount: pack.paypalPrice,
    currency: 'PHP',
    creditsGranted: pack.credits,
    reference: orderId,
    paidOn: new Date(now.getTime() + 8*3600000).toISOString().slice(0, 10),
  };
}
