// Instant beep feedback using the Web Audio API (no external files).
// One shared audio context: phones allow only a few, and a new one per beep goes silent.
let audio = null
let lastType = ''
let lastAt = 0

function context() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  if (!audio || audio.state === 'closed') audio = new Ctx()
  if (audio.state === 'suspended') audio.resume()
  return audio
}

// Each note: [frequency in Hz, start offset in seconds, length in seconds]
const TONES = {
  success: { volume: 0.18, notes: [[880, 0, 0.12]], vibrate: 30 },
  start: { volume: 0.18, notes: [[660, 0, 0.09], [990, 0.1, 0.12]], vibrate: 30 },
  stop: { volume: 0.18, notes: [[990, 0, 0.09], [660, 0.1, 0.14]], vibrate: [30, 40, 30] },
  budget: { volume: 0.1, notes: [[523.25, 0, 0.15], [659.25, 0, 0.15]], vibrate: 40 },
}

export function playDetectBeep(type = 'success') {
  // Respect the user's sound setting
  if (localStorage.getItem('budgetGuard_soundEnabled') === 'false') return
  const tone = TONES[type] || TONES.success
  // Several items heard in one breath give one beep, not a stack of them
  const now = Date.now()
  if (type === lastType && now - lastAt < 150) return
  lastType = type
  lastAt = now
  try {
    const ctx = context()
    if (ctx) {
      for (const [frequency, offset, length] of tone.notes) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const at = ctx.currentTime + offset
        osc.type = 'sine'
        osc.frequency.value = frequency
        gain.gain.setValueAtTime(tone.volume, at)
        gain.gain.exponentialRampToValueAtTime(0.001, at + length)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(at)
        osc.stop(at + length)
      }
    }
  } catch (_) { /* best effort */ }
  try { navigator.vibrate?.(tone.vibrate) } catch (_) { /* best effort */ }
}
