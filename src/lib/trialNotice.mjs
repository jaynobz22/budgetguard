// Credit balance notice logic (No time expiration on Free Taste or purchased credits).
export const TRIAL_WARN_USES = 3

export function creditStatus(user) {
  if (!user) return { level: 'none' }
  if (user.unlimitedCredits === true || user.plan === 'unlimited') {
    return { level: 'unlimited', credits: Infinity, unlimited: true, freeTaste: false, key: `${user.id ?? user.email ?? 'me'}:unlimited` }
  }
  if (['pro', 'premium', 'smart_ai'].includes(user.plan) && (Number(user.credits) || 0) <= 0) {
    return { level: 'none' }
  }
  const credits = Math.max(0, Number(user.credits ?? user.trialUsesRemaining) || 0)
  const key = `${user.id ?? user.email ?? 'me'}:${credits}`
  if (credits <= 0) {
    return { level: 'ended', reason: 'uses', credits: 0, uses: 0, key }
  }
  if (credits <= TRIAL_WARN_USES) {
    const usesText = credits === 1 ? 'only 1 credit left' : `only ${credits} credits left`
    return { level: 'warning', credits, uses: credits, freeTaste: user.hasPaidTopup !== true, key, message: usesText }
  }
  return { level: 'active', credits, uses: credits, freeTaste: user.hasPaidTopup !== true, key }
}

export function trialStatus(user) {
  return creditStatus(user)
}

