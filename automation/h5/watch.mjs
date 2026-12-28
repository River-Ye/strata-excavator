import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const start = Date.parse('2026-12-29T00:00:00+08:00')
const end = Date.parse('2027-01-12T00:00:00+08:00')
const statuses = ['pending', 'approved', 'rejected', 'review']
const deliveries = ['confirmed', 'unknown', 'unconfirmed']
const marker = new URL('./approved.txt', import.meta.url)

export function decide({ now, status, delivery, enabled, live, override }) {
  if (now >= end) return 'expired'
  if (!statuses.includes(status) || !deliveries.includes(delivery)) throw Error('Unverified response')
  if (now < start) return 'preview'
  if (override && override !== 'approved') return 'disabled'
  if (status !== 'approved') {
    if (status === 'rejected' && !override) {
      if (enabled) return 'revoke'
      if (live) return 'retry-disable'
    }
    return enabled || override ? 'review' : status
  }
  if (!enabled && !override) return 'enable'
  if (!live) return 'retry'
  return delivery === 'confirmed' ? 'served' : 'deployed'
}

export async function checkGoogle(endpoint, key, request = fetch) {
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]{30,200}\/exec$/.test(endpoint) ||
    !/^[a-f0-9]{64}$/.test(key)
  )
    throw Error('Missing or invalid H5 configuration')
  const options = { redirect: 'manual', signal: AbortSignal.timeout(60000) }
  let response = await request(endpoint, { ...options, method: 'POST', body: key })
  if ([302, 303].includes(response.status)) {
    const target = new URL(response.headers.get('location'))
    if (target.origin !== 'https://script.googleusercontent.com' || target.pathname !== '/macros/echo')
      throw Error('Unexpected redirect')
    response = await request(target, { ...options, method: 'GET' })
  }
  if (!response.ok) throw Error('Google check unavailable')
  const data = await response.json()
  if (
    !data ||
    Object.keys(data).length !== 2 ||
    !statuses.includes(data.status) ||
    !deliveries.includes(data.delivery)
  )
    throw Error('Unexpected result')
  return data
}

// Only fetch static bytes. Running the page repeatedly would generate publisher traffic.
export async function liveH5(request = fetch) {
  const read = async (path) => {
    const r = await request('https://strata.riverye.com/' + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      cache: 'no-store',
    })
    if (!r.ok) throw Error('Site unavailable')
    return r.text()
  }
  const html = await read('')
  const asset = html.match(/<script\b[^>]*\bsrc="\.\/(assets\/index-[\w-]+\.js)"/)?.[1]
  if (!asset) throw Error('No game bundle')
  const code = await read(asset)
  return ['manual-pause', 'mission-complete-next', 'pagead2.googlesyndication.com'].every((s) =>
    code.includes(s)
  )
}

async function check() {
  const now = Date.now()
  const last = now >= end - 86400000
  appendFileSync(process.env.GITHUB_OUTPUT, 'last=' + last + '\n')
  if (now >= end) return 'expired'
  const result = await checkGoogle(process.env.H5_ENDPOINT, process.env.H5_KEY)
  const enabled = existsSync(marker)
  if (enabled && readFileSync(marker, 'utf8') !== 'approved\n') throw Error('Invalid state')
  const override = process.env.H5_OVERRIDE
  const live =
    (result.status === 'approved' && (enabled || override === 'approved')) ||
    (result.status === 'rejected' && !enabled && !override)
      ? await liveH5()
      : false
  const action = decide({ now: Date.now(), ...result, enabled, live, override })
  console.log('Google status: ' + result.status + ' / delivery: ' + result.delivery)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    'Google H5: **' + result.status + '** · STRATA interstitials: **' + result.delivery + '**\n'
  )
  return action
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await check()
    appendFileSync(process.env.GITHUB_OUTPUT, 'result=' + result + '\n')
  } catch {
    // Never print remote bodies, headers, URLs, or exception details into a public log.
    console.error(
      '::error::H5 status unavailable. Check the Google deployment, authorization, site and Actions secrets.'
    )
    process.exitCode = 1
  }
}
