// When the SMART AI Free Taste banner turns into a warning, and what it says.
export const TRIAL_WARN_USES = 3
export const TRIAL_WARN_MS = 24 * 60 * 60 * 1000
const ENDED_NOTICE_MS = 7 * 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000

export function timeLeftText(ms) {
  if (ms < HOUR) return 'less than 1 hour left'
  const days = Math.ceil(ms / (24 * HOUR))
  if (days >= 2) return `${days} days left`
  const hours = Math.ceil(ms / HOUR)
  return hours === 1 ? '1 hour left' : `${hours} hours left`
}

export function trialStatus(user, now = Date.now()) {
  if (!user || user.plan === 'smart_ai' || !user.trialEndsAt) return { level: 'none' }
  const end = Date.parse(user.trialEndsAt)
  if (!Number.isFinite(end)) return { level: 'none' }
  const ms = end - now
  const uses = Math.max(0, Number(user.trialUsesRemaining) || 0)
  const key = `${user.id ?? user.email ?? 'me'}:${end}`
  if (!user.aiTrial || ms <= 0 || uses <= 0) {
    // Tell the shopper once that it ended; stay quiet for long-finished trials.
    return ms > -ENDED_NOTICE_MS ? { level: 'ended', reason: ms > 0 ? 'uses' : 'time', key } : { level: 'none' }
  }
  const time = timeLeftText(ms)
  const lowUses = uses <= TRIAL_WARN_USES, lowTime = ms <= TRIAL_WARN_MS
  if (!lowUses && !lowTime) return { level: 'active', time, uses, key }
  const usesText = uses === 1 ? 'only 1 AI use left' : `only ${uses} AI uses left`
  const message = lowUses && lowTime ? `${usesText} and ${time}` : lowUses ? usesText : time
  return { level: 'warning', time, uses, key, message }
}
