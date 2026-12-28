import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const code = readFileSync(new URL('Code.gs', import.meta.url), 'utf8')
const host = 'strata.riverye.com'
const subject = 'AdSense H5 Games Ads'
const auth =
  'mx.google.com; dkim=pass header.i=@google.com header.s=main; dmarc=pass (p=REJECT) header.from=google.com'
const approval = 'Your application for H5 Games Ads has been approved.'
const site = 'https://strata.riverye.com/'
const now = Date.parse('2026-12-29T13:41:00Z')
function message(text = approval + ' ' + site, options = {}) {
  const headers = {
    From: 'AdSense <adsense-noreply@google.com>',
    Subject: subject,
    'Authentication-Results': auth,
    ...options.headers,
  }
  return {
    internalDate: String(now + (options.offset ?? -1)),
    payload: {
      headers: Object.entries(headers).map(([name, value]) => ({ name, value })),
      mimeType: 'multipart/alternative',
      parts: [
        {
          mimeType: options.type ?? 'text/plain',
          body: { data: Buffer.from(text).toString('base64url') },
        },
      ],
    },
  }
}

function call(mail = [], { time = now, token = 'a'.repeat(64), rows = [], extra = false } = {}) {
  let reads = 0
  const context = vm.createContext({
    Date: class extends Date {
      static now() {
        return time
      }
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'test' },
      computeDigest: (_, input) => Array(32).fill(input === 'a'.repeat(64) ? -1 : 0),
      base64DecodeWebSafe: (s) => Buffer.from(s, 'base64url'),
      newBlob: (b) => ({ getDataAsString: () => b.toString() }),
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }),
    },
    Gmail: {
      Users: {
        Messages: {
          list(user, { q }) {
            reads++
            // The Google permission alert itself names this H5 application.
            assert.equal(user, 'me')
            assert.match(q, /-from:accounts\.google\.com/)
            assert.match(q, /from:google\.com/)
            assert.match(q, /H5/)
            return { messages: mail.map((_, id) => ({ id })), nextPageToken: extra ? 'more' : undefined }
          },
          get: (_, id) => mail[id],
        },
      },
    },
    AdSense: {
      Accounts: {
        Reports: {
          generate(account, options) {
            reads++
            if (
              !account.startsWith('accounts/pub-') ||
              !options.filters.includes('DOMAIN_CODE==' + host)
            )
              throw Error('scope')
            return { rows: rows.map((row) => ({ cells: row.map((value) => ({ value })) })) }
          },
        },
      },
    },
  })
  vm.runInContext(code.replace('__KEY_SHA256__', 'ff'.repeat(32)), context)
  const reply = context.doPost({ postData: { contents: token } })
  assert.deepEqual(Object.keys(reply).sort(), ['delivery', 'status'])
  if (['denied', 'expired'].includes(reply.status)) assert.equal(reads, 0)
  return reply
}
test('access control and exact expiry before API calls', () => {
  for (const token of ['', undefined, 'X'.repeat(64), '0'.repeat(64), 'a'.repeat(64) + '\n'].filter(
    (t) => t !== undefined
  ))
    assert.equal(call([], { token }).status, 'denied')
  assert.equal(call([], { time: Date.parse('2027-01-11T16:00:00Z') }).status, 'expired')
})
test('authenticated direct decisions and newer conflicting notices', () => {
  assert.equal(call().status, 'pending')
  assert.equal(call([message()]).status, 'approved')
  assert.equal(call([message('您的 H5 遊戲廣告申請已獲核准。' + site)]).status, 'approved')
  assert.equal(call([message(approval)]).status, 'review')
  assert.equal(
    call([
      message('Your application for H5 Games Ads has been rejected. ' + site, { offset: 0 }),
      message(),
    ]).status,
    'rejected'
  )
  assert.equal(call([message()], { extra: true }).status, 'review')
  assert.equal(
    call([message(), message('H5 Games Ads access has been revoked. ' + site, { offset: 0 })]).status,
    'review'
  )
})
test('never promote uncertain, unrelated, forwarded, spoofed, or older mail', () => {
  for (const text of [
    'Your AdSense account is approved.',
    'If ' + approval,
    'Not approved. ' + approval,
    '> ' + approval,
    'Your H5 Games Ads application is not approved.',
    'We received your application for H5 Games Ads.',
    'If you qualify, ' + approval,
    '尚未通過審核。' + approval,
  ])
    assert.notEqual(call([message(text + ' ' + site)]).status, 'approved')
  for (const headers of [
    { From: 'Ads <adsense@google.com.evil.test>' },
    { From: 'forms-receipts-noreply@google.com' },
    { Subject: 'Fwd: ' + subject },
    ...['dkim=pass', 'dmarc=pass', 'mx.google.com', '@google.com'].map((token) => ({
      'Authentication-Results': auth.replace(token, 'fail'),
    })),
  ])
    assert.notEqual(call([message(undefined, { headers })]).status, 'approved')
  assert.notEqual(
    call([message(undefined, { offset: Date.parse('2026-12-28T13:38:00Z') - now })]).status,
    'approved'
  )
  assert.notEqual(call([message(undefined, { type: 'text/html' })]).status, 'approved')
  assert.notEqual(
    call([message(approval + ' ' + site.replace('.com/', '.com.evil/'))]).status,
    'approved'
  )
})
test('real H5 impression only, also checks reporting on pending', () => {
  const manual = [host, 'MANUAL_INTERSTITIAL', '1']
  assert.deepEqual(call([], { rows: [manual] }), { status: 'pending', delivery: 'confirmed' })
  assert.equal(
    call([], {
      rows: [
        [host, 'INTERSTITIAL', '1'],
        ['other.test', 'MANUAL_INTERSTITIAL', '1'],
        [host, 'MANUAL_INTERSTITIAL', '0'],
      ],
    }).delivery,
    'unconfirmed'
  )
  assert.deepEqual(call([message()], { rows: null }), { status: 'approved', delivery: 'unknown' })
})
test('submission receipt, conditional decisions and conflicting accounts', () => {
  assert.equal(call([message('We have received your application for H5 Games Ads.')]).status, 'pending')
  assert.equal(
    call([message('Your H5 Games Ads application has been approved. pub-4799252410303973')]).status,
    'approved'
  )
  assert.equal(
    call([message('We have approved your application for H5 Games Ads. ' + site + ' pub-123')]).status,
    'review'
  )
  assert.equal(call([message('If your application was denied, contact us. ' + site)]).status, 'review')
  assert.equal(
    call([
      message(
        'Your H5 Games Ads application has been approved. ' + site + ' This decision has been reversed.'
      ),
    ]).status,
    'review'
  )
  assert.equal(call([message(approval + ' ' + site), message()]).status, 'review')
  assert.equal(
    call([message(approval + ' ' + site, { headers: { 'In-Reply-To': 'id' } })]).status,
    'review'
  )
  assert.equal(
    call([
      message(
        'Your application for H5 Games Ads has been approved. ' +
          site +
          ' However your account is on hold.'
      ),
    ]).status,
    'review'
  )
})
test('the game host must be a hostname, not a path on another site', () => {
  for (const url of ['https://other.test/strata.riverye.com/', 'https://other.strata.riverye.com/']) {
    assert.equal(call([message(approval + ' ' + url)]).status, 'review')
  }
})
test('allow standard support footers, never conditional offers or retractions', () => {
  for (const footer of [
    'If you have any questions, contact support.',
    'If you have any questions, please contact us.',
    '如有問題請聯絡我們。',
    '若有任何問題，請聯絡我們。',
  ]) {
    assert.equal(call([message(approval + ' ' + site + '\n' + footer)]).status, 'approved')
  }
  for (const footer of [
    'If you have any questions, your access is revoked.',
    'If you have any questions, contact support. You are not eligible.',
    'If you are approved please contact us.',
  ]) {
    assert.equal(call([message(approval + ' ' + site + '\n' + footer)]).status, 'review')
  }
  assert.equal(
    call([message('Your access to H5 Games Ads has been revoked. ' + site)]).status,
    'rejected'
  )
  assert.equal(
    call([message('Your access to H5 Games Ads has not been revoked. ' + site)]).status,
    'review'
  )
  assert.equal(
    call([message('If your access to H5 Games Ads has been revoked. ' + site)]).status,
    'review'
  )
})

test('a standard no-reply footer is not a negative decision', () => {
  assert.equal(
    call([message(approval + ' ' + site + '\nPlease do not reply to this email.')]).status,
    'approved'
  )
  assert.equal(call([message(approval + ' ' + site + '\nDo not use H5 Games Ads.')]).status, 'review')
})

test('H5 approval in the subject, account identifier and conditional wording', () => {
  const h = { Subject: 'Congratulations! Your AdSense account has been approved for H5 Games Ads' }
  assert.equal(call([message('Publisher ID: pub-4799252410303973', { headers: h })]).status, 'approved')
  assert.equal(
    call([message('Publisher ID: pub-4799252410303973. This decision is conditional.', { headers: h })])
      .status,
    'review'
  )
  assert.equal(
    call([message('H5 Games Ads has been enabled for your AdSense account. ' + site)]).status,
    'approved'
  )
  assert.equal(call([message('您的 AdSense 帳戶已獲准使用 H5 遊戲廣告。' + site)]).status, 'approved')
  assert.equal(call([message('You may be approved for H5 Games Ads. ' + site)]).status, 'review')
})
