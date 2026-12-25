export default function VoiceMode({ mode, onChange, disabled }) {
  return <div><div className="bg-store-langs" aria-label="Listening mode">
    {[['single', 'Isang Utos'], ['continuous', 'Tuloy-tuloy']].map(([id, label]) => <button key={id} type="button" disabled={disabled} aria-pressed={mode === id} onClick={() => onChange(id)}>{label}</button>)}
  </div><p className="text-xs text-soft">Isang Utos: tap once, say the complete command, then pause. The app processes automatically; no second tap is needed. Hold the phone near your mouth. This does not identify your voice or block every nearby voice.</p></div>
}
