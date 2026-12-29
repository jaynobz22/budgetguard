const spokenEmailPattern = /([a-z0-9.!#$%&'*+/=?^_`{|}~-]+(?:\s+[a-z0-9.!#$%&'*+/=?^_`{|}~-]+)*)\s*@\s*([a-z0-9-]+(?:\s*\.\s*[a-z0-9-]+)+)/i

export function parseAuthVoiceName(transcript) {
  const fullName = String(transcript || '')
    .trim()
    .replace(/^(?:ang\s+)?pangalan\s+ko\s+ay\s*/i, '')
    .replace(/^(?:ako\s+si|si)\s*/i, '')
    .replace(/^(?:my\s+full\s+name\s+is|my\s+name\s+is|name\s+is|my\s+name|this\s+is|i\s+am|i'm|me\s+llamo|mi\s+nombre\s+es|je\s+m['’]appelle|mon\s+nom\s+est|nama\s+saya|saya\s+bernama|मेरा\s+नाम(?:\s+है)?|اسمي|أنا\s+اسمي|ฉันชื่อ|ผมชื่อ|ดิฉันชื่อ|私の名前は|私は|わたしは|我叫|我的名字是|tôi\s+tên\s+là|tên\s+tôi\s+là)\s*/iu, '')
    .replace(/(?:です|입니다)$/u, '')
    .replace(/[^\p{L}\p{M}' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return /[\p{L}\p{M}]{2}/u.test(fullName) ? fullName : null
}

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

export function isAuthVoiceFieldConfirmation(transcript) {
  const confirmation = String(transcript || '')
    .toLowerCase()
    .replace(/[.!?,;:'"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return ['ok', 'okay', 'yes', 'yeah', 'yep', 'correct', 'tama', 'oo', 'sige', 'tama na', 'thats right', 'that is right'].includes(confirmation)
}

export async function requestAuthVoiceParse(stage, transcript) {
  let response
  try {
    response = await fetch('/api/auth/voice-parse', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage, transcript }),
    })
  } catch {
    throw new Error('Voice AI could not connect. Try again or type the field manually.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw Object.assign(
      new Error(data.error || 'Voice AI could not understand that. Try again or type the field manually.'),
      { status: response.status },
    )
  }
  return data
}

export function isAuthVoiceConfirmation(transcript, mode) {
  const command = String(transcript || '')
    .toLowerCase()
    .replace(/[.!?,;:'"“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const commands = mode === 'register'
    ? ['register', 'register now', 'register na', 'create account', 'sign up', 'sign-up', 'signup', 'sign me up']
    : ['login', 'log in', 'sign in']
  return commands.includes(command)
}

export function isAuthVoiceLoginIntent(transcript) {
  const command = String(transcript || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  return /^(?:please\s+)?(?:i\s+)?(?:log\s*in|login)(?:\s+(?:me(?:\s+in)?|mo\s+ako|ako))?(?:\s+please)?$/.test(command)
    || /^(?:i\s+want\s+to\s+)?(?:log\s*in|login)(?:\s+me(?:\s+in)?)?(?:\s+please)?$/.test(command)
    || /^(?:please\s+)?(?:log\s+me\s+in|sign\s+in|sign\s+me\s+in)(?:\s+please)?$/.test(command)
    || /^(?:can|could)\s+you\s+(?:log\s*in|login|log\s+me\s+in|sign\s+me\s+in)(?:\s+please)?$/.test(command)
    || /^(?:please\s+)?mag\s+(?:log\s*in|login)(?:\s+ako)?(?:\s+please)?$/.test(command)
    || /^pakilogin(?:\s+mo)?(?:\s+ako)?(?:\s+please)?$/.test(command)
}
