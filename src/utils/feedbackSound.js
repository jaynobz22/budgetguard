import { selectFilipinoVoice } from '../lib/buddy-voice.mjs'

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
  // Buddy answers: rising three notes = understood and saved, two low notes = say it again
  gets: { volume: 0.18, notes: [[880, 0, 0.08], [1174.66, 0.08, 0.08], [1567.98, 0.16, 0.18]], vibrate: 40 },
  retry: { volume: 0.2, notes: [[330, 0, 0.14], [330, 0.2, 0.2]], vibrate: [70, 60, 70] },
  undo: { volume: 0.18, notes: [[587.33, 0, 0.1], [392, 0.1, 0.18]], vibrate: 30 },
  budget: { volume: 0.1, notes: [[523.25, 0, 0.15], [659.25, 0, 0.15]], vibrate: 40 },
}

export function playDetectBeep(type = 'success') {
  // Respect the user's sound setting
  try { if (localStorage.getItem('budgetGuard_soundEnabled') === 'false') return } catch { /* Storage restrictions should not block feedback audio. */ }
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

// The buddy also says its answer out loud on the phone speaker, unless switched off.
const VOICE_KEY = 'budgetGuard_buddyVoice'
let speakingUntil = 0
let speechRequest = 0
let speechTimer = null
export const buddyVoiceOn = () => localStorage.getItem(VOICE_KEY) !== 'false'
export const setBuddyVoice = on => {
  localStorage.setItem(VOICE_KEY, on ? 'true' : 'false')
  if (!on) { speechRequest++; clearTimeout(speechTimer); window.speechSynthesis?.cancel(); speakingUntil = 0 }
}
// While the buddy talks (and a moment after), the mic must not take its words as a new command.
export const isBuddySpeaking = () => Date.now() < speakingUntil

function voiceReady(synth) {
  const voice = selectFilipinoVoice(synth.getVoices())
  if (voice) return Promise.resolve(voice)
  return new Promise(resolve => {
    let timer
    const finish = () => {
      clearTimeout(timer)
      synth.removeEventListener?.('voiceschanged', changed)
      resolve(selectFilipinoVoice(synth.getVoices()))
    }
    const changed = () => { if (selectFilipinoVoice(synth.getVoices())) finish() }
    synth.addEventListener?.('voiceschanged', changed)
    timer = setTimeout(finish, 1200)
  })
}

export async function speakBuddy(text) {
  if (localStorage.getItem('budgetGuard_soundEnabled') === 'false' || !buddyVoiceOn()) return
  const synth = window.speechSynthesis
  const report = available => window.dispatchEvent(new CustomEvent('budgetguard-buddy-voice', { detail: available }))
  if (!synth || !window.SpeechSynthesisUtterance || !text) { report(false); return }
  const request = ++speechRequest
  clearTimeout(speechTimer)
  try {
    const voice = await voiceReady(synth)
    if (request !== speechRequest || !buddyVoiceOn()) return
    report(Boolean(voice))
    if (!voice) return // Keep beep + pop-up instead of reading Filipino words in an English accent.
    const words = new SpeechSynthesisUtterance(String(text).replace(/[!]/g, ''))
    words.voice = voice
    words.lang = voice.lang || 'fil-PH'
    words.rate = 1
    words.volume = 1
    speakingUntil = Date.now() + 3000
    words.onend = words.onerror = () => { speakingUntil = Date.now() + 700 }
    synth.cancel()
    speechTimer = setTimeout(() => {
      if (request === speechRequest && buddyVoiceOn() && localStorage.getItem('budgetGuard_soundEnabled') !== 'false') synth.speak(words)
      else speakingUntil = 0
    }, 320) // right after the beep
  } catch (_) { speakingUntil = 0; report(false) }
}
