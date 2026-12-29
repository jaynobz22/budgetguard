const { test } = require('node:test')
const assert = require('node:assert/strict')
const load = () => import('../src/lib/trialNotice.mjs')
const user = (credits, extra = {}) => ({ id: 7, plan: 'free_taste', credits, hasPaidTopup: false, trialUsesRemaining: credits, ...extra })

test('fresh free trial shows 25 credits with no time expiration and no warning', async () => {
  const { trialStatus } = await load()
  const s = trialStatus(user(25))
  assert.equal(s.level, 'active')
  assert.equal(s.credits, 25)
  assert.equal(s.uses, 25)
  assert.equal(s.freeTaste, true)
})

test('warning starts at 3 credits left, not at 4', async () => {
  const { trialStatus } = await load()
  assert.equal(trialStatus(user(4)).level, 'active')
  const s = trialStatus(user(3))
  assert.equal(s.level, 'warning')
  assert.equal(s.message, 'only 3 credits left')
  assert.equal(trialStatus(user(1)).message, 'only 1 credit left')
})

test('ended notice appears when credits reach 0', async () => {
  const { trialStatus } = await load()
  const s = trialStatus(user(0, { plan: 'free' }))
  assert.equal(s.level, 'ended')
  assert.equal(s.reason, 'uses')
  assert.equal(s.credits, 0)
})

test('paid top-up users show active credit balance and null user returns none', async () => {
  const { trialStatus } = await load()
  const paid = trialStatus(user(250, { plan: 'credits', hasPaidTopup: true }))
  assert.equal(paid.level, 'active')
  assert.equal(paid.credits, 250)
  assert.equal(paid.freeTaste, false)
  assert.equal(trialStatus(null).level, 'none')
})

test('unlimited credit users return unlimited status with no low-credit warning', async () => {
  const { trialStatus } = await load()
  const unli = trialStatus(user(0, { plan: 'unlimited', unlimitedCredits: true }))
  assert.equal(unli.level, 'unlimited')
  assert.equal(unli.unlimited, true)
  assert.equal(unli.freeTaste, false)
})

