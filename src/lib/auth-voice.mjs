const spokenEmailPattern = /([a-z0-9.!#$%&'*+/=?^_`{|}~-]+(?:\s+[a-z0-9.!#$%&'*+/=?^_`{|}~-]+)*)\s*@\s*([a-z0-9-]+(?:\s*\.\s*[a-z0-9-]+)+)/i

export function parseAuthVoiceDetails(transcript, includeName) {
  const source = String(transcript || '').trim()
  let emailSource = source
  let nameSource = ''
  const emailCues = [...source.matchAll(/\b(?:my\s+)?email(?:\s+address)?(?:\s+(?:is|ko(?:\s+ay)?))?\b/gi)]
  if (emailCues.length) {
    const cue = emailCues[emailCues.length - 1]
    nameSource = source.slice(0, cue.index)
    emailSource = source.slice(cue.index + cue[0].length)
  } else {
    const separator = Math.max(source.lastIndexOf(','), source.lastIndexOf(';'))
    if (separator >= 0) {
      nameSource = source.slice(0, separator)
      emailSource = source.slice(separator + 1)
    }
  }
  const normalizedEmail = emailSource
    .toLowerCase()
    .replace(/\b(?:at sign|at)\b/g, ' @ ')
    .replace(/\b(?:dot|period)\b/g, ' . ')
    .replace(/\b(?:underscore|under score)\b/g, '_')
    .replace(/\b(?:dash|hyphen)\b/g, '-')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\.\s*/g, '.')
  const match = spokenEmailPattern.exec(normalizedEmail)
  if (!match) return null

  const email = `${match[1].replace(/\s+/g, '')}@${match[2].replace(/\s+/g, '')}`
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null

  if (!includeName) return { email }

  const fullName = nameSource
    .replace(/\b(?:my name is|name is|my name|this is|i am|name|my email is|email address is|email is|my email|email|and|at|please|ang pangalan ko ay|pangalan ko ay|pangalan ko|ako si|email ko ay|email ko)\b/gi, ' ')
    .replace(/[^\p{L}\p{M}' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return { fullName, email }
}

export function isAuthVoiceConfirmation(transcript, mode) {
  const command = String(transcript || '')
    .toLowerCase()
    .replace(/[.!?,;:'"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const commands = mode === 'register'
    ? ['register', 'create account', 'sign up', 'sign me up']
    : ['login', 'log in', 'sign in']
  return commands.includes(command)
}
