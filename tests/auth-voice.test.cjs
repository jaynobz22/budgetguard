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
  const { parseAuthVoiceDetails } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.deepEqual(
    parseAuthVoiceDetails('Ang pangalan ko ay Maria Dela Cruz at email ko ay maria dot dela cruz at gmail dot com', true),
    { fullName: 'Maria Dela Cruz', email: 'maria.delacruz@gmail.com' },
  )
  assert.deepEqual(
    parseAuthVoiceDetails('نور أحمد, noor at example dot com', true),
    { fullName: 'نور أحمد', email: 'noor@example.com' },
  )
})

test('voice authentication requires a clear spoken submit command', async () => {
  const { isAuthVoiceConfirmation } = await import(pathToFileURL(path.resolve('src/lib/auth-voice.mjs')).href)
  assert.equal(isAuthVoiceConfirmation('Register.', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('create account', 'register'), true)
  assert.equal(isAuthVoiceConfirmation('login!', 'login'), true)
  assert.equal(isAuthVoiceConfirmation('do not register', 'register'), false)
  assert.equal(isAuthVoiceConfirmation('sign in', 'register'), false)
})
