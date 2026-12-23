import { useEffect, useState } from 'react'

export default function SmartAIBanner({ user, onUpgrade }) {
  const [, setTick] = useState(0)
  useEffect(() => { const timer = setInterval(() => setTick(n => n + 1), 60000); return () => clearInterval(timer) }, [])
  if (!user?.aiTrial || user.plan === 'smart_ai' || !user.trialEndsAt) return null
  const milliseconds = Date.parse(user.trialEndsAt) - Date.now()
  if (milliseconds <= 0) return null
  const days = Math.ceil(milliseconds / 86400000)
  const hours = Math.ceil(milliseconds / 3600000)
  const time = days >= 2 ? `${days} days left` : `${hours} hours left`
  return <aside className="bg-ai-banner" aria-label="SMART AI Free Taste">
    <div><strong>SMART AI Free Taste</strong><span>{time} · {user.trialUsesRemaining}/25 AI uses remaining</span></div>
    <button type="button" onClick={onUpgrade}>Upgrade Now</button>
  </aside>
}
