import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkGoogle, decide, liveH5 } from './watch.mjs'

const endpoint = 'https://script.google.com/macros/s/' + 'a'.repeat(48) + '/exec'
const key = '0'.repeat(64)
const first = Date.parse('2026-12-29T13:39:00Z')
const end = Date.parse('2027-01-11T16:00:00Z')
const defaults = { now: first, status: 'approved', delivery: 'unconfirmed', enabled: false, live: false }
const decision = (args = {}) => decide({ ...defaults, ...args })
test('activates only in the Taipei window and never via an ambiguous status', () => {
  assert.equal(decision(), 'enable')
  assert.equal(decision({ now: Date.parse('2026-12-28T15:59:59Z') }), 'preview')
  assert.equal(decision({ now: end - 1000 }), 'enable')
  assert.equal(decision({ now: end }), 'expired')
  for (const status of ['pending', 'review', 'rejected']) assert.equal(decision({ status }), status)
  for (const status of ['error', 'denied', null, 'approved\n']) assert.throws(() => decision({ status }))
  assert.equal(decision({ override: 'disabled' }), 'disabled')
  assert.equal(decision({ status: 'approved', delivery: 'confirmed' }), 'enable')
})
test('recovery, manual override, confirmed delivery and no duplicate deploy', () => {
  assert.equal(decision({ enabled: true }), 'retry')
  assert.equal(decision({ enabled: true, live: true }), 'deployed')
  assert.equal(decision({ enabled: true, live: true, delivery: 'confirmed' }), 'served')
  assert.equal(decision({ enabled: true, live: true, delivery: 'unknown' }), 'deployed')
  assert.equal(decision({ enabled: true, live: true, status: 'rejected' }), 'revoke')
  assert.equal(decision({ enabled: true, live: true, status: 'pending' }), 'review')
  assert.equal(decision({ override: 'approved', live: true }), 'deployed')
  assert.equal(decision({ override: 'unknown' }), 'disabled')
})
test('send the key only to the pinned Apps Script host, never replay it on redirect', async () => {
  let requests = 0
  const result = await checkGoogle(endpoint, key, async (url, opts) => {
    ++requests
    assert.equal(opts.redirect, 'manual')
    if (requests === 1) {
      assert.equal(opts.body, key)
      assert.equal(opts.method, 'POST')
      assert.equal(String(url), endpoint)
      return Response.redirect('https://script.googleusercontent.com/macros/echo?u=test', 302)
    }
    assert.equal(opts.body, undefined)
    assert.equal(opts.method, 'GET')
    return Response.json({ status: 'pending', delivery: 'unconfirmed' })
  })
  assert.equal(requests, 2)
  assert.deepEqual(result, { status: 'pending', delivery: 'unconfirmed' })
  await assert.rejects(checkGoogle(endpoint.replace('.com/', '.com.invalid/'), key))
  await assert.rejects(checkGoogle(endpoint, ''))
  await assert.rejects(
    checkGoogle(endpoint, key, async () => Response.redirect('https://example.org/', 302))
  )
  await assert.rejects(checkGoogle(endpoint, key, async () => Response.redirect(endpoint, 307)))
  for (const data of [
    { status: 'approved', delivery: 'bad' },
    { status: 'approved', delivery: 'confirmed', mail: 'private' },
    { status: 'denied', delivery: 'unknown' },
    null,
  ]) {
    await assert.rejects(checkGoogle(endpoint, key, async () => Response.json(data)))
  }
})
test('verify live script with no execution, ad contact or foreign URL fetch', async () => {
  const mock = async (url) =>
    new Response(
      String(url).endsWith('/')
        ? '<script type="module" crossorigin src="./assets/index-A_x8w.js"></script>'
        : 'manual-pause mission-complete-next pagead2.googlesyndication.com'
    )
  assert.equal(await liveH5(mock), true)
  assert.equal(
    await liveH5(async (u) => (String(u).endsWith('/') ? mock(u) : new Response('plain'))),
    false
  )
  await assert.rejects(
    liveH5(async () => new Response('<script src="https://evil.example.com/xxx"></script>'))
  )
  await assert.rejects(liveH5(async () => new Response('down', { status: 502 })))
})

test('a withdrawn grant cannot leave a previous live build after an interrupted dispatch', () => {
  assert.equal(decision({ status: 'rejected', live: true, enabled: false }), 'retry-disable')
  assert.equal(decision({ status: 'rejected', live: false, enabled: false }), 'rejected')
  assert.equal(decision({ status: 'rejected', live: true, override: 'approved' }), 'review')
})
