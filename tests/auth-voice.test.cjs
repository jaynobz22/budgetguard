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

test('voice field confirmations accept natural short confirmations', async () => {
  const { isAuthVoiceFieldConfirmation } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  for (const transcript of ['okay', 'yes', 'correct', 'tama', 'oo', 'sige']) {
    assert.equal(isAuthVoiceFieldConfirmation(transcript), true)
  }
  assert.equal(isAuthVoiceFieldConfirmation('do that'), false)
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

test('voice login recognizes natural one-phrase sign-in requests without treating unrelated speech as intent', async () => {
  const { isAuthVoiceLoginIntent } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  for (const phrase of ['I login mo ako', 'i-login mo ako', 'log me in', 'log me in please', 'please log me in', 'I want to login', 'can you log me in', 'login', 'mag login ako', 'pakilogin mo ako', 'sign in']) {
    assert.equal(isAuthVoiceLoginIntent(phrase), true, phrase)
  }
  for (const phrase of ['my email is maria@example.com', 'log in later', 'register']) {
    assert.equal(isAuthVoiceLoginIntent(phrase), false, phrase)
  }
})

test('voice AI requests send only the stage and recognized transcript', async () => {
  const { requestAuthVoiceParse } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  const originalFetch = global.fetch
  let requestBody
  global.fetch = async (url, options) => {
    assert.equal(url, '/api/auth/voice-parse')
    requestBody = JSON.parse(options.body)
    return Response.json({ fullName: 'Maria Dela Cruz' })
  }
  try {
    assert.deepEqual(await requestAuthVoiceParse('name', 'Maria Dela Cruz'), { fullName: 'Maria Dela Cruz' })
    assert.deepEqual(requestBody, { stage: 'name', transcript: 'Maria Dela Cruz' })
  } finally {
    global.fetch = originalFetch
  }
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
