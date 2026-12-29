const { test } = require('node:test')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const path = require('node:path')

test('voice registration accepts direct audio and rejects browser-transcribed signup stages', async () => {
  const { authVoiceInput, authVoiceResult } = await import(pathToFileURL(path.resolve('ai/auth-voice.mjs')).href)
  assert.deepEqual(authVoiceInput({ stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==' }), {
    stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==',
  })
  assert.throws(() => authVoiceInput({ stage: 'name', transcript: 'Maria Dela Cruz' }))
  assert.throws(() => authVoiceInput({ stage: 'details', audioMime: 'text/plain', audioBase64: 'YQ==' }))
  assert.throws(() => authVoiceInput({ stage: 'details', audioMime: 'audio/webm', audioBase64: 'A'.repeat(2_000_001) }))
  const result = authVoiceResult({
    candidates: [{ content: { parts: [{ text: JSON.stringify({
      fullName: 'Maria Dela Cruz', email: 'maria@example.com', registerIntent: true, confidence: 0.99,
    }) }] } }],
  }, 'details')
  assert.deepEqual(result, { fullName: 'Maria Dela Cruz', email: 'maria@example.com', registerIntent: true })
})

test('voice registration accepts name and email in either order and permits partial details', async () => {
  const { authVoiceResult } = await import(pathToFileURL(path.resolve('ai/auth-voice.mjs')).href)
  const payload = value => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] })
  assert.deepEqual(authVoiceResult(payload({
    fullName: 'نور أحمد', email: 'noor@example.com', registerIntent: false, confidence: 0.99,
  }), 'details'), {
    fullName: 'نور أحمد', email: 'noor@example.com', registerIntent: false,
  })
  assert.deepEqual(authVoiceResult(payload({
    fullName: '', email: 'noor@example.com', registerIntent: false, confidence: 0.99,
  }), 'details'), {
    fullName: '', email: 'noor@example.com', registerIntent: false,
  })
  assert.throws(() => authVoiceResult(payload({
    fullName: '', email: '', registerIntent: false, confidence: 0.99,
  }), 'details'), error => error.status === 422)
  assert.throws(() => authVoiceResult(payload({
    fullName: '', email: 'not-an-email', registerIntent: false, confidence: 0.99,
  }), 'details'), error => error.status === 422)
  assert.throws(() => authVoiceResult(payload({
    fullName: 'Maria Dela Cruz', email: '', registerIntent: false, confidence: 0.2,
  }), 'details'), error => error.status === 422)
})

test('voice signup sends recorded audio while login sends only its transcript', async () => {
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
    assert.deepEqual(await requestAuthVoiceParse('details', { audioMime: 'audio/webm', audioBase64: 'YQ==' }), { fullName: 'Maria Dela Cruz' })
    assert.deepEqual(requestBody, { stage: 'details', audioMime: 'audio/webm', audioBase64: 'YQ==' })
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
    await assert.rejects(requestAuthVoiceParse('login', 'maria@example.com'), error => {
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
