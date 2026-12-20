// Instant live beep feedback using Web Audio API (no external files)
export function playDetectBeep(type = 'success') {
  // Respect user preference stored in localStorage
  const soundEnabled = localStorage.getItem('budgetGuard_soundEnabled') !== 'false';
  if (!soundEnabled) return;

  // Soft double‑tone for budget/warning hits
  if (type === 'budget') {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.frequency.value = 523.25; // C5
      osc2.frequency.value = 659.25; // E5
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.start();
      osc2.start();
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.stop(ctx.currentTime + 0.1);
      osc2.stop(ctx.currentTime + 0.1);
    } catch (_) { /* best‑effort */ }
    // optional haptic feedback
    navigator.vibrate?.(40);
    return;
  }

  // Crisp short beep for success (item, barcode, voice)
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880; // A5
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch (_) { /* best‑effort */ }
  // optional haptic feedback
  navigator.vibrate?.(30);
}