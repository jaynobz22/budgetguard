const { test } = require('node:test')
const assert = require('node:assert/strict')
test('Buddy replies choose Filipino instead of the English default', async () => {
  const { selectFilipinoVoice } = await import('../src/lib/buddy-voice.mjs')
  const fil = { name: 'Filipino', lang: 'fil-PH' }
  assert.equal(selectFilipinoVoice([{ name: 'English', lang: 'en-US', default: true }, fil]), fil)
})
test('Tagalog is supported and Philippine Filipino takes priority', async () => {
  const { selectFilipinoVoice } = await import('../src/lib/buddy-voice.mjs')
  const tl = { name: 'Tagalog', lang: 'tl-PH' }
  assert.equal(selectFilipinoVoice([tl]), tl)
  const fil = { name: 'Filipino', lang: 'fil-PH' }
  assert.equal(selectFilipinoVoice([{ lang: 'fil', name: 'Filipino' }, fil]), fil)
})
test('No Filipino voice never silently selects an English accent', async () => {
  const { selectFilipinoVoice } = await import('../src/lib/buddy-voice.mjs')
  assert.equal(selectFilipinoVoice([]), null)
  assert.equal(selectFilipinoVoice([{ name: 'English Philippines', lang: 'en-PH' }, { name: 'English', lang: 'en-US' }]), null)
})
