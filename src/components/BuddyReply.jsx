import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BUDDY_SHOW_MS, BUDDY_SOUND } from '../lib/buddyReply.mjs'
import { buddyVoiceOn, playDetectBeep, setBuddyVoice, speakBuddy } from '../utils/feedbackSound'

// say(reply) shows the buddy's answer for a few seconds and plays its beep.
export function useBuddy() {
  const [reply, setReply] = useState(null)
  const timer = useRef(null)
  const count = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const say = useCallback(next => {
    if (!next) return
    clearTimeout(timer.current)
    playDetectBeep(BUDDY_SOUND[next.tone] || 'gets')
    speakBuddy(next.title)
    setReply({ ...next, id: ++count.current })
    timer.current = setTimeout(() => setReply(null), BUDDY_SHOW_MS)
  }, [])
  return [reply, say]
}

const ICONS = {
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  retry: <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" />,
  undo: <path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6" />,
  fail: <path d="M12 7v6M12 16.5v.5" />,
}

export default function BuddyReply({ reply }) {
  if (!reply || typeof document === 'undefined') return null
  return createPortal(
    <div key={reply.id} className={`bg-buddy is-${reply.tone}`} role="status" aria-live="polite" data-tone={reply.tone}>
      <span className="bg-buddy-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{ICONS[reply.tone] || ICONS.ok}</svg>
      </span>
      <span className="bg-buddy-text">
        <strong>{reply.title}</strong>
        {reply.detail && <span>{reply.detail}</span>}
      </span>
    </div>,
    document.body,
  )
}

// Lets the shopper keep the pop-up and beep but silence the spoken answer.
export function BuddyVoiceToggle() {
  const [on, setOn] = useState(buddyVoiceOn)
  const [available, setAvailable] = useState(null)
  useEffect(() => {
    const changed = event => setAvailable(event.detail)
    window.addEventListener('budgetguard-buddy-voice', changed)
    return () => window.removeEventListener('budgetguard-buddy-voice', changed)
  }, [])
  return <><button type="button" className="bg-buddy-voice" role="switch" aria-checked={on}
    onClick={() => { setBuddyVoice(!on); setOn(!on) }}>Buddy voice on speaker: <b>{on ? 'On' : 'Off'}</b></button>
    {on && available === false && <p className="text-soft" role="status">Filipino voice is unavailable on this device. Beeps and pop-ups still work. Enable a Filipino/Tagalog voice in your device’s speech settings if available.</p>}
  </>
}
