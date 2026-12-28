const KEY_SHA256 = '__KEY_SHA256__'
const START = Date.parse('2026-12-28T13:38:00Z')
const END = Date.parse('2027-01-11T16:00:00Z')
const PUB = 'pub-4799252410303973'
const HOST = 'strata.riverye.com'

function doPost(e) {
  function reply(status, delivery = 'unknown') {
    return ContentService.createTextOutput(JSON.stringify({ status, delivery })).setMimeType(
      ContentService.MimeType.JSON
    )
  }
  try {
    const key = e && e.postData && e.postData.contents
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) return reply('denied')
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key)
      .map((b) => (b & 255).toString(16).padStart(2, '0'))
      .join('')
    if (hash !== KEY_SHA256) return reply('denied')
    const now = Date.now()
    if (now >= END) return reply('expired')
    return reply(decision_(now), delivery_(now))
  } catch (_) {
    return reply('error')
  }
}

// Only trust authenticated, direct notices. Unknown formats need human review.
function official_(part) {
  const headers = part.headers
  function field(key) {
    const hits = headers.filter((h) => h.name.toLowerCase() === key)
    return hits.length === 1 ? hits[0].value.trim() : ''
  }
  const from = field('from')
  const sender = (from.match(/^[^<>@]*<([^<>]+)>$/) || [null, from])[1]
  if (!/^[a-z0-9._+-]+@google\.com$/i.test(sender)) return false
  if (!/^(adsense|h5games?|h5ads|h5-games|ads-games|google-adsense)[a-z0-9._+-]*@/i.test(sender))
    return false
  const ar = field('authentication-results')
  return (
    /^mx\.google\.com\s*;/i.test(ar) &&
    /;\s*dkim=pass\b[^;]*\bheader\.(?:i=[^;\s@]*@|d=)google\.com(?=\s|;|$)/i.test(ar) &&
    /;\s*dmarc=pass\b[^;]*\bheader\.from=google\.com(?=\s|;|$)/i.test(ar)
  )
}

function text_(part) {
  if (part.filename || /^message\//i.test(part.mimeType)) return ''
  if (part.mimeType === 'text/plain' && part.body.data) {
    return Utilities.newBlob(Utilities.base64DecodeWebSafe(part.body.data)).getDataAsString()
  }
  return (part.parts || []).map(text_).join('\n')
}

function classify_(message) {
  const p = message.payload
  const subject = p.headers.filter((h) => h.name.toLowerCase() === 'subject')
  if (!official_(p) || subject.length !== 1) return 'review'
  const body = text_(p).trim()
  const content = (subject[0].value + '\n' + body).replace(/[ \t]+/g, ' ')
  if (!body || !/(?:h5|html5)\s*(?:games? ads?|遊戲廣告)/i.test(content)) return 'review'
  if (
    /(?:^|\n)\s*(?:(?:re|fw|fwd|轉寄|回覆)\s*[:：]|>|[- ]*(?:forwarded message|original message|轉寄的郵件)|on .+wrote:|from:|寄件者[:：])/i.test(
      content
    ) ||
    p.headers.some((h) => /^(in-reply-to|references|resent-from|x-forwarded-for)$/i.test(h.name))
  )
    return 'review'
  if (
    /(?:received your (?:application for h5 games ads|h5 games ads application)|已收到.{0,20}申請)/i.test(
      content
    ) &&
    !/approved|denied|reject|revok|核准|拒絕/i.test(content)
  )
    return 'pending'
  // Allow only the complete stock support sentence, never arbitrary conditional text.
  const decisionText = content
    .replace(/\n(?:please )?do not reply to this (?:e-?mail|message)\.\s*$/i, '')
    .replace(
      /(?:^|[\n.!。！])\s*(?:if you have (?:any )?questions, (?:please )?contact (?:us|support|our support team)\.|(?:若|如)有(?:任何)?問題，?請聯絡我們。?)\s*$/i,
      ''
    )
  const ids = content.match(/\bpub-\d+\b/gi) || []
  if (
    ids.some((id) => id.toLowerCase() !== PUB) ||
    (!ids.length && !/(?:^|[\s。：<])(?:https?:\/\/)?strata\.riverye\.com(?=$|[\s/。>])/i.test(content))
  )
    return 'review'

  const positive =
    /(?:^|[\n.!。！]\s*)(?:(?:your (?:application for h5 games ads|h5 games ads application) has been approved|(?:your (?:adsense )?account|you) (?:has|have) been approved (?:to use|for) h5 games ads|h5 games ads has been enabled for your adsense account|您的\s*adsense\s*帳戶已獲准使用\s*h5\s*遊戲廣告|we have approved your (?:application for h5 games ads|h5 games ads application))|(?:您|你)的\s*h5\s*(?:遊戲廣告|games ads)\s*申請已(?:獲核准|通過審核))(?=$|[.。!！\r\n])/i.test(
      content
    )
  const negative = /\b(?:rejected|denied|declined|not approved)\b|遭拒|未通過審核|不予核准/i.test(
    content
  )
  if (
    /\b(?:if|not|never|no longer|pending|disabled|ineligible|suspended|withdrawn|cancelled|unless|conditional|mistake|correction|error|reversed|on hold|rescinded|incorrect|invalid|hasn't|haven't|can't|cannot|unable|undo|wait|example|retracted)\b|未|無法|尚待|取消|停用|暫停|不予|若|如果|更正|錯誤|撤回|有誤|範例/i.test(
      decisionText
    )
  )
    return 'review'
  if (/revok|撤銷/i.test(content)) {
    const revoked =
      /(?:^|[\n.!。！]\s*)(?:your access to h5 games ads has been revoked|您的\s*h5\s*遊戲廣告使用權限已被撤銷)(?=$|[.。!！\r\n])/i.test(
        content
      )
    return revoked && !positive ? 'rejected' : 'review'
  }
  if (
    !positive &&
    /(?:your (?:application for h5 games ads|h5 games ads application) has been (?:denied|declined|rejected)|您的\s*h5\s*遊戲廣告申請已遭拒)/i.test(
      content
    )
  )
    return 'rejected'
  return positive && !negative ? 'approved' : 'review'
}

function decision_(now) {
  const messages = Gmail.Users.Messages
  const page = messages.list('me', {
    q:
      'after:' + START / 1000 + ' from:google.com -from:accounts.google.com {"H5" "HTML5" "H5遊戲廣告"}',
    maxResults: 20,
    includeSpamTrash: true,
  })
  if (page.nextPageToken) return 'review'
  const recent = (page.messages || [])
    .map((m) => messages.get('me', m.id, { format: 'full' }))
    .filter((m) => Number(m.internalDate) > START && Number(m.internalDate) <= now)
    .sort((a, b) => Number(b.internalDate) - Number(a.internalDate))
  if (!recent.length) return 'pending'
  if (recent[1] && recent[1].internalDate === recent[0].internalDate) return 'review'
  return classify_(recent[0])
}

function delivery_(now) {
  try {
    const today = new Date(now + 8 * 3600000)
    const report = AdSense.Accounts.Reports.generate('accounts/' + PUB, {
      dateRange: 'CUSTOM',
      'startDate.year': 2026,
      'startDate.month': 12,
      'startDate.day': 28,
      'endDate.year': today.getUTCFullYear(),
      'endDate.month': today.getUTCMonth() + 1,
      'endDate.day': today.getUTCDate(),
      dimensions: ['DOMAIN_CODE', 'AD_FORMAT_CODE'],
      filters: ['DOMAIN_CODE==' + HOST],
      metrics: ['IMPRESSIONS'],
    })
    const served = (report.rows || []).some(
      ({ cells }) =>
        cells[0].value === HOST && cells[1].value === 'MANUAL_INTERSTITIAL' && Number(cells[2].value) > 0
    )
    return served ? 'confirmed' : 'unconfirmed'
  } catch (_) {
    return 'unknown'
  }
}
