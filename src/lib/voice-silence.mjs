// Local level detection only; no upload or identity inference.
export const SPEECH_PAUSE_MS = 1000
export function createPauseDetector(startedAt = 0) {
  let voicedMs = 0, lastVoice = null, previous = startedAt, fired = false
  return (rms, now) => {
    const elapsed = Math.max(0, Math.min(100, now - previous)); previous = now
    if (fired || now - startedAt < 400) return false // ignore the start beep
    if (rms >= 0.025) {
      voicedMs += elapsed; lastVoice = now
    }
    if (voicedMs >= 200 && lastVoice !== null && now - lastVoice >= SPEECH_PAUSE_MS) {
      fired = true; return true
    }
    return false
  }
}
export function watchSpeechPause(stream, onPause) {
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return () => {}
  let context, source, timer
  const dispose = () => {
    clearInterval(timer)
    try { source?.disconnect() } catch {}
    if (context && context.state !== 'closed') context.close().catch(() => {})
  }
  try {
    context = new Context()
    context.resume().catch(() => {})
    source = context.createMediaStreamSource(stream)
    const analyser = context.createAnalyser(); analyser.fftSize = 2048
    source.connect(analyser) // not connected to speaker: no microphone echo
    const samples = new Float32Array(analyser.fftSize)
    const detect = createPauseDetector(performance.now())
    timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      const rms = Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length)
      if (detect(rms, performance.now())) { dispose(); onPause() }
    }, 50)
    return dispose
  } catch { dispose(); return () => {} }
}
