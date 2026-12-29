import { modelJson } from './rules.mjs'

const VOICE_LIMIT = 8
const VOICE_WINDOW_MS = 15 * 60 * 1000
const VOICE_TICKET_TTL_MS = 30 * 60 * 1000
const MAX_AUDIO_BASE64_CHARS = 2_000_000
const AUDIO_TYPES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'])
let lastLimitCleanup = 0

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export function authVoiceInput(body) {
  const stage = body?.stage
  if (stage === 'login') {
    const transcript = String(typeof body?.transcript === 'string' ? body.transcript : '').replace(/\s+/g, ' ').trim()
    if (transcript.length < 2 || transcript.length > 500) throw new Error('Speak a short login request and try again.')
    return { stage, transcript }
  }
  if (stage !== 'details') throw new Error('Choose signup details or a login request.')
  const audioMime = String(body?.audioMime || '').toLowerCase().split(';')[0]
  const audioBase64 = String(body?.audioBase64 || '')
  if (!audioBase64 || audioBase64.length > MAX_AUDIO_BASE64_CHARS || !/^[A-Za-z0-9+/=]+$/.test(audioBase64)) {
    throw new Error('The recording is empty or too large. Try a shorter recording.')
  }
  if (!AUDIO_TYPES.has(audioMime)) throw new Error('This recording format is not supported. You can still type manually.')
  return { stage, audioMime, audioBase64 }
}

export function authVoiceResult(payload, stage) {
  const raw = modelJson(payload)
  const confidence = Number(raw?.confidence)
  if (!Number.isFinite(confidence) || confidence < 0.7) {
    throw Object.assign(new Error('I could not confidently recognize that. Please repeat it or type it instead.'), { status: 422 })
  }

  if (stage === 'details') {
    const fullName = String(raw?.fullName || '')
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .replace(/[^\p{L}\p{M}'’ .-]/gu, '')
      .trim()
    const rawEmail = String(raw?.email || '').trim().toLowerCase()
    const email = rawEmail
      .replace(/\s+at\s+/g, '@')
      .replace(/\s+dot\s+/g, '.')
      .replace(/\s+/g, '')
      .replace(/[.,;]+$/, '')
    if (fullName && (fullName.length < 2 || fullName.length > 100 || !/[\p{L}\p{M}]{2}/u.test(fullName))) {
      throw Object.assign(new Error('I could not confidently recognize the full name. Please repeat it or type it instead.'), { status: 422 })
    }
    if (email && (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))) {
      throw Object.assign(new Error('I could not confidently recognize the email. Please repeat it or type it instead.'), { status: 422 })
    }
    if (typeof raw?.registerIntent !== 'boolean' || (!fullName && !email && !raw.registerIntent)) {
      throw Object.assign(new Error('I could not confidently recognize the signup details. Please repeat them or type them instead.'), { status: 422 })
    }
    return { fullName, email, registerIntent: raw.registerIntent }
  }

  if (stage === 'login') {
    if (raw?.intent !== 'login') {
      throw Object.assign(new Error('I could not confirm that you want to log in. Please try again or use the form.'), { status: 422 })
    }
    const value = String(raw?.email || '').trim()
    if (!value) return { intent: 'login', email: '' }
    const email = value.replace(/[.,;]+$/, '').toLowerCase()
    if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) {
      throw Object.assign(new Error('I could not confidently recognize the requested email. Please repeat it or type it instead.'), { status: 422 })
    }
    return { intent: 'login', email }
  }

  throw Object.assign(new Error('Choose signup details or a login request.'), { status: 422 })
}

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

function base64UrlEncode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)
  return Uint8Array.from(atob(base64), character => character.charCodeAt(0))
}

export async function createAuthVoiceTicket(secret, email) {
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify({
    email: String(email).trim().toLowerCase(),
    expiresAt: Date.now() + VOICE_TICKET_TTL_MS,
  })))
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(payload))
  return `${payload}.${base64UrlEncode(signature)}`
}

export async function verifyAuthVoiceTicket(secret, ticket, email) {
  if (typeof secret !== 'string' || secret.length < 20 || typeof ticket !== 'string' || ticket.length > 1024) return false
  const [payload, signature, extra] = ticket.split('.')
  if (!payload || !signature || extra !== undefined) return false
  try {
    const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret), base64UrlDecode(signature), new TextEncoder().encode(payload))
    if (!valid) return false
    const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload)))
    return claims.email === String(email).trim().toLowerCase() && Number(claims.expiresAt) > Date.now()
  } catch {
    return false
  }
}

async function hashIp(secret, ip) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:${ip}`))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function consumeAuthVoiceLimit(request, sql, secret) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
  const ipHash = await hashIp(secret, ip)
  const now = Date.now()
  if (now - lastLimitCleanup > 60 * 60 * 1000) {
    await sql`DELETE FROM bg_auth_voice_limits WHERE window_start < NOW() - INTERVAL '1 day'`
    lastLimitCleanup = now
  }
  const windowStart = new Date(Math.floor(now / VOICE_WINDOW_MS) * VOICE_WINDOW_MS)
  const [row] = await sql`
    INSERT INTO bg_auth_voice_limits(ip_hash, window_start, request_count)
    VALUES (${ipHash}, ${windowStart}, 1)
    ON CONFLICT (ip_hash, window_start) DO UPDATE
      SET request_count = bg_auth_voice_limits.request_count + 1
    RETURNING request_count
  `
  return Number(row?.request_count) <= VOICE_LIMIT
}

export async function handleAuthVoiceParse(request, env, sql, callGemini) {
  if (request.method !== 'POST') return json({ error: 'Not found' }, 404)
  if (Number(request.headers.get('content-length') || 0) > 2_100_000) return json({ error: 'The voice request is too large.' }, 413)

  let input
  try {
    const body = await request.text()
    if (new TextEncoder().encode(body).byteLength > 2_100_000) return json({ error: 'The voice request is too large.' }, 413)
    input = authVoiceInput(JSON.parse(body))
  } catch (error) {
    return json({ error: error.message || 'Invalid voice input.' }, 400)
  }

  if (typeof env.GEMINI_API_KEY !== 'string' || env.GEMINI_API_KEY.length < 20) {
    return json({ error: 'Voice AI is unavailable right now. You can still type manually.' }, 503)
  }

  try {
    if (!await consumeAuthVoiceLimit(request, sql, env.GEMINI_API_KEY)) {
      return json({ error: 'Too many voice attempts. Wait a few minutes or type the field instead.' }, 429)
    }
    const response = await callGemini(env, 'auth', input)
    const parsed = authVoiceResult(response.payload, input.stage)
    if (input.stage !== 'details' || !parsed.email) return json(parsed)
    return json({ ...parsed, voiceTicket: await createAuthVoiceTicket(env.GEMINI_API_KEY, parsed.email) })
  } catch (error) {
    return json({ error: error.message || 'Voice AI could not complete the request. You can still type manually.' }, error.status || 503)
  }
}
