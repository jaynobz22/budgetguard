// Use actual Filipino/Tagalog voices, never an English voice as a fallback.
export function selectFilipinoVoice(voices) {
  const matches = voices.filter(v => /^(fil|tl)([-_]|$)/i.test(v.lang) || (!/^en([-_]|$)/i.test(v.lang) && /filipino|tagalog/i.test(v.name)))
  return matches.find(v => /^(fil|tl)[-_]PH$/i.test(v.lang)) || matches[0] || null
}
