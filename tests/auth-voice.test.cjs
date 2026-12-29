const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

test('voice auth extracts name and converts spoken email separators without retaining the password', async () => {
  const { parseAuthVoiceDetails } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.deepEqual(
    parseAuthVoiceDetails('My name is Maria Dela Cruz and my email is maria dot dela cruz at gmail dot com', true),
    { fullName: 'Maria Dela Cruz', email: 'maria.delacruz@gmail.com' },
  )
})

test('voice login extracts only an email and rejects incomplete account details', async () => {
  const { parseAuthVoiceDetails } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.deepEqual(parseAuthVoiceDetails('juan at example dot com', false), { email: 'juan@example.com' })
  assert.equal(parseAuthVoiceDetails('no email provided', false), null)
  assert.deepEqual(parseAuthVoiceDetails('maria at example dot com', true), { fullName: '', email: 'maria@example.com' })
})

test('voice registration accepts Taglish cues and preserves non-Latin names', async () => {
  const { parseAuthVoiceDetails, parseAuthVoiceName } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.deepEqual(
    parseAuthVoiceDetails('Ang pangalan ko ay Maria Dela Cruz at email ko ay maria dot dela cruz at gmail dot com', true),
    { fullName: 'Maria Dela Cruz', email: 'maria.delacruz@gmail.com' },
  )
  assert.deepEqual(
    parseAuthVoiceDetails('نور أحمد, noor at example dot com', true),
    { fullName: 'نور أحمد', email: 'noor@example.com' },
  )
  assert.equal(parseAuthVoiceName('Ang pangalan ko ay Maria Dela Cruz'), 'Maria Dela Cruz')
  assert.equal(parseAuthVoiceName('My full name is Maria Dela Cruz'), 'Maria Dela Cruz')
  assert.equal(parseAuthVoiceName('Me llamo María García'), 'María García')
  assert.equal(parseAuthVoiceName('我叫李小明'), '李小明')
  assert.equal(parseAuthVoiceName('!!!'), null)
})

test('voice authentication requires a clear spoken submit command', async () => {
  const { isAuthVoiceConfirmation } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.equal(isAuthVoiceConfirmation('Register.', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('create account', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('sign up', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('signup', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('login!', 'login'), true)
  assert.equal(isAuthVoiceConfirmation('do not register', 'register'), false)
  assert.equal(isAuthVoiceConfirmation('sign in', 'register'), false)
})

test('voice AI requests send only the stage and recognized transcript', async () => {
  const { requestAuthVoiceParse } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  const originalFetch = global.fetch
  let requestBody
  global.fetch = async (url, options) => {
    assert.equal(url, '/api/auth/voice-parse')
    requestBody = JSON.parse(options.body)
    return Response.json(requestBody.stage === 'login'
      ? { intent: 'login', email: 'maria@example.com' }
      : { fullName: 'Maria Dela Cruz' })
  }
  try {
    assert.deepEqual(await requestAuthVoiceParse('name', 'Maria Dela Cruz'), { fullName: 'Maria Dela Cruz' })
    assert.deepEqual(requestBody, { stage: 'name', transcript: 'Maria Dela Cruz' })
    assert.deepEqual(await requestAuthVoiceParse('login', 'i-login mo ako sa maria at example dot com'), {
      intent: 'login', email: 'maria@example.com',
    })
    assert.deepEqual(requestBody, { stage: 'login', transcript: 'i-login mo ako sa maria at example dot com' })
  } finally {
    global.fetch = originalFetch
  }
})

test('voice login parser accepts a natural-language request and returns only its selected email', async () => {
  const { authVoiceResult } = await import(pathToFileURL(path.resolve('ai/auth-voice.mjs')).href)
  const payload = {
    candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: 'login', email: 'maria@example.com', confidence: 0.99 }) }] } }],
  }
  assert.deepEqual(authVoiceResult(payload, 'login'), { intent: 'login', email: 'maria@example.com' })
  await assert.rejects(
    Promise.resolve().then(() => authVoiceResult({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: 'other', email: '', confidence: 0.2 }) }] } }],
    }, 'login')),
    error => error.status === 422,
  )
})

test('voice AI request errors retain their HTTP status for useful retry feedback', async () => {
  const { requestAuthVoiceParse } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  const originalFetch = global.fetch
  global.fetch = async () => Response.json({ error: 'Try again later.' }, { status: 429 })
  try {
    await assert.rejects(requestAuthVoiceParse('email', 'maria@example.com'), error => {
      assert.equal(error.status, 429)
      assert.equal(error.message, 'Try again later.')
      return true
    })
  } finally {
    global.fetch = originalFetch
  }
})

test('voice signup tickets are email-bound and expire', async () => {
  const { createAuthVoiceTicket, verifyAuthVoiceTicket } = await import(pathToFileURL(path.resolve('ai/auth-voice.mjs')).href)
  const originalNow = Date.now
  const start = 1_700_000_000_000
  Date.now = () => start
  try {
    const ticket = await createAuthVoiceTicket('test-secret-that-is-long-enough', 'Maria@Example.com')
    assert.equal(await verifyAuthVoiceTicket('test-secret-that-is-long-enough', ticket, 'maria@example.com'), true)
    assert.equal(await verifyAuthVoiceTicket('test-secret-that-is-long-enough', ticket, 'other@example.com'), false)
    assert.equal(await verifyAuthVoiceTicket('test-secret-that-is-long-enough', 'a'.repeat(1025), 'maria@example.com'), false)
    Date.now = () => start + 31 * 60 * 1000
    assert.equal(await verifyAuthVoiceTicket('test-secret-that-is-long-enough', ticket, 'maria@example.com'), false)
  } finally {
    Date.now = originalNow
  }
})
